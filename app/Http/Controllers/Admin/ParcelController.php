<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\BusinessSetting;
use App\Models\Order;
use App\Models\ParcelCancellation;
use App\Models\ParcelCancellationReason;
use App\Models\ParcelCategory;
use App\Models\ParcelDeliveryInstruction;
use App\Models\ParcelPenaltyFee;
use App\Models\ParcelReturnFees;
use App\Models\Zone;
use App\Services\Order\OrderService;
use App\Services\Order\OrderTransactionService;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Inertia\Response;

class ParcelController extends Controller
{
    public function __construct(
        private readonly OrderService $orderService,
        private readonly OrderTransactionService $transactionService,
    ) {
    }

    public function orders(Request $request, string $status = 'all'): Response
    {
        $admin = Auth::guard('admin')->user();
        $adminZoneId = $admin?->zone_id ? (int) $admin->zone_id : null;
        $filters = $request->only(['search', 'zone_id', 'payment_status', 'from_date', 'to_date']);

        $queryStatus = $status === 'returned' ? 'all' : $status;
        $query = $this->orderService->filteredListQuery($filters, $queryStatus, null, $adminZoneId, 'parcel');

        if ($status === 'returned') {
            $query->where('orders.order_status', 'returned');
        }

        $orders = $query->paginate((int) BusinessSetting::getValue('pagination_limit', 25))->withQueryString();

        $orderIds = $orders->getCollection()->pluck('id')->all();
        $catIds = $orders->getCollection()->pluck('parcel_category_id')->filter()->unique()->all();

        $categories = ParcelCategory::query()->whereIn('id', $catIds)->get(['id', 'name'])->keyBy('id');
        $cancellations = ParcelCancellation::query()->whereIn('order_id', $orderIds)->get()->keyBy('order_id');

        $orders->getCollection()->transform(function (Order $order) use ($categories, $cancellations) {
            $order->setAttribute('parcel_category', $categories->get($order->parcel_category_id));
            $order->setAttribute('parcel_cancellation', $cancellations->get($order->id));

            return $order;
        });

        return Inertia::render('Parcel/Orders', [
            'orders' => $orders,
            'status' => $status,
            'zones' => Zone::query()
                ->when($adminZoneId !== null, fn ($q) => $q->whereKey($adminZoneId))
                ->orderBy('name')
                ->get(['id', 'name']),
            'filters' => $filters,
        ]);
    }

