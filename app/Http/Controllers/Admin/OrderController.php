<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\BusinessSetting;
use App\Models\Currency;
use App\Models\Item;
use App\Models\Order;
use App\Models\OrderProDiscount;
use App\Models\ParcelCancellation;
use App\Models\Store;
use App\Models\Zone;
use App\Services\Order\AdminOrderStatusService;
use App\Services\Order\EtaService;
use App\Services\Order\OrderEditService;
use App\Services\Order\OrderService;
use App\Services\Order\RepeatOrderService;
use Barryvdh\DomPDF\Facade\Pdf;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response as HttpResponse;
use Illuminate\Support\Facades\Auth;
use Inertia\Inertia;
use Inertia\Response as InertiaResponse;
use Rap2hpoutre\FastExcel\FastExcel;

class OrderController extends Controller
{
    public function __construct(
        private readonly OrderService $orderService,
        private readonly AdminOrderStatusService $statusService,
        private readonly OrderEditService $orderEditService,
        private readonly RepeatOrderService $repeatOrderService,
        private readonly EtaService $etaService,
    ) {
    }

    public function list(Request $request, string $status = 'all'): InertiaResponse
    {
        if (! in_array($status, OrderService::STATUS_TABS, true)) {
            $status = 'all';
        }

        $admin = Auth::guard('admin')->user();
        $adminZoneId = $admin?->zone_id ? (int) $admin->zone_id : null;
        $moduleId = $request->query('module_id')
            ? (int) $request->query('module_id')
            : (app()->bound('current_module') ? (int) app('current_module')->id : null);

        $filters = $request->only([
            'search',
            'zone_id',
            'store_id',
            'vendor_id',
            'order_type',
            'payment_status',
            'from_date',
            'to_date',
        ]);

        $orders = $this->orderService
            ->filteredListQuery($filters, $status, $moduleId, $adminZoneId)
            ->paginate((int) BusinessSetting::getValue('pagination_limit', 25))
            ->withQueryString();

        return Inertia::render('Orders/Index', [
            'orders' => $orders,
            'status' => $status,
            'statusTabs' => OrderService::STATUS_TABS,
            'zones' => Zone::query()
                ->when($adminZoneId !== null, fn ($q) => $q->whereKey($adminZoneId))
                ->orderBy('name')
                ->get(['id', 'name']),
            'stores' => Store::query()
                ->when($adminZoneId !== null, fn ($q) => $q->where('zone_id', $adminZoneId))
                ->when($moduleId !== null, fn ($q) => $q->where('module_id', $moduleId))
                ->orderBy('name')
                ->get(['id', 'name']),
            'filters' => $filters,
        ]);
    }

    public function details(int $id): InertiaResponse
    {
        $order = $this->findScopedOrderOrFail($id);
        $order->load([
            'details.item:id,name,image,price,stock',
            'customer:id,f_name,l_name,phone,email,wallet_balance',
            'store:id,name,phone,address,zone_id,module_id,self_delivery_system',
            'delivery_man:id,f_name,l_name,phone,active,status,current_orders',
            'editLogs',
            'offlinePayment',
            'orderPayments',
            'refunds',
            'transaction',
            'zone:id,name',
            'module:id,module_name,module_type',
            'area:id,name',
            'zipCode:id,zip_code',
        ]);

        $assignableDeliveryMen = $this->orderService->assignableDeliveryMen($order);
        $eta = $this->etaService->forOrder($order);
        $parcelCancellation = $order->order_type === 'parcel'
            ? ParcelCancellation::query()->where('order_id', $order->id)->first()
            : null;
        $orderProDiscount = OrderProDiscount::query()->where('order_id', $order->id)->first();

        return Inertia::render('Orders/Show', [
            'order' => $order,
            'assignableDeliveryMen' => $assignableDeliveryMen,
            'eta' => $eta,
            'parcelCancellation' => $parcelCancellation,
            'orderProDiscount' => $orderProDiscount,
        ]);
    }

    public function status(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $data = $request->validate([
            'order_status' => ['required', 'string', 'max:50'],
            'reason' => ['nullable', 'string', 'max:255'],
            'note' => ['nullable', 'string', 'max:1000'],
            'processing_time' => ['nullable', 'string', 'max:10'],
            'refund_method' => ['nullable', 'string', 'max:50'],
            'admin_note' => ['nullable', 'string', 'max:1000'],
        ]);

        $order = $this->findScopedOrderOrFail($id);
        $result = $this->statusService->change($order, $data);

        if ($this->wantsRawJson($request)) {
            return response()->json($result, $result['status']);
        }

        return back()->with($result['ok'] ? 'success' : 'error', $result['message']);
    }

    public function addDeliveryMan(Request $request, int $orderId, int $dmId): RedirectResponse|JsonResponse
    {
        $order = $this->findScopedOrderOrFail($orderId);
        $result = $this->orderService->assignDeliveryManFromPanel($order, $dmId);

        if ($this->wantsRawJson($request)) {
            return response()->json($result, $result['status']);
        }

        return back()->with($result['ok'] ? 'success' : 'error', $result['message']);
    }

