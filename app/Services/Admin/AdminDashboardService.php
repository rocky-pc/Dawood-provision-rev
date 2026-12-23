<?php

namespace App\Services\Admin;

use App\Models\DeliveryMan;
use App\Models\Item;
use App\Models\Order;
use App\Models\OrderTransaction;
use App\Models\Refund;
use App\Models\Store;
use App\Models\User;
use App\Models\Zone;
use Carbon\Carbon;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;

class AdminDashboardService
{
    public function moduleDashboardData(
        int $moduleId,
        string $period = 'overall',
        ?int $zoneId = null,
        ?string $salesPeriod = null,
        ?string $userPeriod = null
    ): array {
        $admin = Auth::guard('admin')->user();
        if ($admin && $admin->zone_id !== null) {
            $zoneId = (int) $admin->zone_id;
        }

        $dateRange = $this->resolvePeriodRange($period);
        $resolvedSalesPeriod = $salesPeriod ?: ($period === 'this_week' ? 'this_week' : ($period === 'this_month' ? 'this_month' : 'this_year'));
        $resolvedUserPeriod = $userPeriod ?: $period;

        $orderStats = $this->computeOrderStats($moduleId, $zoneId, $dateRange);
        $kpiSummary = $this->computeKpiSummary($moduleId, $zoneId, $dateRange);
        $commissionChart = $this->commissionChart($moduleId, $zoneId, $resolvedSalesPeriod);
        $userOverview = $this->userOverview($moduleId, $zoneId, $this->resolvePeriodRange($resolvedUserPeriod));
        $leaderboards = $this->leaderboards($moduleId, $zoneId);

        return [
            'orderStats' => $orderStats,
            'kpiSummary' => $kpiSummary,
            'commissionChart' => $commissionChart,
            'userOverview' => $userOverview,
            'leaderboards' => $leaderboards,
            'zones' => Zone::query()->when($admin?->zone_id, fn ($q, $z) => $q->where('id', $z))->orderBy('name')->get(['id', 'name']),
            'filters' => [
                'period' => $period,
                'sales_period' => $resolvedSalesPeriod,
                'user_period' => $resolvedUserPeriod,
                'zone_id' => $zoneId,
            ],
        ];
    }

    public function computeKpiSummary(int $moduleId, ?int $zoneId, ?array $dateRange): array
    {
        $totalItems = Item::query()
            ->where('module_id', $moduleId)
            ->when($zoneId, fn ($q, $z) => $q->whereHas('store', fn ($s) => $s->where('zone_id', $z)))
            ->count();
        $newItems = Item::query()
            ->where('module_id', $moduleId)
            ->when($zoneId, fn ($q, $z) => $q->whereHas('store', fn ($s) => $s->where('zone_id', $z)))
            ->when($dateRange, fn ($q, $r) => $q->whereBetween('created_at', $r), fn ($q) => $q->where('created_at', '>=', Carbon::now()->subDays(30)))
            ->count();

        $totalOrders = Order::query()
            ->currentSeries()
            ->where('module_id', $moduleId)
            ->when($zoneId, fn ($q, $z) => $q->where('zone_id', $z))
            ->count();
        $newOrders = Order::query()
            ->currentSeries()
            ->where('module_id', $moduleId)
            ->when($zoneId, fn ($q, $z) => $q->where('zone_id', $z))
            ->when($dateRange, fn ($q, $r) => $q->whereBetween('created_at', $r), fn ($q) => $q->where('created_at', '>=', Carbon::now()->subDays(30)))
            ->count();

        $totalStores = Store::query()
            ->where('module_id', $moduleId)
            ->when($zoneId, fn ($q, $z) => $q->where('zone_id', $z))
            ->count();
        $newStores = Store::query()
            ->where('module_id', $moduleId)
            ->when($zoneId, fn ($q, $z) => $q->where('zone_id', $z))
            ->when($dateRange, fn ($q, $r) => $q->whereBetween('created_at', $r), fn ($q) => $q->where('created_at', '>=', Carbon::now()->subDays(30)))
            ->count();

        $totalCustomers = User::query()
            ->when($zoneId, fn ($q, $z) => $q->where('zone_id', $z))
            ->count();
        $newCustomers = User::query()
            ->when($zoneId, fn ($q, $z) => $q->where('zone_id', $z))
            ->when($dateRange, fn ($q, $r) => $q->whereBetween('created_at', $r), fn ($q) => $q->where('created_at', '>=', Carbon::now()->subDays(30)))
            ->count();

        return [
            'total_items' => $totalItems,
            'new_items' => $newItems,
            'total_orders' => $totalOrders,
            'new_orders' => $newOrders,
            'total_stores' => $totalStores,
            'new_stores' => $newStores,
            'total_customers' => $totalCustomers,
            'new_customers' => $newCustomers,
        ];
    }

