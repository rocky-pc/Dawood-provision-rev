<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\Area;
use App\Models\BusinessSetting;
use App\Models\Category;
use App\Models\Item;
use App\Models\Order;
use App\Models\OrderDetail;
use App\Models\OrderProDiscount;
use App\Models\ProCustomerBenefitSetting;
use App\Models\ProCustomerSubscription;
use App\Models\Store;
use App\Models\StoreSubscription;
use App\Models\User;
use App\Models\WalletTransaction;
use App\Models\ZipCode;
use App\Models\Zone;
use App\Services\Item\VariationService;
use App\Services\Order\DeliveryChargeService;
use App\Services\Order\OrderService;
use App\Services\Order\OrderTransactionService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Inertia\Response;
use Modules\TaxModule\Models\SystemTaxSetup;
use Modules\TaxModule\Models\Tax;

class POSController extends Controller
{
    public function __construct(
        private readonly DeliveryChargeService $deliveryChargeService,
        private readonly VariationService $variationService,
        private readonly OrderTransactionService $transactionService,
        private readonly OrderService $orderService,
    ) {
    }

    public function index(Request $request): Response
    {
        $admin = Auth::guard('admin')->user();
        $adminZoneId = $admin?->zone_id ? (int) $admin->zone_id : null;
        $moduleId = $request->query('module_id')
            ? (int) $request->query('module_id')
            : (app()->bound('current_module') ? (int) app('current_module')->id : null);

        $stores = Store::query()
            ->where('status', 1)
            ->when($adminZoneId !== null, fn ($q) => $q->where('zone_id', $adminZoneId))
            ->when($moduleId !== null, fn ($q) => $q->where('module_id', $moduleId))
            ->orderBy('name')
            ->get(['id', 'name', 'zone_id', 'module_id', 'address', 'phone', 'pos_system', 'self_delivery_system']);

        $storeId = $request->query('store_id') ? (int) $request->query('store_id') : ($stores->first()?->id ?? null);

        $categories = Category::query()
            ->where('status', 1)
            ->when($moduleId !== null, fn ($q) => $q->where('module_id', $moduleId))
            ->orderBy('name')
            ->get(['id', 'name', 'parent_id']);

        $items = Item::query()
            ->where('status', 1)
            ->where('is_approved', 1)
            ->when($storeId !== null, fn ($q) => $q->where('store_id', $storeId))
            ->when($moduleId !== null, fn ($q) => $q->where('module_id', $moduleId))
            ->orderBy('name')
            ->limit(50)
            ->get(['id', 'name', 'price', 'discount', 'discount_type', 'tax', 'stock', 'store_id', 'category_id', 'variations', 'image']);

        $customers = User::query()
            ->where('status', 1)
            ->when($adminZoneId !== null, fn ($q) => $q->where('zone_id', $adminZoneId))
            ->orderByDesc('id')
            ->limit(50)
            ->get(['id', 'f_name', 'l_name', 'phone', 'email', 'wallet_balance', 'pro_status', 'zone_id']);

        $zones = Zone::query()
            ->where('status', 1)
            ->when($adminZoneId !== null, fn ($q) => $q->whereKey($adminZoneId))
            ->orderBy('name')
            ->get(['id', 'name']);

        $areas = Area::query()
            ->where('status', 1)
            ->when($adminZoneId !== null, fn ($q) => $q->where('zone_id', $adminZoneId))
            ->orderBy('name')
            ->get(['id', 'zone_id', 'name', 'display_name']);

        $zipCodes = ZipCode::query()
            ->where('status', 1)
            ->when($adminZoneId !== null, fn ($q) => $q->where('zone_id', $adminZoneId))
            ->orderBy('zip_code')
            ->get(['id', 'zone_id', 'zip_code']);

        return Inertia::render('POS/Terminal', [
            'stores' => $stores,
            'selectedStoreId' => $storeId,
            'categories' => $categories,
            'items' => $items,
            'customers' => $customers,
            'zones' => $zones,
            'areas' => $areas,
            'zipCodes' => $zipCodes,
            'deliveryTypes' => ['standard', 'express', 'slightly_delay'],
        ]);
    }

