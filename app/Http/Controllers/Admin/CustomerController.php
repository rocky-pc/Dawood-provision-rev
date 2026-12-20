<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\BusinessSetting;
use App\Models\Order;
use App\Models\User;
use App\Models\Zone;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Inertia\Inertia;
use Inertia\Response;
use Rap2hpoutre\FastExcel\FastExcel;

class CustomerController extends Controller
{
    private const SETTING_KEYS = [
        'guest_checkout_status',
        'toggle_veg_non_veg',
        'wallet_status',
        'wallet_add_refund',
        'add_fund_status',
        'loyalty_point_status',
        'loyalty_point_exchange_rate',
        'loyalty_point_item_purchase_point',
        'loyalty_point_minimum_point',
        'ref_earning_status',
        'ref_earning_exchange_rate',
        'new_customer_discount_status',
        'new_customer_discount_amount_type',
        'new_customer_discount_validity_type',
        'new_customer_discount_amount',
        'new_customer_discount_amount_validity',
        'pro_member_status',
        'customer_personalization_status',
        'pharmacy_restock_notification_status',
    ];

    public function index(Request $request): Response
    {
        $search = trim((string) $request->query('search', ''));
        $zoneId = $request->query('zone_id') ? (int) $request->query('zone_id') : null;
        $status = $request->query('status');
        $proStatus = $request->query('pro_status');
        $filter = $request->query('filter');
        $admin = Auth::guard('admin')->user();
        $scopedZoneId = $admin?->zone_id ? (int) $admin->zone_id : $zoneId;

        $customers = User::query()
            ->with(['zone:id,name'])
            ->withCount('orders')
            ->withSum('orders', 'order_amount')
            ->when($scopedZoneId, fn ($q, $z) => $q->where('zone_id', $z))
            ->when($status !== null && $status !== '', fn ($q) => $q->where('status', (bool) $status))
            ->when($proStatus !== null && $proStatus !== '', fn ($q) => $q->where('pro_status', (bool) $proStatus))
            ->when($search !== '', function ($q) use ($search) {
                $q->where(function ($sub) use ($search) {
                    $sub->where('f_name', 'like', "%{$search}%")
                        ->orWhere('l_name', 'like', "%{$search}%")
                        ->orWhere('phone', 'like', "%{$search}%")
                        ->orWhere('email', 'like', "%{$search}%");
                });
            })
            ->when($filter === 'top_orders', fn ($q) => $q->orderByDesc('orders_count'))
            ->when($filter === 'highest_balance', fn ($q) => $q->orderByDesc('wallet_balance'))
            ->when(! in_array($filter, ['top_orders', 'highest_balance'], true), fn ($q) => $q->orderByDesc('id'))
            ->paginate(20)
            ->withQueryString();

        return Inertia::render('Customers/Index', [
            'customers' => $customers,
            'zones' => Zone::query()
                ->when($admin && $admin->zone_id !== null, fn ($q) => $q->whereKey($admin->zone_id))
                ->orderBy('name')
                ->get(['id', 'name']),
            'filters' => [
                'search' => $search,
                'zone_id' => $zoneId,
                'status' => $status,
                'pro_status' => $proStatus,
                'filter' => $filter,
            ],
        ]);
    }