    public function computeOrderStats(int $moduleId, ?int $zoneId, ?array $dateRange): array
    {
        $row = Order::query()
            ->currentSeries()
            ->where('module_id', $moduleId)
            ->when($zoneId, fn ($q, $z) => $q->where('zone_id', $z))
            ->when($dateRange, fn ($q, $r) => $q->whereBetween('created_at', $r))
            ->toBase()
            ->selectRaw("
                SUM(CASE WHEN order_status IN ('pending','confirmed') AND delivery_man_id IS NULL THEN 1 ELSE 0 END) as searching_for_dm,
                SUM(CASE WHEN order_status = 'accepted' THEN 1 ELSE 0 END) as accepted_by_dm,
                SUM(CASE WHEN order_status IN ('processing','handover') THEN 1 ELSE 0 END) as preparing_in_rs,
                SUM(CASE WHEN order_status = 'picked_up' THEN 1 ELSE 0 END) as picked_up,
                SUM(CASE WHEN order_status = 'delivered' THEN 1 ELSE 0 END) as delivered,
                SUM(CASE WHEN order_status = 'canceled' THEN 1 ELSE 0 END) as canceled,
                SUM(CASE WHEN order_status = 'failed' THEN 1 ELSE 0 END) as payment_failed,
                SUM(CASE WHEN order_status = 'refund_requested' THEN 1 ELSE 0 END) as refund_requested,
                SUM(CASE WHEN order_status = 'refunded' THEN 1 ELSE 0 END) as refunded,
                SUM(CASE WHEN order_status = 'pending' THEN 1 ELSE 0 END) as new_orders,
                COUNT(*) as total_orders
            ")
            ->first();

        return [
            'searching_for_dm' => (int) ($row->searching_for_dm ?? 0),
            'accepted_by_dm' => (int) ($row->accepted_by_dm ?? 0),
            'preparing_in_rs' => (int) ($row->preparing_in_rs ?? 0),
            'picked_up' => (int) ($row->picked_up ?? 0),
            'delivered' => (int) ($row->delivered ?? 0),
            'canceled' => (int) ($row->canceled ?? 0),
            'payment_failed' => (int) ($row->payment_failed ?? 0),
            'refund_requested' => (int) ($row->refund_requested ?? 0),
            'refunded' => (int) ($row->refunded ?? 0),
            'new_orders' => (int) ($row->new_orders ?? 0),
            'total_orders' => (int) ($row->total_orders ?? 0),
        ];
    }

    public function commissionChart(int $moduleId, ?int $zoneId, string $range = 'this_year'): array
    {
        $txQuery = OrderTransaction::query()
            ->where(function ($q) {
                $q->whereNull('status')->orWhere('status', '!=', 'refunded');
            })
            ->where('module_id', $moduleId)
            ->when($zoneId, fn ($q, $z) => $q->where('zone_id', $z));

        $now = Carbon::now();
        $rows = [];

        if ($range === 'this_week') {
            $start = $now->copy()->startOfWeek();
            for ($i = 0; $i < 7; $i++) {
                $day = $start->copy()->addDays($i);
                $agg = (clone $txQuery)
                    ->whereDate('created_at', $day->toDateString())
                    ->selectRaw('COALESCE(SUM(order_amount),0) as total_sell, COALESCE(SUM(admin_commission),0) as commission, COALESCE(SUM(delivery_fee_comission),0) as delivery_commission')
                    ->first();
                $rows[] = [
                    'label' => $day->format('D'),
                    'total_sell' => round((float) ($agg->total_sell ?? 0), 2),
                    'commission' => round((float) ($agg->commission ?? 0), 2),
                    'delivery_commission' => round((float) ($agg->delivery_commission ?? 0), 2),
                ];
            }
            return $rows;
        }

        if ($range === 'this_month') {
            for ($w = 1; $w <= 4; $w++) {
                $from = $now->copy()->startOfMonth()->addDays(($w - 1) * 7);
                $to = $w === 4 ? $now->copy()->endOfMonth() : $from->copy()->addDays(6)->endOfDay();
                $agg = (clone $txQuery)
                    ->whereBetween('created_at', [$from, $to])
                    ->selectRaw('COALESCE(SUM(order_amount),0) as total_sell, COALESCE(SUM(admin_commission),0) as commission, COALESCE(SUM(delivery_fee_comission),0) as delivery_commission')
                    ->first();
                $rows[] = [
                    'label' => "Week {$w}",
                    'total_sell' => round((float) ($agg->total_sell ?? 0), 2),
                    'commission' => round((float) ($agg->commission ?? 0), 2),
                    'delivery_commission' => round((float) ($agg->delivery_commission ?? 0), 2),
                ];
            }
            return $rows;
        }

        for ($m = 1; $m <= 12; $m++) {
            $from = Carbon::create($now->year, $m, 1)->startOfMonth();
            $to = $from->copy()->endOfMonth();
            $agg = (clone $txQuery)
                ->whereBetween('created_at', [$from, $to])
                ->selectRaw('COALESCE(SUM(order_amount),0) as total_sell, COALESCE(SUM(admin_commission),0) as commission, COALESCE(SUM(delivery_fee_comission),0) as delivery_commission')
                ->first();
            $rows[] = [
                'label' => $from->format('M'),
                'total_sell' => round((float) ($agg->total_sell ?? 0), 2),
                'commission' => round((float) ($agg->commission ?? 0), 2),
                'delivery_commission' => round((float) ($agg->delivery_commission ?? 0), 2),
            ];
        }

        return $rows;
    }

    public function userOverview(int $moduleId, ?int $zoneId, ?array $dateRange = null): array
    {
        $customers = User::query()
            ->when($zoneId, fn ($q, $z) => $q->where('zone_id', $z))
            ->when($dateRange, fn ($q, $r) => $q->whereBetween('created_at', $r))
            ->count();

        $stores = Store::query()
            ->where('module_id', $moduleId)
            ->when($zoneId, fn ($q, $z) => $q->where('zone_id', $z))
            ->when($dateRange, fn ($q, $r) => $q->whereBetween('created_at', $r))
            ->count();

        $deliveryMen = DeliveryMan::query()
            ->where('application_status', 'approved')
            ->when($zoneId, fn ($q, $z) => $q->where('zone_id', $z))
            ->when($dateRange, fn ($q, $r) => $q->whereBetween('created_at', $r))
            ->count();

        return [
            'customers' => $customers,
            'stores' => $stores,
            'delivery_men' => $deliveryMen,
        ];
    }

    public function leaderboards(int $moduleId, ?int $zoneId): array
    {
        $topSellingItems = Item::query()
            ->where('module_id', $moduleId)
            ->when($zoneId, fn ($q, $z) => $q->whereHas('store', fn ($s) => $s->where('zone_id', $z)))
            ->orderByDesc('order_count')
            ->limit(6)
            ->get(['id', 'name', 'price', 'order_count', 'avg_rating', 'rating_count']);

        $topRatedItems = Item::query()
            ->where('module_id', $moduleId)
            ->when($zoneId, fn ($q, $z) => $q->whereHas('store', fn ($s) => $s->where('zone_id', $z)))
            ->orderByDesc('avg_rating')
            ->orderByDesc('rating_count')
            ->limit(6)
            ->get(['id', 'name', 'price', 'order_count', 'avg_rating', 'rating_count']);

        $topStores = Store::query()
            ->where('module_id', $moduleId)
            ->when($zoneId, fn ($q, $z) => $q->where('zone_id', $z))
            ->orderByDesc('order_count')
            ->limit(6)
            ->get(['id', 'name', 'order_count', 'rating']);

        $popularStores = Store::query()
            ->where('module_id', $moduleId)
            ->when($zoneId, fn ($q, $z) => $q->where('zone_id', $z))
            ->orderByDesc('reviews_comments_count')
            ->orderByDesc('order_count')
            ->limit(6)
            ->get(['id', 'name', 'order_count', 'rating', 'reviews_comments_count']);

        $topDeliveryMen = DeliveryMan::query()
            ->where('application_status', 'approved')
            ->when($zoneId, fn ($q, $z) => $q->where('zone_id', $z))
            ->orderByDesc('order_count')
            ->limit(6)
            ->get(['id', 'f_name', 'l_name', 'phone', 'order_count', 'active']);

        $topCustomers = DB::table('orders')
            ->join('users', 'users.id', '=', 'orders.user_id')
            ->where('orders.order_status', 'delivered')
            ->where('orders.is_guest', 0)
            ->when($zoneId, fn ($q, $z) => $q->where('orders.zone_id', $z))
            ->groupBy('users.id', 'users.f_name', 'users.l_name', 'users.phone')
            ->selectRaw('users.id, users.f_name, users.l_name, users.phone, COUNT(orders.id) as orders_count, COALESCE(SUM(orders.order_amount),0) as total_spent')
            ->orderByDesc('orders_count')
            ->limit(6)
            ->get();

        return [
            'top_selling_items' => $topSellingItems,
            'top_rated_items' => $topRatedItems,
            'top_stores' => $topStores,
            'popular_stores' => $popularStores,
            'top_delivery_men' => $topDeliveryMen,
            'top_customers' => $topCustomers,
        ];
    }

    private function resolvePeriodRange(string $period): ?array
    {
        $now = Carbon::now();
        return match ($period) {
            'today' => [$now->copy()->startOfDay(), $now->copy()->endOfDay()],
            'this_week' => [$now->copy()->startOfWeek(), $now->copy()->endOfWeek()],
            'this_month' => [$now->copy()->startOfMonth(), $now->copy()->endOfMonth()],
            'this_year' => [$now->copy()->startOfYear(), $now->copy()->endOfYear()],
            default => null,
        };
    }
}