    public function items(Request $request): JsonResponse
    {
        $admin = Auth::guard('admin')->user();
        $adminZoneId = $admin?->zone_id ? (int) $admin->zone_id : null;
        $storeId = $request->query('store_id') ? (int) $request->query('store_id') : null;
        $categoryId = $request->query('category_id') ? (int) $request->query('category_id') : null;
        $search = trim((string) $request->query('search', ''));

        $items = Item::query()
            ->where('status', 1)
            ->where('is_approved', 1)
            ->when($storeId !== null, fn ($q) => $q->where('store_id', $storeId))
            ->when($adminZoneId !== null, fn ($q) => $q->where('zone_id', $adminZoneId))
            ->when($categoryId !== null, fn ($q) => $q->where(fn ($sub) => $sub->where('category_id', $categoryId)->orWhere('top_category_id', $categoryId)))
            ->when($search !== '', fn ($q) => $q->where('name', 'like', "%{$search}%"))
            ->orderBy('name')
            ->limit(100)
            ->get(['id', 'name', 'price', 'discount', 'discount_type', 'tax', 'stock', 'store_id', 'category_id', 'variations', 'image']);

        return response()->json(['ok' => true, 'items' => $items]);
    }

    public function quote(Request $request): JsonResponse
    {
        $data = $request->validate([
            'store_id' => ['required', 'integer', 'exists:stores,id'],
            'user_id' => ['nullable', 'integer', 'exists:users,id'],
            'items' => ['required', 'array', 'min:1'],
            'items.*.item_id' => ['required', 'integer', 'exists:items,id'],
            'items.*.quantity' => ['required', 'integer', 'min:1'],
            'items.*.variant' => ['nullable', 'string', 'max:255'],
            'items.*.add_ons_price' => ['nullable', 'numeric', 'min:0'],
            'order_type' => ['nullable', 'in:pos,take_away,delivery'],
            'delivery_type' => ['nullable', 'in:standard,express,slightly_delay'],
            'area_id' => ['nullable', 'integer', 'exists:areas,id'],
            'zip_code_id' => ['nullable', 'integer', 'exists:zip_codes,id'],
            'distance_km' => ['nullable', 'numeric', 'min:0'],
            'coupon_code' => ['nullable', 'string', 'max:100'],
            'extra_discount' => ['nullable', 'numeric', 'min:0'],
            'dm_tips' => ['nullable', 'numeric', 'min:0'],
        ]);

        $store = Store::query()->with('module')->findOrFail((int) $data['store_id']);
        $customer = ! empty($data['user_id']) ? User::query()->find((int) $data['user_id']) : null;

        $calculated = $this->calculateTotals($store, $customer, $data);
        if (! $calculated['ok']) {
            return response()->json($calculated, $calculated['status']);
        }

        return response()->json($calculated['quote']);
    }

    public function customerStore(Request $request): JsonResponse
    {
        $data = $request->validate([
            'f_name' => ['required', 'string', 'max:100'],
            'l_name' => ['required', 'string', 'max:100'],
            'email' => ['required', 'email', 'max:100', 'unique:users,email'],
            'phone' => ['nullable', 'string', 'max:20', 'unique:users,phone'],
            'zone_id' => ['nullable', 'integer', 'exists:zones,id'],
        ]);

        $admin = Auth::guard('admin')->user();
        $zoneId = $data['zone_id'] ?? $admin?->zone_id ?? Zone::query()->where('status', 1)->value('id');

        $customer = User::query()->create([
            'f_name' => trim($data['f_name']),
            'l_name' => trim($data['l_name']),
            'email' => trim($data['email']),
            'phone' => isset($data['phone']) && trim($data['phone']) !== '' ? trim($data['phone']) : null,
            'zone_id' => $zoneId ? (int) $zoneId : null,
            'password' => Hash::make(Str::random(16)),
            'status' => true,
            'is_from_pos' => true,
        ]);

        return response()->json([
            'ok' => true,
            'message' => 'Customer created successfully.',
            'customer' => $customer,
        ], 201);
    }

