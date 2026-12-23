<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\BusinessSetting;
use App\Models\Order;
use App\Models\Refund;
use App\Models\RefundReason;
use App\Models\Store;
use App\Models\User;
use App\Services\Order\RefundService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Inertia\Inertia;
use Inertia\Response;

class RefundController extends Controller
{
    public function __construct(private readonly RefundService $refundService)
    {
    }

    public function index(Request $request, string $status = 'all'): Response
    {
        $admin = Auth::guard('admin')->user();
        $adminZoneId = $admin?->zone_id ? (int) $admin->zone_id : null;
        $search = trim((string) $request->query('search', ''));

        $normalizedStatus = match ($status) {
            'requested', 'pending' => 'pending',
            'approved', 'refunded' => 'approved',
            'rejected' => 'rejected',
            default => 'all',
        };

        $refunds = Refund::query()
            ->when($normalizedStatus !== 'all', fn ($q) => $q->where('refund_status', $normalizedStatus))
            ->when($adminZoneId !== null, function ($q) use ($adminZoneId) {
                $q->whereIn('order_id', Order::query()->where('zone_id', $adminZoneId)->select('id'));
            })
            ->when($search !== '', function ($q) use ($search) {
                $q->where(function ($sub) use ($search) {
                    $sub->where('order_id', 'like', "%{$search}%")
                        ->orWhere('customer_reason', 'like', "%{$search}%");
                });
            })
            ->orderByDesc('id')
            ->paginate((int) BusinessSetting::getValue('pagination_limit', 25))
            ->withQueryString();

        $orderIds = $refunds->getCollection()->pluck('order_id')->unique()->all();
        $userIds = $refunds->getCollection()->pluck('user_id')->filter()->unique()->all();

        $orders = Order::query()->whereIn('id', $orderIds)->get()->keyBy('id');
        $storeIds = $orders->pluck('store_id')->filter()->unique()->all();
        $stores = Store::query()->whereIn('id', $storeIds)->get(['id', 'name'])->keyBy('id');
        $users = User::query()->whereIn('id', $userIds)->get(['id', 'f_name', 'l_name', 'phone'])->keyBy('id');

        $refunds->getCollection()->transform(function (Refund $refund) use ($orders, $stores, $users) {
            $order = $orders->get($refund->order_id);
            $refund->setAttribute('order', $order);
            $refund->setAttribute('store', $order ? $stores->get($order->store_id) : null);
            $refund->setAttribute('customer', $users->get($refund->user_id));

            return $refund;
        });

        return Inertia::render('Orders/Refunds', [
            'refunds' => $refunds,
            'reasons' => RefundReason::query()->orderByDesc('id')->get(),
            'status' => $status,
            'refundActive' => (int) BusinessSetting::getValue('refund_active_status', 1) === 1,
            'filters' => ['search' => $search],
        ]);
    }

    public function approve(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $data = $request->validate([
            'refund_method' => ['nullable', 'string', 'max:50'],
            'admin_note' => ['nullable', 'string', 'max:1000'],
        ]);

        $target = $this->resolveScopedTargetOrFail($id);
        $result = $this->refundService->approveRefund($target, $data);

        if ($this->wantsRawJson($request)) {
            return response()->json($result, $result['status']);
        }

        return back()->with($result['ok'] ? 'success' : 'error', $result['message']);
    }

    public function reject(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $data = $request->validate([
            'admin_note' => ['nullable', 'string', 'max:1000'],
        ]);

        $target = $this->resolveScopedTargetOrFail($id);
        $result = $this->refundService->rejectRefund($target, $data['admin_note'] ?? null);

        if ($this->wantsRawJson($request)) {
            return response()->json($result, $result['status']);
        }

        return back()->with($result['ok'] ? 'success' : 'error', $result['message']);
    }

    public function storeReason(Request $request): RedirectResponse|JsonResponse
    {
        $data = $request->validate([
            'reason' => ['required', 'string', 'max:255'],
            'status' => ['nullable', 'boolean'],
        ]);

        $reason = RefundReason::query()->create([
            'reason' => trim($data['reason']),
            'status' => array_key_exists('status', $data) ? (bool) $data['status'] : true,
        ]);

        if ($this->wantsRawJson($request)) {
            return response()->json(['ok' => true, 'message' => 'Refund reason added.', 'reason' => $reason], 201);
        }

        return back()->with('success', 'Refund reason added.');
    }

    public function updateReason(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $reason = RefundReason::query()->findOrFail($id);
        $data = $request->validate([
            'reason' => ['required', 'string', 'max:255'],
            'status' => ['nullable', 'boolean'],
        ]);

        $reason->update([
            'reason' => trim($data['reason']),
            'status' => array_key_exists('status', $data) ? (bool) $data['status'] : $reason->status,
        ]);

        if ($this->wantsRawJson($request)) {
            return response()->json(['ok' => true, 'message' => 'Refund reason updated.', 'reason' => $reason]);
        }

        return back()->with('success', 'Refund reason updated.');
    }

    public function statusReason(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $reason = RefundReason::query()->findOrFail($id);
        $reason->status = $request->has('status') ? $request->boolean('status') : ! (bool) $reason->status;
        $reason->save();

        if ($this->wantsRawJson($request)) {
            return response()->json(['ok' => true, 'status' => (bool) $reason->status]);
        }

        return back()->with('success', 'Refund reason status updated.');
    }

    public function destroyReason(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $reason = RefundReason::query()->findOrFail($id);
        $reason->delete();

        if ($this->wantsRawJson($request)) {
            return response()->json(['ok' => true, 'message' => 'Refund reason deleted.']);
        }

        return back()->with('success', 'Refund reason deleted.');
    }

    public function toggleMode(Request $request): RedirectResponse|JsonResponse
    {
        $active = $this->refundService->toggleRefundMode();
        $message = $active ? 'Order refund mode enabled.' : 'Order refund mode disabled.';

        if ($this->wantsRawJson($request)) {
            return response()->json(['ok' => true, 'refund_active_status' => $active, 'message' => $message]);
        }

        return back()->with('success', $message);
    }

    private function resolveScopedTargetOrFail(int $id): Refund|Order
    {
        $admin = Auth::guard('admin')->user();
        $adminZoneId = $admin?->zone_id ? (int) $admin->zone_id : null;

        $refund = Refund::query()->find($id);
        if ($refund) {
            if ($adminZoneId !== null) {
                Order::query()->where('zone_id', $adminZoneId)->findOrFail($refund->order_id);
            }

            return $refund;
        }

        return Order::query()
            ->when($adminZoneId !== null, fn ($q) => $q->where('zone_id', $adminZoneId))
            ->findOrFail($id);
    }

    private function wantsRawJson(Request $request): bool
    {
        return $request->expectsJson() && ! $request->header('X-Inertia');
    }
}
