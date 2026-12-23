<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\AdminWallet;
use App\Models\BusinessSetting;
use App\Models\DeliveryMan;
use App\Models\Order;
use App\Models\OrderTransaction;
use App\Models\User;
use App\Models\WithdrawRequest;
use App\Services\Admin\AdminDashboardService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Inertia\Inertia;
use Inertia\Response;

class DashboardController extends Controller
{
    public function __construct(private readonly AdminDashboardService $dashboardService)
    {
    }

    public function index(Request $request): Response
    {
        $moduleId = (int) config('module.current_module_id', 1);
        $period = (string) $request->query('period', 'overall');
        $salesPeriod = $request->query('sales_period') ? (string) $request->query('sales_period') : null;
        $userPeriod = $request->query('user_period') ? (string) $request->query('user_period') : null;
        $zoneId = $request->query('zone_id') ? (int) $request->query('zone_id') : null;

        return Inertia::render(
            'Dashboard/ModuleDashboard',
            $this->dashboardService->moduleDashboardData($moduleId, $period, $zoneId, $salesPeriod, $userPeriod)
        );
    }

    public function stats(Request $request, string $section): JsonResponse
    {
        $moduleId = (int) config('module.current_module_id', 1);
        $period = (string) $request->input('period', 'overall');
        $zoneId = $request->input('zone_id') ? (int) $request->input('zone_id') : null;
        $data = $this->dashboardService->moduleDashboardData($moduleId, $period, $zoneId);

        return match ($section) {
            'order' => response()->json($data['orderStats']),
            'user-overview' => response()->json($data['userOverview']),
            'commission-overview' => response()->json($data['commissionChart']),
            default => response()->json($data),
        };
    }

    public function usersDashboard(): Response
    {
        $admin = Auth::guard('admin')->user();
        $zoneId = $admin?->zone_id;

        $totalCustomers = User::query()->when($zoneId, fn ($q, $z) => $q->where('zone_id', $z))->count();
        $activeCustomers = User::query()->where('status', 1)->when($zoneId, fn ($q, $z) => $q->where('zone_id', $z))->count();
        $totalDm = DeliveryMan::query()->where('application_status', 'approved')->when($zoneId, fn ($q, $z) => $q->where('zone_id', $z))->count();
        $onlineDm = DeliveryMan::query()->where('application_status', 'approved')->where('active', 1)->when($zoneId, fn ($q, $z) => $q->where('zone_id', $z))->count();

        $recentCustomers = User::query()
            ->when($zoneId, fn ($q, $z) => $q->where('zone_id', $z))
            ->orderByDesc('id')
            ->limit(10)
            ->get(['id', 'f_name', 'l_name', 'email', 'phone', 'wallet_balance', 'loyalty_point', 'status', 'created_at']);

        return Inertia::render('Dashboard/UsersDashboard', [
            'metrics' => [
                'total_customers' => $totalCustomers,
                'active_customers' => $activeCustomers,
                'total_deliverymen' => $totalDm,
                'online_deliverymen' => $onlineDm,
            ],
            'recentCustomers' => $recentCustomers,
        ]);
    }

    public function dispatchDashboard(): Response
    {
        $admin = Auth::guard('admin')->user();
        $zoneId = $admin?->zone_id;
        $maxOrders = (int) (BusinessSetting::getValue('dm_maximum_orders', 5));

        $activeOrders = Order::query()
            ->currentSeries()
            ->with(['store:id,name', 'customer:id,f_name,l_name,phone', 'delivery_man:id,f_name,l_name,phone,active'])
            ->whereIn('order_status', ['pending', 'confirmed', 'accepted', 'processing', 'handover', 'picked_up'])
            ->when($zoneId, fn ($q, $z) => $q->where('zone_id', $z))
            ->orderByDesc('id')
            ->limit(25)
            ->get();

        $deliveryMen = DeliveryMan::query()
            ->where('application_status', 'approved')
            ->where('status', 1)
            ->when($zoneId, fn ($q, $z) => $q->where('zone_id', $z))
            ->orderByDesc('active')
            ->orderBy('current_orders')
            ->get(['id', 'f_name', 'l_name', 'phone', 'active', 'current_orders', 'assigned_order_count', 'zone_id']);

        return Inertia::render('Dashboard/DispatchDashboard', [
            'activeOrders' => $activeOrders,
            'deliveryMen' => $deliveryMen,
            'dmMaxOrders' => $maxOrders,
        ]);
    }

    public function transactionDashboard(): Response
    {
        $wallet = AdminWallet::query()->first();
        $pendingWithdraws = WithdrawRequest::query()->where('approved', 0)->count();
        $recentTransactions = OrderTransaction::query()
            ->orderByDesc('id')
            ->limit(15)
            ->get();

        return Inertia::render('Dashboard/TransactionsDashboard', [
            'wallet' => $wallet,
            'pendingWithdraws' => $pendingWithdraws,
            'recentTransactions' => $recentTransactions,
        ]);
    }
}