    public function cancel(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $data = $request->validate([
            'reason' => ['nullable', 'string', 'max:500'],
            'note' => ['nullable', 'string', 'max:1000'],
            'delivery_cancelled_by' => ['nullable', 'string', 'in:customer,deliveryman,admin'],
        ]);

        if (empty($data['reason']) && empty($data['note'])) {
            return $this->respondError($request, 'Please provide a cancellation reason or note.', 422);
        }

        $order = $this->findScopedParcelOrderOrFail($id);

        if (in_array($order->order_status, ['canceled', 'delivered', 'returned'], true)) {
            return $this->respondError($request, 'Cannot cancel a completed, returned, or already canceled parcel order.', 422);
        }

        $cancelBy = ! empty($data['delivery_cancelled_by'])
            ? 'admin_for_' . $data['delivery_cancelled_by']
            : 'admin';

        $basicSetup = json_decode((string) BusinessSetting::getValue('parcel_cancellation_basic_setup', '{}'), true) ?: [];
        $returnTimeSetup = json_decode((string) BusinessSetting::getValue('parcel_return_time_fee', '{}'), true) ?: [];

        $result = DB::transaction(function () use ($order, $data, $cancelBy, $basicSetup, $returnTimeSetup): array {
            $oldStatus = $order->order_status;
            $order->order_status = 'canceled';
            $order->canceled = now();
            $order->canceled_by = $cancelBy;
            $order->cancellation_reason = $data['reason'] ?? null;
            $order->cancellation_note = $data['note'] ?? null;
            $order->save();

            if ($order->delivery_man_id) {
                $order->loadMissing('delivery_man');
                if ($order->delivery_man) {
                    $order->delivery_man->current_orders = max(0, (int) $order->delivery_man->current_orders - 1);
                    $order->delivery_man->save();
                }
            }

            $cancellation = ParcelCancellation::query()->firstOrNew(['order_id' => $order->id]);
            $cancellation->order_id = $order->id;
            $cancellation->cancel_by = $cancelBy;
            $cancellation->reason = $data['reason'] ?? null;
            $cancellation->note = $data['note'] ?? null;

            if ($oldStatus === 'picked_up') {
                $cancellation->before_pickup = false;
                $cancellation->return_otp = (string) random_int(1000, 9999);

                $returnFeeEnabled = (int) ($basicSetup['return_fee_status'] ?? 0) === 1;
                $returnFeePct = (float) ($basicSetup['return_fee'] ?? 0);
                $exemptDm = (int) ($basicSetup['do_not_charge_return_fee_on_deliveryman_cancel'] ?? 0) === 1;

                if ($returnFeeEnabled && $returnFeePct > 0) {
                    if ($exemptDm && in_array($cancelBy, ['deliveryman', 'admin_for_deliveryman'], true)) {
                        $cancellation->return_fee = 0.0;
                    } else {
                        $chargeBase = max(0.0, (float) $order->delivery_charge + (float) $order->total_tax_amount + (float) $order->additional_charge - (float) $order->coupon_discount_amount - (float) $order->ref_bonus_amount);
                        $cancellation->return_fee = round(($chargeBase * $returnFeePct) / 100, 2);
                    }
                }

                if ((int) ($returnTimeSetup['status'] ?? 0) === 1 && (float) ($returnTimeSetup['return_fee_for_dm'] ?? 0) > 0) {
                    $cancellation->dm_penalty_fee = (float) $returnTimeSetup['return_fee_for_dm'];
                    $cancellation->return_date = now()->addDays(max(1, (int) ($returnTimeSetup['parcel_return_time'] ?? 1)));
                }
            } else {
                $cancellation->before_pickup = true;
                if ($order->payment_status === 'paid' && ! $order->is_guest) {
                    $walletStatus = (int) BusinessSetting::getValue('wallet_status', 0) === 1;
                    $walletAddRefund = (int) BusinessSetting::getValue('wallet_add_refund', 0) === 1;
                    if ($walletStatus && $walletAddRefund) {
                        $this->transactionService->refundBeforeDelivered($order);
                    } else {
                        $cancellation->is_delivery_charge_refundable = true;
                    }
                } elseif ($order->payment_status === 'paid' && $order->is_guest) {
                    $cancellation->is_delivery_charge_refundable = true;
                }
            }

            $cancellation->save();

            return [
                'ok' => true,
                'status' => 200,
                'message' => 'Parcel order canceled.',
                'order' => $order->fresh(),
                'cancellation' => $cancellation->fresh(),
            ];
        });

        if ($this->wantsRawJson($request)) {
            return response()->json($result, $result['status']);
        }

        return back()->with('success', $result['message']);
    }