    public function placeOrder(Request $request): RedirectResponse|JsonResponse
    {
        $data = $request->validate([
            'store_id' => ['required', 'integer', 'exists:stores,id'],
            'user_id' => ['nullable', 'integer', 'exists:users,id'],
            'payment_method' => ['required', 'in:cash,card,wallet,cash_on_delivery'],
            'items' => ['required', 'array', 'min:1'],
            'items.*.item_id' => ['required', 'integer', 'exists:items,id'],
            'items.*.quantity' => ['required', 'integer', 'min:1'],
            'items.*.variant' => ['nullable', 'string', 'max:255'],
            'items.*.add_ons_price' => ['nullable', 'numeric', 'min:0'],
            'order_type' => ['nullable', 'in:pos,take_away,delivery'],
            'delivery_type' => ['nullable', 'in:standard,express,slightly_delay'],
            'area_id' => ['nullable', 'integer', 'exists:areas,id'],
            'zip_code_id' => ['nullable', 'integer', 'exists:zip_codes,id'],
            'distance_km' => ['nullable', 'numeric', 'min:0'],
            'coupon_code' => ['nullable', 'string', 'max:100'],
            'extra_discount' => ['nullable', 'numeric', 'min:0'],
            'dm_tips' => ['nullable', 'numeric', 'min:0'],
            'paid_amount' => ['nullable', 'numeric', 'min:0'],
            'delivery_address' => ['nullable', 'array'],
            'order_note' => ['nullable', 'string', 'max:500'],
        ]);

        $admin = Auth::guard('admin')->user();
        $store = Store::query()
            ->with('module')
            ->when($admin && $admin->zone_id !== null, fn ($q) => $q->where('zone_id', (int) $admin->zone_id))
            ->findOrFail((int) $data['store_id']);

        if (! $store->status) {
            return $this->respondError($request, 'Selected store is currently inactive.', 422);
        }

        if ($store->store_business_model === 'unsubscribed') {
            return $this->respondError($request, 'Store subscription is inactive or expired.', 422);
        }

        $sub = $store->store_business_model === 'subscription'
            ? StoreSubscription::query()->where('store_id', $store->id)->where('status', 1)->latest('id')->first()
            : null;

        if ($store->store_business_model === 'subscription') {
            if (! $sub || ($sub->max_order !== 'unlimited' && (int) $sub->max_order <= 0)) {
                return $this->respondError($request, 'Store has reached its maximum order quota.', 422);
            }
        }

        $customer = ! empty($data['user_id']) ? User::query()->find((int) $data['user_id']) : null;
        if ($data['payment_method'] === 'wallet') {
            if (! $customer) {
                return $this->respondError($request, 'A customer must be selected for wallet payment.', 422);
            }
            if ((int) BusinessSetting::getValue('wallet_status', 0) !== 1) {
                return $this->respondError($request, 'Customer wallet is disabled in settings.', 422);
            }
        }

        $calculated = $this->calculateTotals($store, $customer, $data);
        if (! $calculated['ok']) {
            return $this->respondError($request, $calculated['message'], $calculated['status']);
        }

        $quote = $calculated['quote'];
        $lines = $calculated['lines'];
        $orderType = (string) ($data['order_type'] ?? 'pos');
        $paymentMethod = (string) $data['payment_method'];
        $moduleType = $store->module?->module_type ?? 'grocery';
        $tracksStock = (bool) config("module.{$moduleType}.stock", false);

        $order = DB::transaction(function () use (
            $data,
            $store,
            $customer,
            $quote,
            $lines,
            $orderType,
            $paymentMethod,
            $tracksStock
        ): ?Order {
            if ($tracksStock) {
                foreach ($lines as $line) {
                    /** @var Item $item */
                    $item = Item::query()->lockForUpdate()->find($line['item']->id);
                    $available = $this->availableStock($item, $line['variant']);
                    if ($available < $line['quantity']) {
                        return null;
                    }
                    $this->variationService->adjustStock($item, $line['quantity'], $line['variant']);
                }
            }

            if ($paymentMethod === 'wallet' && $customer) {
                $lockedUser = User::query()->lockForUpdate()->findOrFail($customer->id);
                if ((float) $lockedUser->wallet_balance < $quote['total']) {
                    throw new \RuntimeException('insufficient_wallet_balance');
                }
                $newBalance = round((float) $lockedUser->wallet_balance - $quote['total'], 3);
                $lockedUser->wallet_balance = $newBalance;
                $lockedUser->save();

                WalletTransaction::query()->create([
                    'user_id' => $lockedUser->id,
                    'transaction_id' => (string) Str::uuid(),
                    'credit' => 0.0,
                    'debit' => $quote['total'],
                    'admin_bonus' => 0.0,
                    'balance' => $newBalance,
                    'transaction_type' => 'order_place',
                    'reference' => 'pos_' . Str::random(8),
                ]);
            }

            $isPaid = in_array($paymentMethod, ['cash', 'card', 'wallet'], true);
            $orderStatus = match (true) {
                $paymentMethod === 'cash_on_delivery' => 'pending',
                $orderType === 'delivery' => 'confirmed',
                default => 'delivered',
            };

            $paidAmount = (float) ($data['paid_amount'] ?? $quote['total']);
            $adjustment = $paymentMethod === 'cash' ? round($paidAmount - $quote['total'], 2) : 0.0;

            $order = Order::query()->create([
                'user_id' => $customer?->id,
                'store_id' => $store->id,
                'zone_id' => $store->zone_id,
                'module_id' => $store->module_id,
                'area_id' => $data['area_id'] ?? null,
                'zip_code_id' => $data['zip_code_id'] ?? null,
                'order_type' => $orderType,
                'is_pos' => true,
                'is_guest' => $customer === null,
                'order_status' => $orderStatus,
                'payment_method' => $paymentMethod,
                'payment_status' => $isPaid ? 'paid' : 'unpaid',
                'order_amount' => $quote['total'],
                'store_discount_amount' => $quote['item_discount'],
                'extra_discount_amount' => $quote['extra_discount'],
                'total_tax_amount' => $quote['tax_amount'],
                'tax_status' => $quote['tax_included'] ? 'included' : 'excluded',
                'delivery_charge' => $quote['delivery_charge'],
                'original_delivery_charge' => $quote['original_delivery_charge'],
                'delivery_type' => $quote['delivery_type'],
                'delivery_type_charge' => $quote['delivery_type_charge'],
                'surge_amount' => $quote['surge_amount'],
                'free_delivery_by' => $quote['free_delivery_by'],
                'dm_vehicle_id' => $quote['vehicle_id'],
                'dm_tips' => $quote['dm_tips'],
                'distance' => (float) ($data['distance_km'] ?? 0),
                'adjusment' => $adjustment,
                'delivery_address' => ! empty($data['delivery_address']) ? json_encode($data['delivery_address']) : null,
                'order_note' => $data['order_note'] ?? null,
                'schedule_at' => now(),
                'pending' => now(),
                'confirmed' => $orderStatus !== 'pending' ? now() : null,
                'delivered' => $orderStatus === 'delivered' ? now() : null,
                'is_self_delivery' => (bool) $store->self_delivery_system,
            ]);

            $order->display_id = 'POS-' . str_pad((string) $order->id, 6, '0', STR_PAD_LEFT);
            $order->save();

            foreach ($lines as $line) {
                OrderDetail::query()->create([
                    'order_id' => $order->id,
                    'item_id' => $line['item']->id,
                    'price' => round($line['unit_price'], 2),
                    'item_details' => json_encode([
                        'id' => $line['item']->id,
                        'name' => $line['item']->name,
                        'price' => $line['unit_price'],
                    ]),
                    'variation' => $line['variant'] ? json_encode([['type' => $line['variant'], 'price' => $line['unit_price']]]) : '[]',
                    'add_ons' => '[]',
                    'discount_on_item' => round($line['unit_discount'], 2),
                    'discount_type' => $line['item']->discount_type ?? 'amount',
                    'quantity' => $line['quantity'],
                    'tax_amount' => round($line['line_tax'], 2),
                    'variant' => $line['variant'],
                    'total_add_on_price' => round($line['add_ons_price'], 2),
                    'category_id' => $line['item']->category_id,
                    'tax_status' => $quote['tax_included'] ? 'included' : 'excluded',
                ]);
            }

            if ($quote['pro_discount'] > 0 && $customer) {
                OrderProDiscount::query()->create([
                    'order_id' => $order->id,
                    'user_id' => $customer->id,
                    'benefit_type' => 'discount',
                    'amount_saved' => $quote['pro_discount'],
                ]);
            }

            $this->orderService->consumeSubscriptionOrder($store);

            if ($orderStatus === 'delivered') {
                $receivedBy = $paymentMethod === 'cash' ? 'store' : 'admin';
                $this->transactionService->createOrderTransaction($order, $receivedBy, null);
            }

            return $order->fresh(['details.item', 'customer', 'store']);
        });

        if (! $order) {
            return $this->respondError($request, 'Insufficient stock for one or more items.', 422);
        }

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'ok' => true,
                'message' => 'POS order placed successfully.',
                'order' => $order,
            ], 201);
        }

        return back()->with('success', 'POS order placed successfully.')->with('last_order', $order->id);
    }

    /**
     * @return array{ok: bool, status?: int, message?: string, quote?: array, lines?: array}
     */
    private function calculateTotals(Store $store, ?User $customer, array $data): array
    {
        $precision = max(0, (int) BusinessSetting::getValue('digit_after_decimal_point', 2));
        $moduleType = $store->module?->module_type ?? 'grocery';
        $tracksStock = (bool) config("module.{$moduleType}.stock", false);

        $taxSetup = SystemTaxSetup::query()
            ->where('tax_payer', 'vendor')
            ->where('is_active', true)
            ->first();

        $systemTaxRate = 0.0;
        $taxIncluded = (bool) ($taxSetup?->is_included ?? false);
        if ($taxSetup && ! $taxIncluded && $taxSetup->tax_ids) {
            $taxIds = json_decode((string) $taxSetup->tax_ids, true);
            if (is_array($taxIds) && $taxIds !== []) {
                $systemTaxRate = (float) Tax::query()->whereIn('id', $taxIds)->where('is_active', true)->sum('tax_rate');
            }
        }

        $subtotal = 0.0;
        $itemDiscountTotal = 0.0;
        $addonTotal = 0.0;
        $taxAmount = 0.0;
        $lines = [];

        foreach ($data['items'] as $entry) {
            $item = Item::query()->find((int) $entry['item_id']);
            if (! $item || (int) $item->store_id !== (int) $store->id) {
                return ['ok' => false, 'status' => 422, 'message' => 'All POS items must belong to the selected store.'];
            }

            $qty = (int) $entry['quantity'];
            $variant = isset($entry['variant']) && $entry['variant'] !== '' ? (string) $entry['variant'] : null;

            if ($tracksStock && $this->availableStock($item, $variant) < $qty) {
                return ['ok' => false, 'status' => 422, 'message' => "Insufficient stock for {$item->name}."];
            }

            $unitPrice = $this->resolveVariantPrice($item, $variant);
            $unitDiscount = $item->discount_type === 'percent'
                ? round(($unitPrice * (float) $item->discount) / 100, $precision)
                : (float) ($item->discount ?? 0);

            $lineGross = $unitPrice * $qty;
            $lineDiscount = min($lineGross, $unitDiscount * $qty);
            $lineAddon = (float) ($entry['add_ons_price'] ?? 0);
            $lineTaxable = max(0.0, $lineGross + $lineAddon - $lineDiscount);

            $lineTax = 0.0;
            if (! $taxIncluded) {
                $rate = $systemTaxRate > 0 ? $systemTaxRate : (float) ($item->tax ?? 0);
                if ($rate > 0) {
                    $lineTax = round(($lineTaxable * $rate) / 100, $precision);
                }
            }

            $subtotal += $lineGross;
            $itemDiscountTotal += $lineDiscount;
            $addonTotal += $lineAddon;
            $taxAmount += $lineTax;

            $lines[] = [
                'item' => $item,
                'quantity' => $qty,
                'variant' => $variant,
                'unit_price' => $unitPrice,
                'unit_discount' => $unitDiscount,
                'add_ons_price' => $lineAddon,
                'line_tax' => $lineTax,
            ];
        }

        $extraDiscount = round(max(0.0, (float) ($data['extra_discount'] ?? 0)), $precision);
        $netItems = max(0.0, $subtotal + $addonTotal - $itemDiscountTotal - $extraDiscount);

        $proDiscount = 0.0;
        if ($customer && (int) BusinessSetting::getValue('pro_member_status', 0) === 1) {
            $activeSub = ProCustomerSubscription::query()
                ->where('user_id', $customer->id)
                ->where('status', 'active')
                ->where('end_at', '>=', now())
                ->exists();

            if ($activeSub || $customer->pro_status) {
                $benefit = ProCustomerBenefitSetting::query()
                    ->where('benefit_type', 'discount')
                    ->where('module_type', $moduleType)
                    ->first();
                $pct = (float) data_get($benefit?->settings, 'discount_percentage', 0);
                $minOrder = (float) data_get($benefit?->settings, 'min_order_amount', 0);
                $maxDiscount = (float) data_get($benefit?->settings, 'max_discount_amount', 0);

                if ($pct > 0 && $netItems >= $minOrder) {
                    $proDiscount = round(($netItems * $pct) / 100, $precision);
                    if ($maxDiscount > 0) {
                        $proDiscount = min($proDiscount, $maxDiscount);
                    }
                }
            }
        }

        $orderType = (string) ($data['order_type'] ?? 'pos');
        $deliveryQuote = $orderType === 'delivery'
            ? $this->deliveryChargeService->quote([
                'store' => $store,
                'zone_id' => $store->zone_id,
                'module_id' => $store->module_id,
                'order_type' => 'delivery',
                'delivery_type' => $data['delivery_type'] ?? 'standard',
                'area_id' => $data['area_id'] ?? null,
                'zip_code_id' => $data['zip_code_id'] ?? null,
                'distance_km' => (float) ($data['distance_km'] ?? 0),
                'order_amount' => $netItems,
                'coupon_code' => $data['coupon_code'] ?? null,
            ])
            : [
                'delivery_charge' => 0.0,
                'original_delivery_charge' => 0.0,
                'delivery_type' => 'standard',
                'delivery_type_charge' => 0.0,
                'surge_amount' => 0.0,
                'free_delivery_by' => null,
                'vehicle_id' => null,
            ];

        $dmTips = round(max(0.0, (float) ($data['dm_tips'] ?? 0)), $precision);
        $total = round(
            max(0.0, $netItems - $proDiscount + $taxAmount + $deliveryQuote['delivery_charge'] + $dmTips),
            $precision
        );

        return [
            'ok' => true,
            'lines' => $lines,
            'quote' => [
                'ok' => true,
                'subtotal' => round($subtotal, $precision),
                'addon_total' => round($addonTotal, $precision),
                'item_discount' => round($itemDiscountTotal, $precision),
                'extra_discount' => $extraDiscount,
                'pro_discount' => $proDiscount,
                'tax_amount' => round($taxAmount, $precision),
                'tax_included' => $taxIncluded,
                'delivery_charge' => $deliveryQuote['delivery_charge'],
                'original_delivery_charge' => $deliveryQuote['original_delivery_charge'],
                'delivery_type' => $deliveryQuote['delivery_type'],
                'delivery_type_charge' => $deliveryQuote['delivery_type_charge'],
                'surge_amount' => $deliveryQuote['surge_amount'],
                'free_delivery_by' => $deliveryQuote['free_delivery_by'],
                'vehicle_id' => $deliveryQuote['vehicle_id'],
                'dm_tips' => $dmTips,
                'total' => $total,
            ],
        ];
    }

    private function availableStock(Item $item, ?string $variantType): int
    {
        if ($variantType !== null) {
            $variations = json_decode((string) $item->variations, true) ?: [];
            foreach ($variations as $row) {
                if (($row['type'] ?? null) === $variantType) {
                    return (int) ($row['stock'] ?? 0);
                }
            }
        }

        return (int) ($item->stock ?? 0);
    }

    private function resolveVariantPrice(Item $item, ?string $variantType): float
    {
        if ($variantType !== null) {
            $variations = json_decode((string) $item->variations, true) ?: [];
            foreach ($variations as $row) {
                if (($row['type'] ?? null) === $variantType && isset($row['price'])) {
                    return (float) $row['price'];
                }
            }
        }

        return (float) ($item->price ?? 0);
    }

    private function respondError(Request $request, string $message, int $status): RedirectResponse|JsonResponse
    {
        if ($this->wantsRawJson($request)) {
            return response()->json(['ok' => false, 'message' => $message], $status);
        }

        return back()->with('error', $message);
    }

    private function wantsRawJson(Request $request): bool
    {
        return $request->expectsJson() && ! $request->header('X-Inertia');
    }
}
