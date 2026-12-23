<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\DeliveryMan;
use App\Models\Expense;
use App\Models\OrderTransaction;
use App\Models\ProCustomerTransaction;
use App\Models\SubscriptionTransaction;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class EarningReportController extends Controller
{
    public function adminEarningReport(Request $request): Response
    {
        $payload = $this->buildAdminEarningData($request);

        return Inertia::render('Reports/ReportViewer', [
            'reportKey' => $payload['reportKey'],
            'title' => $payload['title'],
            'summary' => $payload['summary'],
            'columns' => $payload['columns'],
            'rows' => $payload['rows'],
            'filters' => ReportController::filterPayload($request),
            'exportBaseUrl' => $payload['exportBaseUrl'],
        ]);
    }

    public function adminEarningExport(Request $request, string $type)
    {
        $payload = $this->buildAdminEarningData($request, forExport: true);

        return ReportController::streamReportExport('admin-earning-report', $payload['title'], $payload['columns'], $payload['exportRows'], $type);
    }

    public function storeEarningReport(Request $request): Response
    {
        $payload = $this->buildStoreEarningData($request);

        return Inertia::render('Reports/ReportViewer', [
            'reportKey' => $payload['reportKey'],
            'title' => $payload['title'],
            'summary' => $payload['summary'],
            'columns' => $payload['columns'],
            'rows' => $payload['rows'],
            'filters' => ReportController::filterPayload($request),
            'exportBaseUrl' => $payload['exportBaseUrl'],
        ]);
    }

    public function storeEarningExport(Request $request, string $type)
    {
        $payload = $this->buildStoreEarningData($request, forExport: true);

        return ReportController::streamReportExport('store-earning-report', $payload['title'], $payload['columns'], $payload['exportRows'], $type);
    }

    public function deliverymanEarningReport(Request $request): Response
    {
        $payload = $this->buildDeliverymanEarningData($request);

        return Inertia::render('Reports/ReportViewer', [
            'reportKey' => $payload['reportKey'],
            'title' => $payload['title'],
            'summary' => $payload['summary'],
            'columns' => $payload['columns'],
            'rows' => $payload['rows'],
            'filters' => ReportController::filterPayload($request),
            'exportBaseUrl' => $payload['exportBaseUrl'],
        ]);
    }

    public function deliverymanEarningExport(Request $request, string $type)
    {
        $payload = $this->buildDeliverymanEarningData($request, forExport: true);

        return ReportController::streamReportExport('deliveryman-earning-report', $payload['title'], $payload['columns'], $payload['exportRows'], $type);
    }

    private function buildAdminEarningData(Request $request, bool $forExport = false): array
    {
        [$from, $to] = ReportController::resolveDateRange($request);
        $zoneId = ReportController::scopedZoneId($request);
        $moduleId = ReportController::requestedModuleId($request);
        $search = trim((string) $request->query('search', ''));

        $baseQuery = OrderTransaction::query()
            ->with(['order:id,display_id,order_type,additional_charge', 'store:id,name', 'zone:id,name'])
            ->notRefunded()
            ->when($from && $to, fn (Builder $q) => $q->whereBetween('created_at', [$from, $to]))
            ->when($zoneId, fn (Builder $q, int $z) => $q->where('zone_id', $z))
            ->when($moduleId, fn (Builder $q, int $m) => $q->where('module_id', $m))
            ->when($search !== '', function (Builder $q) use ($search) {
                $q->where(function (Builder $sub) use ($search) {
                    $sub->where('order_id', 'like', "%{$search}%")
                        ->orWhereHas('store', fn (Builder $s) => $s->where('name', 'like', "%{$search}%"));
                });
            });

        $agg = (clone $baseQuery)->selectRaw('
            COUNT(*) as total_transactions,
            COALESCE(SUM(order_amount), 0) as total_order_amount,
            COALESCE(SUM(admin_commission), 0) as total_admin_commission,
            COALESCE(SUM(delivery_fee_comission), 0) as delivery_fee_commission,
            COALESCE(SUM(additional_charge), 0) as additional_charge,
            COALESCE(SUM(admin_expense), 0) as total_admin_expense
        ')->first();

        $subEarning = (float) SubscriptionTransaction::query()
            ->where('is_trial', false)
            ->when($from && $to, fn (Builder $q) => $q->whereBetween('created_at', [$from, $to]))
            ->sum('paid_amount');

        $proEarning = (float) ProCustomerTransaction::query()
            ->where('payment_status', 'success')
            ->where('plan_type', 'paid')
            ->when($from && $to, fn (Builder $q) => $q->whereBetween('created_at', [$from, $to]))
            ->sum('amount');

        $expenseFallback = (float) Expense::query()
            ->where('created_by', 'admin')
            ->when($from && $to, fn (Builder $q) => $q->whereBetween('created_at', [$from, $to]))
            ->sum('amount');

        $totalAdminCommission = (float) ($agg->total_admin_commission ?? 0);
        $totalAdminExpense = max((float) ($agg->total_admin_expense ?? 0), $expenseFallback);
        $netAdminEarning = round($totalAdminCommission + $subEarning + $proEarning, 2);

        $columns = [
            ['key' => 'order_id', 'label' => 'Order ID', 'type' => 'number'],
            ['key' => 'store_name', 'label' => 'Store', 'type' => 'text'],
            ['key' => 'zone_name', 'label' => 'Zone', 'type' => 'text'],
            ['key' => 'order_amount', 'label' => 'Order Amount', 'type' => 'currency'],
            ['key' => 'admin_commission', 'label' => 'Admin Commission', 'type' => 'currency'],
            ['key' => 'delivery_fee_commission', 'label' => 'Delivery Commission', 'type' => 'currency'],
            ['key' => 'additional_charge', 'label' => 'Platform Fee', 'type' => 'currency'],
            ['key' => 'admin_expense', 'label' => 'Admin Subsidy', 'type' => 'currency'],
            ['key' => 'created_at', 'label' => 'Date', 'type' => 'date'],
        ];

        $mapRow = fn (OrderTransaction $tx): array => [
            'order_id' => $tx->order_id,
            'store_name' => $tx->store?->name ?? 'Parcel / Platform',
            'zone_name' => $tx->zone?->name ?? 'N/A',
            'order_amount' => round((float) $tx->order_amount, 2),
            'admin_commission' => round((float) $tx->admin_commission, 2),
            'delivery_fee_commission' => round((float) $tx->delivery_fee_comission, 2),
            'additional_charge' => round((float) $tx->additional_charge, 2),
            'admin_expense' => round((float) $tx->admin_expense, 2),
            'created_at' => $tx->created_at?->toDateTimeString() ?? '',
        ];

        $ordered = (clone $baseQuery)->orderByDesc('id');

        return [
            'reportKey' => 'admin-earning-report',
            'title' => 'Admin Earning Report',
            'summary' => [
                'total_transactions' => (int) ($agg->total_transactions ?? 0),
                'total_order_amount' => round((float) ($agg->total_order_amount ?? 0), 2),
                'admin_commission' => round($totalAdminCommission, 2),
                'delivery_fee_commission' => round((float) ($agg->delivery_fee_commission ?? 0), 2),
                'subscription_earning' => round($subEarning, 2),
                'pro_customer_earning' => round($proEarning, 2),
                'admin_expense' => round($totalAdminExpense, 2),
                'net_admin_earning' => $netAdminEarning,
            ],
            'columns' => $columns,
            'rows' => $forExport ? null : $ordered->paginate(25)->withQueryString()->through($mapRow),
            'exportRows' => $forExport ? $ordered->cursor()->map($mapRow) : collect(),
            'exportBaseUrl' => '/admin/transactions/report/admin-earning-report/export',
        ];
    }

    private function buildStoreEarningData(Request $request, bool $forExport = false): array
    {
        [$from, $to] = ReportController::resolveDateRange($request);
        $zoneId = ReportController::scopedZoneId($request);
        $moduleId = ReportController::requestedModuleId($request);
        $storeId = ReportController::requestedStoreId($request);
        $search = trim((string) $request->query('search', ''));

        $baseQuery = OrderTransaction::query()
            ->with(['store:id,name', 'zone:id,name'])
            ->notRefunded()
            ->whereNotNull('store_id')
            ->when($from && $to, fn (Builder $q) => $q->whereBetween('created_at', [$from, $to]))
            ->when($zoneId, fn (Builder $q, int $z) => $q->where('zone_id', $z))
            ->when($moduleId, fn (Builder $q, int $m) => $q->where('module_id', $m))
            ->when($storeId, fn (Builder $q, int $s) => $q->where('store_id', $s))
            ->when($search !== '', function (Builder $q) use ($search) {
                $q->where(function (Builder $sub) use ($search) {
                    $sub->where('order_id', 'like', "%{$search}%")
                        ->orWhereHas('store', fn (Builder $s) => $s->where('name', 'like', "%{$search}%"));
                });
            });

        $agg = (clone $baseQuery)->selectRaw('
            COUNT(*) as total_transactions,
            COALESCE(SUM(order_amount), 0) as total_order_amount,
            COALESCE(SUM(store_amount), 0) as total_store_amount,
            COALESCE(SUM(tax), 0) as total_tax,
            COALESCE(SUM(store_expense), 0) as total_store_expense,
            COALESCE(SUM(admin_commission), 0) as total_admin_commission
        ')->first();

        $columns = [
            ['key' => 'order_id', 'label' => 'Order ID', 'type' => 'number'],
            ['key' => 'store_name', 'label' => 'Store', 'type' => 'text'],
            ['key' => 'zone_name', 'label' => 'Zone', 'type' => 'text'],
            ['key' => 'order_amount', 'label' => 'Order Amount', 'type' => 'currency'],
            ['key' => 'admin_commission', 'label' => 'Commission Deducted', 'type' => 'currency'],
            ['key' => 'tax', 'label' => 'Tax', 'type' => 'currency'],
            ['key' => 'store_expense', 'label' => 'Store Discount/Expense', 'type' => 'currency'],
            ['key' => 'store_amount', 'label' => 'Store Receivable', 'type' => 'currency'],
            ['key' => 'created_at', 'label' => 'Date', 'type' => 'date'],
        ];

        $mapRow = fn (OrderTransaction $tx): array => [
            'order_id' => $tx->order_id,
            'store_name' => $tx->store?->name ?? 'Store #'.$tx->store_id,
            'zone_name' => $tx->zone?->name ?? 'N/A',
            'order_amount' => round((float) $tx->order_amount, 2),
            'admin_commission' => round((float) $tx->admin_commission, 2),
            'tax' => round((float) $tx->tax, 2),
            'store_expense' => round((float) $tx->store_expense, 2),
            'store_amount' => round((float) $tx->store_amount, 2),
            'created_at' => $tx->created_at?->toDateTimeString() ?? '',
        ];

        $ordered = (clone $baseQuery)->orderByDesc('id');

        return [
            'reportKey' => 'store-earning-report',
            'title' => 'Store Earning Report',
            'summary' => [
                'total_transactions' => (int) ($agg->total_transactions ?? 0),
                'total_order_amount' => round((float) ($agg->total_order_amount ?? 0), 2),
                'total_store_earning' => round((float) ($agg->total_store_amount ?? 0), 2),
                'total_tax' => round((float) ($agg->total_tax ?? 0), 2),
                'total_store_expense' => round((float) ($agg->total_store_expense ?? 0), 2),
                'total_commission' => round((float) ($agg->total_admin_commission ?? 0), 2),
            ],
            'columns' => $columns,
            'rows' => $forExport ? null : $ordered->paginate(25)->withQueryString()->through($mapRow),
            'exportRows' => $forExport ? $ordered->cursor()->map($mapRow) : collect(),
            'exportBaseUrl' => '/admin/transactions/report/store-earning-report/export',
        ];
    }

    private function buildDeliverymanEarningData(Request $request, bool $forExport = false): array
    {
        [$from, $to] = ReportController::resolveDateRange($request);
        $zoneId = ReportController::scopedZoneId($request);
        $dmId = $request->query('delivery_man_id');
        $search = trim((string) $request->query('search', ''));

        $dmQuery = DeliveryMan::query()
            ->with(['zone:id,name', 'wallet'])
            ->where('application_status', 'approved')
            ->when($zoneId, fn (Builder $q, int $z) => $q->where('zone_id', $z))
            ->when($dmId && $dmId !== 'all' && is_numeric($dmId), fn (Builder $q) => $q->where('id', (int) $dmId))
            ->when($search !== '', function (Builder $q) use ($search) {
                $q->where(function (Builder $sub) use ($search) {
                    $sub->where('f_name', 'like', "%{$search}%")
                        ->orWhere('l_name', 'like', "%{$search}%")
                        ->orWhere('phone', 'like', "%{$search}%");
                });
            });

        $deliveryMen = $dmQuery->orderBy('f_name')->get();
        $dmIds = $deliveryMen->pluck('id')->all();

        $txAgg = OrderTransaction::query()
            ->whereIn('delivery_man_id', $dmIds ?: [0])
            ->notRefunded()
            ->when($from && $to, fn (Builder $q) => $q->whereBetween('created_at', [$from, $to]))
            ->selectRaw('
                delivery_man_id,
                COUNT(*) as delivered_count,
                COALESCE(SUM(original_delivery_charge), 0) as delivery_commission,
                COALESCE(SUM(dm_tips), 0) as dm_tips
            ')
            ->groupBy('delivery_man_id')
            ->get()
            ->keyBy('delivery_man_id');

        $rowsCollection = $deliveryMen->map(function (DeliveryMan $dm) use ($txAgg): array {
            $stats = $txAgg->get($dm->id);
            $deliveryCommission = round((float) ($stats->delivery_commission ?? 0), 2);
            $tips = round((float) ($stats->dm_tips ?? 0), 2);

            return [
                'delivery_man_id' => $dm->id,
                'name' => $dm->full_name,
                'phone' => (string) $dm->phone,
                'zone_name' => $dm->zone?->name ?? 'N/A',
                'type' => (string) $dm->type,
                'delivered_orders' => (int) ($stats->delivered_count ?? 0),
                'delivery_commission' => $deliveryCommission,
                'dm_tips' => $tips,
                'period_earning' => round($deliveryCommission + $tips, 2),
                'wallet_total_earning' => round((float) ($dm->wallet?->total_earning ?? 0), 2),
                'wallet_withdrawn' => round((float) ($dm->wallet?->total_withdrawn ?? 0), 2),
                'collected_cash' => round((float) ($dm->wallet?->collected_cash ?? 0), 2),
            ];
        });

        $columns = [
            ['key' => 'delivery_man_id', 'label' => 'DM ID', 'type' => 'number'],
            ['key' => 'name', 'label' => 'Deliveryman', 'type' => 'text'],
            ['key' => 'phone', 'label' => 'Phone', 'type' => 'text'],
            ['key' => 'zone_name', 'label' => 'Zone', 'type' => 'text'],
            ['key' => 'delivered_orders', 'label' => 'Orders', 'type' => 'number'],
            ['key' => 'delivery_commission', 'label' => 'Delivery Earning', 'type' => 'currency'],
            ['key' => 'dm_tips', 'label' => 'Tips', 'type' => 'currency'],
            ['key' => 'period_earning', 'label' => 'Period Total', 'type' => 'currency'],
            ['key' => 'wallet_withdrawn', 'label' => 'Withdrawn', 'type' => 'currency'],
            ['key' => 'collected_cash', 'label' => 'Cash in Hand', 'type' => 'currency'],
        ];

        return [
            'reportKey' => 'deliveryman-earning-report',
            'title' => 'Deliveryman Earning Report',
            'summary' => [
                'total_deliverymen' => $rowsCollection->count(),
                'delivered_orders' => (int) $rowsCollection->sum('delivered_orders'),
                'total_delivery_earning' => round((float) $rowsCollection->sum('delivery_commission'), 2),
                'total_dm_tips' => round((float) $rowsCollection->sum('dm_tips'), 2),
                'total_period_earning' => round((float) $rowsCollection->sum('period_earning'), 2),
                'total_collected_cash' => round((float) $rowsCollection->sum('collected_cash'), 2),
            ],
            'columns' => $columns,
            'rows' => $forExport ? null : ReportController::paginateCollection($rowsCollection, $request),
            'exportRows' => $forExport ? $rowsCollection : collect(),
            'exportBaseUrl' => '/admin/transactions/report/deliveryman-earning-report/export',
        ];
    }
}