    public function updateShipping(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $data = $request->validate([
            'contact_person_name' => ['required', 'string', 'max:120'],
            'contact_person_number' => ['required', 'string', 'max:30'],
            'address_type' => ['required', 'string', 'max:50'],
            'address' => ['nullable', 'string', 'max:500'],
            'floor' => ['nullable', 'string', 'max:50'],
            'road' => ['nullable', 'string', 'max:100'],
            'house' => ['nullable', 'string', 'max:100'],
            'latitude' => ['nullable', 'numeric', 'between:-90,90'],
            'longitude' => ['nullable', 'numeric', 'between:-180,180'],
        ]);

        $order = $this->findScopedOrderOrFail($id);
        $order->loadMissing('store');
        $result = $this->orderService->updateShippingAddress($order, $data);

        if ($this->wantsRawJson($request)) {
            return response()->json($result, $result['status']);
        }

        return back()->with($result['ok'] ? 'success' : 'error', $result['message']);
    }

    public function addProof(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $request->validate([
            'order_proof' => ['required', 'array', 'min:1', 'max:5'],
            'order_proof.*' => ['image', 'max:2048'],
        ]);

        $order = $this->findScopedOrderOrFail($id);
        $result = $this->orderService->addProof($order, (array) $request->file('order_proof'));

        if ($this->wantsRawJson($request)) {
            return response()->json($result, $result['status']);
        }

        return back()->with($result['ok'] ? 'success' : 'error', $result['message']);
    }