    public function status(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $customer = User::query()->findOrFail($id);

        $data = $request->validate([
            'status' => ['nullable', 'boolean'],
        ]);

        $customer->status = array_key_exists('status', $data) ? (bool) $data['status'] : ! $customer->status;
        $customer->save();

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'ok' => true,
                'status' => (bool) $customer->status,
                'message' => $customer->status ? 'Customer activated.' : 'Customer blocked.',
            ]);
        }

        return back()->with('success', $customer->status ? 'Customer activated.' : 'Customer blocked.');
    }

    public function show(Request $request, int $id): Response
    {
        $customer = User::query()
            ->with(['zone:id,name', 'addresses', 'activeProCustomerSubscription'])
            ->withCount('orders')
            ->findOrFail($id);

        $search = trim((string) $request->query('search', ''));

        $orders = Order::query()
            ->where('user_id', $customer->id)
            ->where('is_guest', 0)
            ->when($search !== '', fn ($q) => $q->where('id', 'like', "%{$search}%"))
            ->orderByDesc('id')
            ->paginate(15)
            ->withQueryString();

        $totalOrderAmount = (float) Order::query()
            ->where('user_id', $customer->id)
            ->where('is_guest', 0)
            ->sum('order_amount');

        return Inertia::render('Customers/Show', [
            'customer' => $customer,
            'orders' => $orders,
            'totalOrderAmount' => $totalOrderAmount,
            'walletTransactions' => $customer->walletTransactions()->orderByDesc('id')->limit(20)->get(),
            'loyaltyTransactions' => $customer->loyaltyPointTransactions()->orderByDesc('id')->limit(20)->get(),
            'filters' => ['search' => $search],
        ]);
    }

    public function export(Request $request, string $type)
    {
        $admin = Auth::guard('admin')->user();
        $zoneId = $request->query('zone_id') ? (int) $request->query('zone_id') : null;
        $scopedZoneId = $admin?->zone_id ? (int) $admin->zone_id : $zoneId;

        $rows = User::query()
            ->with(['zone:id,name'])
            ->withCount('orders')
            ->when($scopedZoneId, fn ($q, $z) => $q->where('zone_id', $z))
            ->orderBy('id')
            ->get()
            ->map(fn (User $u) => [
                'ID' => $u->id,
                'Name' => $u->full_name,
                'Phone' => $u->phone ?? '',
                'Email' => $u->email ?? '',
                'Zone' => $u->zone?->name ?? '',
                'Total Orders' => $u->orders_count,
                'Wallet Balance' => $u->wallet_balance,
                'Loyalty Points' => $u->loyalty_point,
                'Pro Member' => $u->pro_status ? 'Yes' : 'No',
                'Status' => $u->status ? 'Active' : 'Blocked',
            ]);

        $ext = $type === 'csv' ? 'csv' : 'xlsx';

        return (new FastExcel($rows))->download("customers.{$ext}");
    }

    public function settings(): Response
    {
        $data = [];
        foreach (self::SETTING_KEYS as $key) {
            $data[$key] = BusinessSetting::getValue($key);
        }

        return Inertia::render('Customers/Settings', [
            'settings' => $data,
        ]);
    }

    public function updateSettings(Request $request): RedirectResponse|JsonResponse
    {
        $data = $request->validate([
            'guest_checkout_status' => ['nullable', 'boolean'],
            'toggle_veg_non_veg' => ['nullable', 'boolean'],
            'wallet_status' => ['nullable', 'boolean'],
            'wallet_add_refund' => ['nullable', 'boolean'],
            'add_fund_status' => ['nullable', 'boolean'],
            'loyalty_point_status' => ['nullable', 'boolean'],
            'loyalty_point_exchange_rate' => ['nullable', 'numeric', 'min:0'],
            'loyalty_point_item_purchase_point' => ['nullable', 'numeric', 'min:0'],
            'loyalty_point_minimum_point' => ['nullable', 'numeric', 'min:0'],
            'ref_earning_status' => ['nullable', 'boolean'],
            'ref_earning_exchange_rate' => ['nullable', 'numeric', 'min:0'],
            'new_customer_discount_status' => ['nullable', 'boolean'],
            'new_customer_discount_amount_type' => ['nullable', 'in:percentage,amount'],
            'new_customer_discount_validity_type' => ['nullable', 'in:day,month,year'],
            'new_customer_discount_amount' => ['nullable', 'numeric', 'min:0'],
            'new_customer_discount_amount_validity' => ['nullable', 'integer', 'min:0'],
            'pro_member_status' => ['nullable', 'boolean'],
            'customer_personalization_status' => ['nullable', 'boolean'],
            'pharmacy_restock_notification_status' => ['nullable', 'boolean'],
        ]);

        foreach (self::SETTING_KEYS as $key) {
            if (! array_key_exists($key, $data)) {
                continue;
            }
            $val = $data[$key];
            if (is_bool($val)) {
                $val = $val ? '1' : '0';
            }
            BusinessSetting::setValue($key, $val ?? '0');
        }

        if ($this->wantsRawJson($request)) {
            return response()->json(['message' => 'Customer settings updated.']);
        }

        return back()->with('success', 'Customer settings updated.');
    }

    private function wantsRawJson(Request $request): bool
    {
        return $request->expectsJson() && ! $request->header('X-Inertia');
    }
}