    public function returnOrder(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $data = $request->validate([
            'return_otp' => ['nullable', 'string', 'max:20'],
        ]);

        $order = $this->findScopedParcelOrderOrFail($id);

        if ($order->order_status !== 'canceled') {
            return $this->respondError($request, 'Only canceled parcel orders can be returned.', 422);
        }

        $cancellation = ParcelCancellation::query()->where('order_id', $order->id)->first();
        if (! $cancellation) {
            return $this->respondError($request, 'No parcel cancellation record found for this order.', 422);
        }

        if ($cancellation->return_otp && isset($data['return_otp']) && (string) $cancellation->return_otp !== (string) $data['return_otp']) {
            return $this->respondError($request, 'Invalid parcel return OTP.', 422);
        }

        $settled = false;
        if (in_array($cancellation->cancel_by, ['deliveryman', 'admin_for_deliveryman'], true)) {
            $settled = $this->settleDeliveryManCancellation($order, $cancellation);
        } else {
            $receivedBy = $order->payment_status === 'paid' ? 'admin' : 'deliveryman';
            $settled = $this->transactionService->createParcelCancelTransaction($order, $receivedBy);
        }

        if (! $settled) {
            return $this->respondError($request, 'Failed to settle parcel return.', 500);
        }

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'ok' => true,
                'message' => 'Parcel returned and settled successfully.',
                'order' => $order->fresh(),
            ]);
        }

        return back()->with('success', 'Parcel returned successfully.');
    }

    public function settings(): Response
    {
        return Inertia::render('Parcel/Settings', [
            'parcelCommissionDm' => BusinessSetting::getValue('parcel_commission_dm', '0'),
            'cancellationSetup' => json_decode((string) BusinessSetting::getValue('parcel_cancellation_basic_setup', '{}'), true) ?: [],
            'returnTimeFee' => json_decode((string) BusinessSetting::getValue('parcel_return_time_fee', '{}'), true) ?: [],
            'instructions' => ParcelDeliveryInstruction::query()->orderByDesc('id')->get(),
            'cancellationReasons' => ParcelCancellationReason::query()->orderByDesc('id')->get(),
        ]);
    }

    public function updateSettings(Request $request): RedirectResponse|JsonResponse
    {
        $data = $request->validate([
            'parcel_commission_dm' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'parcel_cancellation_basic_setup' => ['nullable', 'array'],
            'parcel_return_time_fee' => ['nullable', 'array'],
        ]);

        if (array_key_exists('parcel_commission_dm', $data)) {
            BusinessSetting::setValue('parcel_commission_dm', (string) ($data['parcel_commission_dm'] ?? '0'));
        }
        if (array_key_exists('parcel_cancellation_basic_setup', $data)) {
            BusinessSetting::setValue('parcel_cancellation_basic_setup', $data['parcel_cancellation_basic_setup'] ?? []);
        }
        if (array_key_exists('parcel_return_time_fee', $data)) {
            BusinessSetting::setValue('parcel_return_time_fee', $data['parcel_return_time_fee'] ?? []);
        }

        if ($this->wantsRawJson($request)) {
            return response()->json(['ok' => true, 'message' => 'Parcel settings updated.']);
        }

        return back()->with('success', 'Parcel settings updated.');
    }

    public function storeInstruction(Request $request): RedirectResponse|JsonResponse
    {
        $data = $request->validate([
            'instruction' => ['required', 'string', 'max:255'],
            'status' => ['nullable', 'boolean'],
        ]);

        $instruction = ParcelDeliveryInstruction::query()->create([
            'instruction' => trim($data['instruction']),
            'status' => array_key_exists('status', $data) ? (bool) $data['status'] : true,
        ]);

        if ($this->wantsRawJson($request)) {
            return response()->json(['ok' => true, 'message' => 'Parcel instruction added.', 'instruction' => $instruction], 201);
        }

        return back()->with('success', 'Parcel instruction added.');
    }

    public function destroyInstruction(Request $request, int $id): RedirectResponse|JsonResponse
    {
        ParcelDeliveryInstruction::query()->findOrFail($id)->delete();

        if ($this->wantsRawJson($request)) {
            return response()->json(['ok' => true, 'message' => 'Parcel instruction deleted.']);
        }

        return back()->with('success', 'Parcel instruction deleted.');
    }

    public function storeCancellationReason(Request $request): RedirectResponse|JsonResponse
    {
        $data = $request->validate([
            'reason' => ['required', 'string', 'max:255'],
            'user_type' => ['required', 'in:customer,admin,deliveryman,vendor'],
            'cancellation_type' => ['required', 'in:before_pickup,after_pickup'],
            'status' => ['nullable', 'integer', 'in:0,1'],
        ]);

        $reason = ParcelCancellationReason::query()->create([
            'reason' => trim($data['reason']),
            'user_type' => $data['user_type'],
            'cancellation_type' => $data['cancellation_type'],
            'status' => (int) ($data['status'] ?? 1),
        ]);

        if ($this->wantsRawJson($request)) {
            return response()->json(['ok' => true, 'message' => 'Parcel cancellation reason added.', 'reason' => $reason], 201);
        }

        return back()->with('success', 'Parcel cancellation reason added.');
    }

    public function destroyCancellationReason(Request $request, int $id): RedirectResponse|JsonResponse
    {
        ParcelCancellationReason::query()->findOrFail($id)->delete();

        if ($this->wantsRawJson($request)) {
            return response()->json(['ok' => true, 'message' => 'Parcel cancellation reason deleted.']);
        }

        return back()->with('success', 'Parcel cancellation reason deleted.');
    }

    private function settleDeliveryManCancellation(Order $order, ParcelCancellation $cancellation): bool
    {
        $returnFee = (float) ($cancellation->return_fee ?? 0);

        return DB::transaction(function () use ($order, $cancellation, $returnFee): bool {
            $order->order_status = 'returned';
            $order->save();

            $cancellation->return_fee_payment_status = 'paid';
            if ($order->payment_status === 'paid' && ! $order->is_guest) {
                if ((int) BusinessSetting::getValue('wallet_status', 0) === 1 && (int) BusinessSetting::getValue('wallet_add_refund', 0) === 1) {
                    $this->transactionService->refundBeforeDelivered($order);
                } else {
                    $cancellation->is_delivery_charge_refundable = true;
                }
            } elseif ($order->payment_status === 'paid' && $order->is_guest) {
                $cancellation->is_delivery_charge_refundable = true;
            }
            $cancellation->save();

            $adminWallet = $this->transactionService->adminWallet();
            $order->loadMissing('delivery_man');
            $dmWallet = null;

            if ($order->delivery_man) {
                $dmWallet = $this->transactionService->deliveryManWallet((int) $order->delivery_man_id);
                if ($order->delivery_man->earning) {
                    $dmWallet->total_earning = round((float) $dmWallet->total_earning + $returnFee, 2);
                    $dmWallet->collected_cash = round((float) $dmWallet->collected_cash + $returnFee, 2);
                    if ($returnFee > 0 && $order->user_id) {
                        ParcelReturnFees::query()->create([
                            'transaction_id' => (string) Str::uuid(),
                            'delivery_man_id' => $order->delivery_man_id,
                            'user_id' => $order->user_id,
                            'order_id' => $order->id,
                            'amount' => $returnFee,
                        ]);
                    }
                } else {
                    $adminWallet->total_commission_earning = round((float) $adminWallet->total_commission_earning + $returnFee, 2);
                }
            } else {
                $adminWallet->total_commission_earning = round((float) $adminWallet->total_commission_earning + $returnFee, 2);
            }

            if ($cancellation->return_date && Carbon::parse($cancellation->return_date)->isPast() && $dmWallet && (float) $cancellation->dm_penalty_fee > 0) {
                $penalty = (float) $cancellation->dm_penalty_fee;
                $dmWallet->collected_cash = round((float) $dmWallet->collected_cash + $penalty, 2);
                ParcelPenaltyFee::query()->create([
                    'transaction_id' => (string) Str::uuid(),
                    'delivery_man_id' => $order->delivery_man_id,
                    'order_id' => $order->id,
                    'amount' => $penalty,
                ]);
            }

            $adminWallet->save();
            $dmWallet?->save();

            return true;
        });
    }

    private function findScopedParcelOrderOrFail(int $id): Order
    {
        $admin = Auth::guard('admin')->user();

        return Order::query()
            ->where('order_type', 'parcel')
            ->when($admin && $admin->zone_id !== null, fn ($q) => $q->where('zone_id', (int) $admin->zone_id))
            ->findOrFail($id);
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