    public function removeProof(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:255'],
        ]);

        $order = $this->findScopedOrderOrFail($id);
        $result = $this->orderService->removeProof($order, $data['name']);

        if ($this->wantsRawJson($request)) {
            return response()->json($result, $result['status']);
        }

        return back()->with($result['ok'] ? 'success' : 'error', $result['message']);
    }

    public function addPaymentRef(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $data = $request->validate([
            'transaction_reference' => ['required', 'string', 'max:30'],
        ]);

        $order = $this->findScopedOrderOrFail($id);
        $updated = $this->orderService->setTransactionReference($order, $data['transaction_reference']);

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'ok' => true,
                'message' => 'Payment transaction reference saved.',
                'order' => $updated,
            ]);
        }

        return back()->with('success', 'Payment transaction reference saved.');
    }

    public function offlineList(Request $request, string $status = 'pending'): InertiaResponse
    {
        $admin = Auth::guard('admin')->user();
        $adminZoneId = $admin?->zone_id ? (int) $admin->zone_id : null;
        $moduleId = $request->query('module_id') ? (int) $request->query('module_id') : null;
        $search = $request->query('search');

        $orders = $this->orderService
            ->offlineVerificationQuery($status, is_string($search) ? $search : null, $moduleId, $adminZoneId)
            ->paginate((int) BusinessSetting::getValue('pagination_limit', 25))
            ->withQueryString();

        return Inertia::render('Orders/OfflinePayments', [
            'orders' => $orders,
            'status' => $status,
            'filters' => ['search' => (string) ($search ?? '')],
        ]);
    }

    public function offlineVerify(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $data = $request->validate([
            'verify' => ['required', 'in:yes,switched_to_cod,no'],
            'note' => ['nullable', 'string', 'max:1000'],
        ]);

        $order = $this->findScopedOrderOrFail($id);
        $result = $this->orderService->verifyOfflinePayment($order, $data['verify'], $data['note'] ?? null);

        if ($this->wantsRawJson($request)) {
            return response()->json($result, $result['status']);
        }

        return back()->with($result['ok'] ? 'success' : 'error', $result['message']);
    }

    public function invoice(Request $request, int $id, string $type = 'a4'): HttpResponse
    {
        $order = $this->findScopedOrderOrFail($id);
        $order->load(['details.item', 'customer', 'store', 'zone']);

        $format = $type === 'thermal' ? 'thermal' : 'a4';
        $view = $format === 'thermal' ? 'invoices.order-thermal' : 'invoices.order-a4';

        $currencyCode = (string) BusinessSetting::getValue('currency', 'SGD');
        $currencySymbol = (string) (Currency::query()->where('currency_code', $currencyCode)->value('currency_symbol') ?? 'S$');

        $pdf = Pdf::loadView($view, [
            'order' => $order,
            'businessName' => BusinessSetting::getValue('business_name', 'Dawood Provision'),
            'businessAddress' => BusinessSetting::getValue('address', 'Singapore'),
            'businessPhone' => BusinessSetting::getValue('phone', ''),
            'businessEmail' => BusinessSetting::getValue('email_address', ''),
            'currencySymbol' => $currencySymbol,
        ]);

        if ($format === 'thermal') {
            $pdf->setPaper([0, 0, 226.77, 841.89], 'portrait');
        } else {
            $pdf->setPaper('a4', 'portrait');
        }

        $filename = 'invoice-' . ($order->display_id ?? $order->id) . "-{$format}.pdf";

        return $request->boolean('stream') ? $pdf->stream($filename) : $pdf->download($filename);
    }

    public function edit(int $id): InertiaResponse
    {
        $order = $this->findScopedOrderOrFail($id);
        $order->load(['details.item', 'editLogs', 'store', 'customer']);

        $storeItems = $order->store_id
            ? Item::query()
                ->where('store_id', $order->store_id)
                ->where('status', 1)
                ->where('is_approved', 1)
                ->orderBy('name')
                ->get(['id', 'name', 'price', 'stock', 'discount', 'discount_type', 'variations'])
            : collect();

        return Inertia::render('Orders/Edit', [
            'order' => $order,
            'storeItems' => $storeItems,
            'editLogs' => $order->editLogs,
        ]);
    }

    public function updateEdit(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $data = $request->validate([
            'items' => ['required', 'array', 'min:1'],
            'items.*.item_id' => ['required', 'integer', 'exists:items,id'],
            'items.*.quantity' => ['required', 'integer', 'min:1'],
            'items.*.variant' => ['nullable', 'string', 'max:255'],
            'items.*.price' => ['nullable', 'numeric', 'min:0'],
            'items.*.discount_on_item' => ['nullable', 'numeric', 'min:0'],
            'items.*.total_add_on_price' => ['nullable', 'numeric', 'min:0'],
            'items.*.is_free_item' => ['nullable', 'boolean'],
            'items.*.bogo_offer_id' => ['nullable', 'integer'],
            'items.*.bogo_group_id' => ['nullable', 'string', 'max:40'],
            'items.*.bundle_id' => ['nullable', 'integer'],
            'items.*.bundle_group_id' => ['nullable', 'string', 'max:40'],
            'note' => ['nullable', 'string', 'max:200'],
            'has_attachment' => ['nullable', 'boolean'],
        ]);

        $order = $this->findScopedOrderOrFail($id);
        $result = $this->orderEditService->editOrder(
            $order,
            $data['items'],
            'admin',
            [
                'note' => $data['note'] ?? null,
                'has_attachment' => (bool) ($data['has_attachment'] ?? false),
            ]
        );

        if ($this->wantsRawJson($request)) {
            return response()->json($result, $result['status']);
        }

        return back()->with($result['ok'] ? 'success' : 'error', $result['message']);
    }

    public function repeatShow(int $id): InertiaResponse
    {
        $order = $this->findScopedOrderOrFail($id);
        abort_unless($order->repeat_type !== null, 404, 'Order is not a repeat order.');

        return Inertia::render('Orders/RepeatShow', $this->repeatOrderService->viewData($order));
    }

    public function repeatReschedule(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $data = $request->validate([
            'schedule_at' => ['required', 'date'],
        ]);

        $order = $this->findScopedOrderOrFail($id);
        $result = $this->repeatOrderService->reschedule($order, Carbon::parse($data['schedule_at']), 'admin');

        if ($this->wantsRawJson($request)) {
            return response()->json($result, $result['status']);
        }

        return back()->with($result['ok'] ? 'success' : 'error', $result['message']);
    }

    public function repeatCancel(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $data = $request->validate([
            'reason' => ['nullable', 'string', 'max:255'],
        ]);

        $order = $this->findScopedOrderOrFail($id);
        $result = $this->repeatOrderService->cancel($order, $data['reason'] ?? null, 'admin');

        if ($this->wantsRawJson($request)) {
            return response()->json($result, $result['status']);
        }

        return back()->with($result['ok'] ? 'success' : 'error', $result['message']);
    }

    public function export(Request $request, string $status, string $type)
    {
        $admin = Auth::guard('admin')->user();
        $adminZoneId = $admin?->zone_id ? (int) $admin->zone_id : null;
        $moduleId = $request->query('module_id') ? (int) $request->query('module_id') : null;

        $rows = $this->orderService
            ->filteredListQuery($request->all(), $status, $moduleId, $adminZoneId)
            ->get()
            ->map(fn (Order $o) => [
                'Order ID' => $o->display_id ?? $o->id,
                'Date' => optional($o->created_at)->format('Y-m-d H:i'),
                'Customer' => trim(($o->customer?->f_name ?? '') . ' ' . ($o->customer?->l_name ?? '')),
                'Store' => $o->store?->name ?? 'Parcel',
                'Zone' => $o->zone?->name ?? '',
                'Order Type' => $o->order_type,
                'Payment Method' => $o->payment_method,
                'Payment Status' => $o->payment_status,
                'Order Status' => $o->order_status,
                'Total' => $o->order_amount,
            ]);

        $ext = $type === 'csv' ? 'csv' : 'xlsx';

        return (new FastExcel($rows))->download("orders-{$status}.{$ext}");
    }

    private function findScopedOrderOrFail(int $id): Order
    {
        $admin = Auth::guard('admin')->user();

        return Order::query()
            ->when($admin && $admin->zone_id !== null, fn ($q) => $q->where('zone_id', (int) $admin->zone_id))
            ->findOrFail($id);
    }

    private function wantsRawJson(Request $request): bool
    {
        return $request->expectsJson() && ! $request->header('X-Inertia');
    }
}
