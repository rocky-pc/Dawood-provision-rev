<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\BusinessSetting;
use App\Models\Currency;
use App\Models\DisbursementDetails;
use App\Models\Expense;
use App\Models\Item;
use App\Models\Module;
use App\Models\Order;
use App\Models\OrderDetail;
use App\Models\OrderTransaction;
use App\Models\Store;
use App\Models\Zone;
use Barryvdh\DomPDF\Facade\Pdf;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Auth;
use Inertia\Inertia;
use Inertia\Response;
use Rap2hpoutre\FastExcel\FastExcel;

class ReportController extends Controller
{
    public function dayWiseReport(Request $request): Response
    {
        return $this->renderReport($request, ...$this->buildDayWiseData($request));
    }

    public function dayWiseExport(Request $request, string $type)
    {
        $payload = $this->buildDayWiseData($request, forExport: true);

        return self::streamReportExport('day-wise-transactions', $payload['title'], $payload['columns'], $payload['exportRows'], $type);
    }

    public function dayWiseStatementPdf(Request $request, ?int $id = null)
    {
        $lookupId = $id ?? (int) $request->query('id', $request->query('transaction_id', $request->query('order_id', 0)));
        abort_if($lookupId <= 0, 404);

        $zoneId = self::scopedZoneId($request);

        $transaction = OrderTransaction::query()
            ->with(['order.store', 'order.customer', 'store', 'delivery_man', 'zone', 'module'])
            ->where(function (Builder $q) use ($lookupId) {
                $q->where('id', $lookupId)->orWhere('order_id', $lookupId);
            })
            ->when($zoneId, fn (Builder $q, int $z) => $q->where('zone_id', $z))
            ->firstOrFail();

        $currencySymbol = Currency::query()->value('currency_symbol') ?: 'S$';

        return Pdf::loadView('reports.day-wise-statement', [
            'transaction' => $transaction,
            'currencySymbol' => $currencySymbol,
            'businessName' => BusinessSetting::getValue('business_name', 'Dawood Provision'),
            'businessAddress' => BusinessSetting::getValue('address', 'Singapore'),
            'businessPhone' => BusinessSetting::getValue('phone', ''),
            'businessEmail' => BusinessSetting::getValue('email_address', ''),
        ])->download("transaction-statement-{$transaction->order_id}.pdf");
    }

    public function parcelTransactionReport(Request $request): Response
    {
        return $this->renderReport($request, ...$this->buildParcelTransactionData($request));
    }

    public function parcelTransactionExport(Request $request, string $type)
    {
        $payload = $this->buildParcelTransactionData($request, forExport: true);

        return self::streamReportExport('parcel-transactions', $payload['title'], $payload['columns'], $payload['exportRows'], $type);
    }

    public function orderReport(Request $request): Response
    {
        return $this->renderReport($request, ...$this->buildOrderReportData($request));
    }

    public function orderExport(Request $request, string $type)
    {
        $payload = $this->buildOrderReportData($request, forExport: true);

        return self::streamReportExport('order-sales-report', $payload['title'], $payload['columns'], $payload['exportRows'], $type);
    }

    public function parcelReport(Request $request): Response
    {
        return $this->renderReport($request, ...$this->buildParcelReportData($request));
    }

    public function parcelExport(Request $request, string $type)
    {
        $payload = $this->buildParcelReportData($request, forExport: true);

        return self::streamReportExport('parcel-sales-report', $payload['title'], $payload['columns'], $payload['exportRows'], $type);
    }

    public function storeSummaryReport(Request $request): Response
    {
        return $this->renderReport($request, ...$this->buildStoreSummaryData($request));
    }

    public function storeSummaryExport(Request $request, string $type)
    {
        $payload = $this->buildStoreSummaryData($request, forExport: true);

        return self::streamReportExport('store-summary-report', $payload['title'], $payload['columns'], $payload['exportRows'], $type);
    }

    public function storeWiseReport(Request $request): Response
    {
        return $this->renderReport($request, ...$this->buildStoreWiseData($request));
    }

    public function storeWiseExport(Request $request, string $type)
    {
        $payload = $this->buildStoreWiseData($request, forExport: true);

        return self::streamReportExport('store-wise-report', $payload['title'], $payload['columns'], $payload['exportRows'], $type);
    }

    public function itemWiseReport(Request $request): Response
    {
        return $this->renderReport($request, ...$this->buildItemWiseData($request));
    }

    public function itemWiseExport(Request $request, string $type)
    {
        $payload = $this->buildItemWiseData($request, forExport: true);

        return self::streamReportExport('item-wise-report', $payload['title'], $payload['columns'], $payload['exportRows'], $type);
    }

    public function stockReport(Request $request): Response
    {
        return $this->renderReport($request, ...$this->buildStockData($request, lowStockOnly: false));
    }

    public function stockExport(Request $request, string $type)
    {
        $payload = $this->buildStockData($request, lowStockOnly: false, forExport: true);

        return self::streamReportExport('stock-report', $payload['title'], $payload['columns'], $payload['exportRows'], $type);
    }

    public function lowStockReport(Request $request): Response
    {
        return $this->renderReport($request, ...$this->buildStockData($request, lowStockOnly: true));
    }

    public function lowStockExport(Request $request, string $type)
    {
        $payload = $this->buildStockData($request, lowStockOnly: true, forExport: true);

        return self::streamReportExport('low-stock-report', $payload['title'], $payload['columns'], $payload['exportRows'], $type);
    }

    public function expenseReport(Request $request): Response
    {
        return $this->renderReport($request, ...$this->buildExpenseData($request));
    }

    public function expenseExport(Request $request, string $type)
    {
        $payload = $this->buildExpenseData($request, forExport: true);

        return self::streamReportExport('expense-report', $payload['title'], $payload['columns'], $payload['exportRows'], $type);
    }

    public function disbursementReport(Request $request): Response
    {
        return $this->renderReport($request, ...$this->buildDisbursementData($request));
    }

    public function disbursementExport(Request $request, string $type)
    {
        $payload = $this->buildDisbursementData($request, forExport: true);

        return self::streamReportExport('disbursement-report', $payload['title'], $payload['columns'], $payload['exportRows'], $type);
    }

    private function buildDayWiseData(Request $request, bool $forExport = false): array
    {
        [$from, $to] = self::resolveDateRange($request);
        $zoneId = self::scopedZoneId($request);
        $moduleId = self::requestedModuleId($request);
        $search = trim((string) $request->query('search', ''));

        $baseQuery = OrderTransaction::query()
            ->with(['order.customer:id,f_name,l_name', 'store:id,name', 'zone:id,name', 'module:id,module_name'])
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
            COUNT(*) as total_count,
            COALESCE(SUM(order_amount), 0) as total_order_amount,
            COALESCE(SUM(admin_commission), 0) as total_admin_commission,
            COALESCE(SUM(store_amount), 0) as total_store_amount,
            COALESCE(SUM(tax), 0) as total_tax,
            COALESCE(SUM(delivery_charge), 0) as total_delivery_charge
        ')->first();

        $columns = [
            ['key' => 'id', 'label' => 'ID', 'type' => 'number'],
            ['key' => 'order_id', 'label' => 'Order ID', 'type' => 'number'],
            ['key' => 'store_name', 'label' => 'Store', 'type' => 'text'],
            ['key' => 'customer_name', 'label' => 'Customer', 'type' => 'text'],
            ['key' => 'order_amount', 'label' => 'Order Amount', 'type' => 'currency'],
            ['key' => 'store_amount', 'label' => 'Store Amount', 'type' => 'currency'],
            ['key' => 'admin_commission', 'label' => 'Admin Commission', 'type' => 'currency'],
            ['key' => 'delivery_charge', 'label' => 'Delivery Charge', 'type' => 'currency'],
            ['key' => 'tax', 'label' => 'Tax', 'type' => 'currency'],
            ['key' => 'received_by', 'label' => 'Received By', 'type' => 'text'],
            ['key' => 'status', 'label' => 'Status', 'type' => 'status'],
            ['key' => 'created_at', 'label' => 'Date', 'type' => 'date'],
        ];

        $mapRow = fn (OrderTransaction $tx): array => [
            'id' => $tx->id,
            'order_id' => $tx->order_id,
            'store_name' => $tx->store?->name ?? 'Parcel / Platform',
            'customer_name' => trim(($tx->order?->customer?->f_name ?? '').' '.($tx->order?->customer?->l_name ?? '')) ?: 'Guest',
            'order_amount' => round((float) $tx->order_amount, 2),
            'store_amount' => round((float) $tx->store_amount, 2),
            'admin_commission' => round((float) $tx->admin_commission, 2),
            'delivery_charge' => round((float) $tx->delivery_charge, 2),
            'tax' => round((float) $tx->tax, 2),
            'received_by' => (string) $tx->received_by,
            'status' => $tx->status ?: 'completed',
            'created_at' => $tx->created_at?->toDateTimeString() ?? '',
            'statement_url' => "/admin/transactions/report/day-wise-statement-pdf/{$tx->id}",
        ];

        $ordered = (clone $baseQuery)->orderByDesc('id');
        $rows = $forExport
            ? null
            : $ordered->paginate(25)->withQueryString()->through($mapRow);

        return [
            'reportKey' => 'day-wise-report',
            'title' => 'Day-Wise Transaction Report',
            'summary' => [
                'total_transactions' => (int) ($agg->total_count ?? 0),
                'total_order_amount' => round((float) ($agg->total_order_amount ?? 0), 2),
                'admin_commission' => round((float) ($agg->total_admin_commission ?? 0), 2),
                'store_amount' => round((float) ($agg->total_store_amount ?? 0), 2),
                'total_tax' => round((float) ($agg->total_tax ?? 0), 2),
                'total_delivery_charge' => round((float) ($agg->total_delivery_charge ?? 0), 2),
            ],
            'columns' => $columns,
            'rows' => $rows,
            'exportRows' => $forExport ? $ordered->cursor()->map($mapRow) : collect(),
            'exportBaseUrl' => '/admin/transactions/report/day-wise-report/export',
        ];
    }

    private function buildParcelTransactionData(Request $request, bool $forExport = false): array
    {
        [$from, $to] = self::resolveDateRange($request);
        $zoneId = self::scopedZoneId($request);
        $search = trim((string) $request->query('search', ''));

        $baseQuery = OrderTransaction::query()
            ->with(['order.customer:id,f_name,l_name', 'delivery_man:id,f_name,l_name', 'zone:id,name'])
            ->where(function (Builder $q) {
                $q->whereNotNull('parcel_catgory_id')
                    ->orWhereHas('order', fn (Builder $o) => $o->where('order_type', 'parcel'));
            })
            ->when($from && $to, fn (Builder $q) => $q->whereBetween('created_at', [$from, $to]))
            ->when($zoneId, fn (Builder $q, int $z) => $q->where('zone_id', $z))
            ->when($search !== '', fn (Builder $q) => $q->where('order_id', 'like', "%{$search}%"));

        $agg = (clone $baseQuery)->selectRaw('
            COUNT(*) as total_count,
            COALESCE(SUM(order_amount), 0) as total_order_amount,
            COALESCE(SUM(admin_commission), 0) as total_admin_commission,
            COALESCE(SUM(original_delivery_charge), 0) as total_dm_earning,
            COALESCE(SUM(tax), 0) as total_tax
        ')->first();

        $columns = [
            ['key' => 'id', 'label' => 'ID', 'type' => 'number'],
            ['key' => 'order_id', 'label' => 'Order ID', 'type' => 'number'],
            ['key' => 'customer_name', 'label' => 'Customer', 'type' => 'text'],
            ['key' => 'delivery_man', 'label' => 'Deliveryman', 'type' => 'text'],
            ['key' => 'order_amount', 'label' => 'Order Amount', 'type' => 'currency'],
            ['key' => 'dm_earning', 'label' => 'DM Commission', 'type' => 'currency'],
            ['key' => 'admin_commission', 'label' => 'Admin Commission', 'type' => 'currency'],
            ['key' => 'tax', 'label' => 'Tax', 'type' => 'currency'],
            ['key' => 'received_by', 'label' => 'Received By', 'type' => 'text'],
            ['key' => 'created_at', 'label' => 'Date', 'type' => 'date'],
        ];

        $mapRow = fn (OrderTransaction $tx): array => [
            'id' => $tx->id,
            'order_id' => $tx->order_id,
            'customer_name' => trim(($tx->order?->customer?->f_name ?? '').' '.($tx->order?->customer?->l_name ?? '')) ?: 'Guest',
            'delivery_man' => $tx->delivery_man?->full_name ?: 'Unassigned',
            'order_amount' => round((float) $tx->order_amount, 2),
            'dm_earning' => round((float) $tx->original_delivery_charge, 2),
            'admin_commission' => round((float) $tx->admin_commission, 2),
            'tax' => round((float) $tx->tax, 2),
            'received_by' => (string) $tx->received_by,
            'created_at' => $tx->created_at?->toDateTimeString() ?? '',
        ];

        $ordered = (clone $baseQuery)->orderByDesc('id');

        return [
            'reportKey' => 'parcel-transaction-report',
            'title' => 'Parcel Transaction Report',
            'summary' => [
                'total_transactions' => (int) ($agg->total_count ?? 0),
                'total_order_amount' => round((float) ($agg->total_order_amount ?? 0), 2),
                'admin_commission' => round((float) ($agg->total_admin_commission ?? 0), 2),
                'dm_earning' => round((float) ($agg->total_dm_earning ?? 0), 2),
                'total_tax' => round((float) ($agg->total_tax ?? 0), 2),
            ],
            'columns' => $columns,
            'rows' => $forExport ? null : $ordered->paginate(25)->withQueryString()->through($mapRow),
            'exportRows' => $forExport ? $ordered->cursor()->map($mapRow) : collect(),
            'exportBaseUrl' => '/admin/transactions/report/parcel-transaction-report/export',
        ];
    }

    private function buildOrderReportData(Request $request, bool $forExport = false): array
    {
        [$from, $to] = self::resolveDateRange($request);
        $zoneId = self::scopedZoneId($request);
        $moduleId = self::requestedModuleId($request);
        $storeId = self::requestedStoreId($request);
        $status = (string) $request->query('status', 'all');
        $search = trim((string) $request->query('search', ''));

        $baseQuery = Order::query()
            ->withoutRepeatContainer()
            ->with(['store:id,name', 'customer:id,f_name,l_name'])
            ->where('order_type', '<>', 'parcel')
            ->when($from && $to, fn (Builder $q) => $q->whereBetween('created_at', [$from, $to]))
            ->when($zoneId, fn (Builder $q, int $z) => $q->where('zone_id', $z))
            ->when($moduleId, fn (Builder $q, int $m) => $q->where('module_id', $m))
            ->when($storeId, fn (Builder $q, int $s) => $q->where('store_id', $s))
            ->when($status !== '' && $status !== 'all', fn (Builder $q) => $q->where('order_status', $status))
            ->when($search !== '', function (Builder $q) use ($search) {
                $q->where(function (Builder $sub) use ($search) {
                    $sub->where('id', 'like', "%{$search}%")
                        ->orWhere('display_id', 'like', "%{$search}%")
                        ->orWhereHas('store', fn (Builder $s) => $s->where('name', 'like', "%{$search}%"));
                });
            });

        $agg = (clone $baseQuery)->selectRaw('
            COUNT(*) as total_orders,
            COALESCE(SUM(order_amount), 0) as total_sales,
            COALESCE(SUM(total_tax_amount), 0) as total_tax,
            COALESCE(SUM(delivery_charge), 0) as total_delivery_charge,
            COALESCE(SUM(coupon_discount_amount + store_discount_amount), 0) as total_discounts
        ')->first();

        $columns = [
            ['key' => 'id', 'label' => 'Order ID', 'type' => 'number'],
            ['key' => 'display_id', 'label' => 'Ref', 'type' => 'text'],
            ['key' => 'store_name', 'label' => 'Store', 'type' => 'text'],
            ['key' => 'customer_name', 'label' => 'Customer', 'type' => 'text'],
            ['key' => 'order_amount', 'label' => 'Order Amount', 'type' => 'currency'],
            ['key' => 'total_tax_amount', 'label' => 'Tax', 'type' => 'currency'],
            ['key' => 'delivery_charge', 'label' => 'Delivery Fee', 'type' => 'currency'],
            ['key' => 'order_status', 'label' => 'Order Status', 'type' => 'status'],
            ['key' => 'payment_status', 'label' => 'Payment Status', 'type' => 'status'],
            ['key' => 'created_at', 'label' => 'Date', 'type' => 'date'],
        ];

        $mapRow = fn (Order $o): array => [
            'id' => $o->id,
            'display_id' => $o->display_id ?: '#'.$o->id,
            'store_name' => $o->store?->name ?? 'N/A',
            'customer_name' => trim(($o->customer?->f_name ?? '').' '.($o->customer?->l_name ?? '')) ?: 'Guest',
            'order_amount' => round((float) $o->order_amount, 2),
            'total_tax_amount' => round((float) $o->total_tax_amount, 2),
            'delivery_charge' => round((float) $o->delivery_charge, 2),
            'order_status' => (string) $o->order_status,
            'payment_status' => (string) $o->payment_status,
            'created_at' => $o->created_at?->toDateTimeString() ?? '',
        ];

        $ordered = (clone $baseQuery)->orderByDesc('id');

        return [
            'reportKey' => 'order-report',
            'title' => 'Order Sales Report',
            'summary' => [
                'total_orders' => (int) ($agg->total_orders ?? 0),
                'total_sales' => round((float) ($agg->total_sales ?? 0), 2),
                'total_tax' => round((float) ($agg->total_tax ?? 0), 2),
                'total_delivery_charge' => round((float) ($agg->total_delivery_charge ?? 0), 2),
                'total_discounts' => round((float) ($agg->total_discounts ?? 0), 2),
            ],
            'columns' => $columns,
            'rows' => $forExport ? null : $ordered->paginate(25)->withQueryString()->through($mapRow),
            'exportRows' => $forExport ? $ordered->cursor()->map($mapRow) : collect(),
            'exportBaseUrl' => '/admin/transactions/report/order-report/export',
        ];
    }

    private function buildParcelReportData(Request $request, bool $forExport = false): array
    {
        [$from, $to] = self::resolveDateRange($request);
        $zoneId = self::scopedZoneId($request);
        $status = (string) $request->query('status', 'all');
        $search = trim((string) $request->query('search', ''));

        $baseQuery = Order::query()
            ->with(['customer:id,f_name,l_name', 'delivery_man:id,f_name,l_name', 'zone:id,name'])
            ->where('order_type', 'parcel')
            ->when($from && $to, fn (Builder $q) => $q->whereBetween('created_at', [$from, $to]))
            ->when($zoneId, fn (Builder $q, int $z) => $q->where('zone_id', $z))
            ->when($status !== '' && $status !== 'all', fn (Builder $q) => $q->where('order_status', $status))
            ->when($search !== '', function (Builder $q) use ($search) {
                $q->where(function (Builder $sub) use ($search) {
                    $sub->where('id', 'like', "%{$search}%")
                        ->orWhere('display_id', 'like', "%{$search}%");
                });
            });

        $agg = (clone $baseQuery)->selectRaw('
            COUNT(*) as total_parcels,
            COALESCE(SUM(order_amount), 0) as total_amount,
            COALESCE(SUM(delivery_charge), 0) as total_delivery_charge,
            COALESCE(SUM(total_tax_amount), 0) as total_tax
        ')->first();

        $columns = [
            ['key' => 'id', 'label' => 'Order ID', 'type' => 'number'],
            ['key' => 'display_id', 'label' => 'Ref', 'type' => 'text'],
            ['key' => 'customer_name', 'label' => 'Sender', 'type' => 'text'],
            ['key' => 'delivery_man', 'label' => 'Rider', 'type' => 'text'],
            ['key' => 'zone_name', 'label' => 'Zone', 'type' => 'text'],
            ['key' => 'order_amount', 'label' => 'Total Amount', 'type' => 'currency'],
            ['key' => 'delivery_charge', 'label' => 'Delivery Charge', 'type' => 'currency'],
            ['key' => 'order_status', 'label' => 'Status', 'type' => 'status'],
            ['key' => 'created_at', 'label' => 'Date', 'type' => 'date'],
        ];

        $mapRow = fn (Order $o): array => [
            'id' => $o->id,
            'display_id' => $o->display_id ?: '#'.$o->id,
            'customer_name' => trim(($o->customer?->f_name ?? '').' '.($o->customer?->l_name ?? '')) ?: 'Guest',
            'delivery_man' => $o->delivery_man?->full_name ?: 'Unassigned',
            'zone_name' => $o->zone?->name ?? 'N/A',
            'order_amount' => round((float) $o->order_amount, 2),
            'delivery_charge' => round((float) $o->delivery_charge, 2),
            'order_status' => (string) $o->order_status,
            'created_at' => $o->created_at?->toDateTimeString() ?? '',
        ];

        $ordered = (clone $baseQuery)->orderByDesc('id');

        return [
            'reportKey' => 'parcel-report',
            'title' => 'Parcel Sales Report',
            'summary' => [
                'total_parcels' => (int) ($agg->total_parcels ?? 0),
                'total_amount' => round((float) ($agg->total_amount ?? 0), 2),
                'total_delivery_charge' => round((float) ($agg->total_delivery_charge ?? 0), 2),
                'total_tax' => round((float) ($agg->total_tax ?? 0), 2),
            ],
            'columns' => $columns,
            'rows' => $forExport ? null : $ordered->paginate(25)->withQueryString()->through($mapRow),
            'exportRows' => $forExport ? $ordered->cursor()->map($mapRow) : collect(),
            'exportBaseUrl' => '/admin/transactions/report/parcel-report/export',
        ];
    }

    private function buildStoreSummaryData(Request $request, bool $forExport = false): array
    {
        [$from, $to] = self::resolveDateRange($request);
        $zoneId = self::scopedZoneId($request);
        $moduleId = self::requestedModuleId($request);
        $search = trim((string) $request->query('search', ''));

        $storesQuery = Store::query()
            ->with(['zone:id,name', 'module:id,module_name'])
            ->when($zoneId, fn (Builder $q, int $z) => $q->where('zone_id', $z))
            ->when($moduleId, fn (Builder $q, int $m) => $q->where('module_id', $m))
            ->when($search !== '', fn (Builder $q) => $q->where('name', 'like', "%{$search}%"));

        $stores = $storesQuery->orderBy('name')->get();
        $storeIds = $stores->pluck('id')->all();

        $txAgg = OrderTransaction::query()
            ->whereIn('store_id', $storeIds ?: [0])
            ->notRefunded()
            ->when($from && $to, fn (Builder $q) => $q->whereBetween('created_at', [$from, $to]))
            ->selectRaw('
                store_id,
                COUNT(*) as tx_count,
                COALESCE(SUM(order_amount), 0) as total_sales,
                COALESCE(SUM(admin_commission), 0) as total_commission,
                COALESCE(SUM(store_amount), 0) as store_earning
            ')
            ->groupBy('store_id')
            ->get()
            ->keyBy('store_id');

        $orderCounts = Order::query()
            ->whereIn('store_id', $storeIds ?: [0])
            ->withoutRepeatContainer()
            ->when($from && $to, fn (Builder $q) => $q->whereBetween('created_at', [$from, $to]))
            ->selectRaw('store_id, COUNT(*) as order_count')
            ->groupBy('store_id')
            ->pluck('order_count', 'store_id');

        $rowsCollection = $stores->map(function (Store $store) use ($txAgg, $orderCounts): array {
            $stats = $txAgg->get($store->id);
            $txCount = (int) ($stats->tx_count ?? 0);
            $totalSales = round((float) ($stats->total_sales ?? 0), 2);
            $ordersCount = (int) ($orderCounts->get($store->id) ?? $txCount);

            return [
                'store_id' => $store->id,
                'store_name' => $store->name,
                'zone_name' => $store->zone?->name ?? 'N/A',
                'module_name' => $store->module?->module_name ?? 'N/A',
                'total_orders' => $ordersCount,
                'total_sales' => $totalSales,
                'avg_order_value' => $txCount > 0 ? round($totalSales / $txCount, 2) : 0.0,
                'admin_commission' => round((float) ($stats->total_commission ?? 0), 2),
                'store_earning' => round((float) ($stats->store_earning ?? 0), 2),
                'status' => $store->status ? 'active' : 'inactive',
            ];
        });

        $columns = [
            ['key' => 'store_id', 'label' => 'Store ID', 'type' => 'number'],
            ['key' => 'store_name', 'label' => 'Store Name', 'type' => 'text'],
            ['key' => 'zone_name', 'label' => 'Zone', 'type' => 'text'],
            ['key' => 'module_name', 'label' => 'Module', 'type' => 'text'],
            ['key' => 'total_orders', 'label' => 'Orders', 'type' => 'number'],
            ['key' => 'total_sales', 'label' => 'Total Sales', 'type' => 'currency'],
            ['key' => 'avg_order_value', 'label' => 'Avg Order', 'type' => 'currency'],
            ['key' => 'admin_commission', 'label' => 'Commission', 'type' => 'currency'],
            ['key' => 'store_earning', 'label' => 'Store Earning', 'type' => 'currency'],
            ['key' => 'status', 'label' => 'Status', 'type' => 'status'],
        ];

        $summary = [
            'total_stores' => $rowsCollection->count(),
            'total_orders' => (int) $rowsCollection->sum('total_orders'),
            'total_sales' => round((float) $rowsCollection->sum('total_sales'), 2),
            'admin_commission' => round((float) $rowsCollection->sum('admin_commission'), 2),
            'store_earning' => round((float) $rowsCollection->sum('store_earning'), 2),
        ];

        return [
            'reportKey' => 'store-summary-report',
            'title' => 'Store Summary Report',
            'summary' => $summary,
            'columns' => $columns,
            'rows' => $forExport ? null : self::paginateCollection($rowsCollection, $request),
            'exportRows' => $forExport ? $rowsCollection : collect(),
            'exportBaseUrl' => '/admin/transactions/report/store-summary-report/export',
        ];
    }

    private function buildStoreWiseData(Request $request, bool $forExport = false): array
    {
        [$from, $to] = self::resolveDateRange($request);
        $zoneId = self::scopedZoneId($request);
        $moduleId = self::requestedModuleId($request);
        $storeId = self::requestedStoreId($request);
        $search = trim((string) $request->query('search', ''));

        $baseQuery = Order::query()
            ->withoutRepeatContainer()
            ->with(['store:id,name', 'customer:id,f_name,l_name', 'zone:id,name'])
            ->where('order_type', '<>', 'parcel')
            ->whereNotNull('store_id')
            ->when($from && $to, fn (Builder $q) => $q->whereBetween('created_at', [$from, $to]))
            ->when($zoneId, fn (Builder $q, int $z) => $q->where('zone_id', $z))
            ->when($moduleId, fn (Builder $q, int $m) => $q->where('module_id', $m))
            ->when($storeId, fn (Builder $q, int $s) => $q->where('store_id', $s))
            ->when($search !== '', function (Builder $q) use ($search) {
                $q->where(function (Builder $sub) use ($search) {
                    $sub->where('id', 'like', "%{$search}%")
                        ->orWhereHas('store', fn (Builder $s) => $s->where('name', 'like', "%{$search}%"));
                });
            });

        $agg = (clone $baseQuery)->selectRaw('
            COUNT(*) as total_orders,
            COALESCE(SUM(order_amount), 0) as total_sales,
            COALESCE(SUM(store_discount_amount + coupon_discount_amount), 0) as total_discounts,
            COALESCE(SUM(total_tax_amount), 0) as total_tax
        ')->first();

        $columns = [
            ['key' => 'order_id', 'label' => 'Order ID', 'type' => 'number'],
            ['key' => 'store_name', 'label' => 'Store', 'type' => 'text'],
            ['key' => 'zone_name', 'label' => 'Zone', 'type' => 'text'],
            ['key' => 'customer_name', 'label' => 'Customer', 'type' => 'text'],
            ['key' => 'order_amount', 'label' => 'Order Amount', 'type' => 'currency'],
            ['key' => 'total_tax_amount', 'label' => 'Tax', 'type' => 'currency'],
            ['key' => 'order_status', 'label' => 'Status', 'type' => 'status'],
            ['key' => 'created_at', 'label' => 'Date', 'type' => 'date'],
        ];

        $mapRow = fn (Order $o): array => [
            'order_id' => $o->id,
            'store_name' => $o->store?->name ?? 'N/A',
            'zone_name' => $o->zone?->name ?? 'N/A',
            'customer_name' => trim(($o->customer?->f_name ?? '').' '.($o->customer?->l_name ?? '')) ?: 'Guest',
            'order_amount' => round((float) $o->order_amount, 2),
            'total_tax_amount' => round((float) $o->total_tax_amount, 2),
            'order_status' => (string) $o->order_status,
            'created_at' => $o->created_at?->toDateTimeString() ?? '',
        ];

        $ordered = (clone $baseQuery)->orderByDesc('id');

        return [
            'reportKey' => 'store-wise-report',
            'title' => 'Store-Wise Performance Report',
            'summary' => [
                'total_orders' => (int) ($agg->total_orders ?? 0),
                'total_sales' => round((float) ($agg->total_sales ?? 0), 2),
                'total_discounts' => round((float) ($agg->total_discounts ?? 0), 2),
                'total_tax' => round((float) ($agg->total_tax ?? 0), 2),
            ],
            'columns' => $columns,
            'rows' => $forExport ? null : $ordered->paginate(25)->withQueryString()->through($mapRow),
            'exportRows' => $forExport ? $ordered->cursor()->map($mapRow) : collect(),
            'exportBaseUrl' => '/admin/transactions/report/store-wise-report/export',
        ];
    }

    private function buildItemWiseData(Request $request, bool $forExport = false): array
    {
        [$from, $to] = self::resolveDateRange($request);
        $zoneId = self::scopedZoneId($request);
        $moduleId = self::requestedModuleId($request);
        $storeId = self::requestedStoreId($request);
        $search = trim((string) $request->query('search', ''));

        $detailsQuery = OrderDetail::query()
            ->whereNotNull('item_id')
            ->whereHas('order', function (Builder $o) use ($from, $to, $zoneId, $moduleId, $storeId) {
                $o->where('order_status', 'delivered')
                    ->when($from && $to, fn (Builder $q) => $q->whereBetween('created_at', [$from, $to]))
                    ->when($zoneId, fn (Builder $q, int $z) => $q->where('zone_id', $z))
                    ->when($moduleId, fn (Builder $q, int $m) => $q->where('module_id', $m))
                    ->when($storeId, fn (Builder $q, int $s) => $q->where('store_id', $s));
            })
            ->whereHas('item', function (Builder $i) use ($search) {
                $i->when($search !== '', fn (Builder $q) => $q->where('name', 'like', "%{$search}%"));
            });

        $grouped = $detailsQuery
            ->selectRaw('
                item_id,
                COUNT(DISTINCT order_id) as order_count,
                COALESCE(SUM(quantity), 0) as total_qty,
                COALESCE(SUM(price * quantity), 0) as gross_sales,
                COALESCE(SUM(discount_on_item * quantity), 0) as total_discount,
                COALESCE(SUM(tax_amount), 0) as total_tax
            ')
            ->groupBy('item_id')
            ->orderByDesc('total_qty')
            ->get();

        $items = Item::query()
            ->with(['store:id,name', 'category:id,name'])
            ->whereIn('id', $grouped->pluck('item_id')->all() ?: [0])
            ->get()
            ->keyBy('id');

        $rowsCollection = $grouped->map(function ($row) use ($items): array {
            $item = $items->get($row->item_id);

            return [
                'item_id' => (int) $row->item_id,
                'item_name' => $item?->name ?? 'Item #'.$row->item_id,
                'store_name' => $item?->store?->name ?? 'N/A',
                'category_name' => $item?->category?->name ?? 'N/A',
                'order_count' => (int) $row->order_count,
                'total_qty' => (int) $row->total_qty,
                'gross_sales' => round((float) $row->gross_sales, 2),
                'total_discount' => round((float) $row->total_discount, 2),
                'total_tax' => round((float) $row->total_tax, 2),
                'current_stock' => (int) ($item?->stock ?? 0),
            ];
        });

        $columns = [
            ['key' => 'item_id', 'label' => 'Item ID', 'type' => 'number'],
            ['key' => 'item_name', 'label' => 'Item Name', 'type' => 'text'],
            ['key' => 'store_name', 'label' => 'Store', 'type' => 'text'],
            ['key' => 'category_name', 'label' => 'Category', 'type' => 'text'],
            ['key' => 'order_count', 'label' => 'Orders', 'type' => 'number'],
            ['key' => 'total_qty', 'label' => 'Qty Sold', 'type' => 'number'],
            ['key' => 'gross_sales', 'label' => 'Gross Sales', 'type' => 'currency'],
            ['key' => 'total_discount', 'label' => 'Discount', 'type' => 'currency'],
            ['key' => 'current_stock', 'label' => 'Stock', 'type' => 'number'],
        ];

        return [
            'reportKey' => 'item-wise-report',
            'title' => 'Item-Wise Sales Report',
            'summary' => [
                'unique_items' => $rowsCollection->count(),
                'total_qty_sold' => (int) $rowsCollection->sum('total_qty'),
                'gross_sales' => round((float) $rowsCollection->sum('gross_sales'), 2),
                'total_discount' => round((float) $rowsCollection->sum('total_discount'), 2),
            ],
            'columns' => $columns,
            'rows' => $forExport ? null : self::paginateCollection($rowsCollection, $request),
            'exportRows' => $forExport ? $rowsCollection : collect(),
            'exportBaseUrl' => '/admin/transactions/report/item-wise-report/export',
        ];
    }

    private function buildStockData(Request $request, bool $lowStockOnly, bool $forExport = false): array
    {
        $zoneId = self::scopedZoneId($request);
        $moduleId = self::requestedModuleId($request);
        $storeId = self::requestedStoreId($request);
        $search = trim((string) $request->query('search', ''));
        $threshold = (int) $request->query('threshold', BusinessSetting::getValue('stock_limit', 10));

        $baseQuery = Item::query()
            ->with(['store:id,name,zone_id', 'category:id,name'])
            ->when($zoneId, fn (Builder $q, int $z) => $q->whereHas('store', fn (Builder $s) => $s->where('zone_id', $z)))
            ->when($moduleId, fn (Builder $q, int $m) => $q->where('module_id', $m))
            ->when($storeId, fn (Builder $q, int $s) => $q->where('store_id', $s))
            ->when($lowStockOnly, fn (Builder $q) => $q->where('stock', '<=', $threshold))
            ->when($search !== '', function (Builder $q) use ($search) {
                $q->where(function (Builder $sub) use ($search) {
                    $sub->where('name', 'like', "%{$search}%")
                        ->orWhereHas('store', fn (Builder $s) => $s->where('name', 'like', "%{$search}%"));
                });
            });

        $agg = (clone $baseQuery)->selectRaw('
            COUNT(*) as total_items,
            COALESCE(SUM(stock), 0) as total_units,
            COALESCE(SUM(price * stock), 0) as inventory_value
        ')->first();

        $columns = [
            ['key' => 'id', 'label' => 'ID', 'type' => 'number'],
            ['key' => 'name', 'label' => 'Item', 'type' => 'text'],
            ['key' => 'store_name', 'label' => 'Store', 'type' => 'text'],
            ['key' => 'category_name', 'label' => 'Category', 'type' => 'text'],
            ['key' => 'price', 'label' => 'Unit Price', 'type' => 'currency'],
            ['key' => 'stock', 'label' => 'Stock', 'type' => 'number'],
            ['key' => 'order_count', 'label' => 'Total Sold', 'type' => 'number'],
            ['key' => 'status', 'label' => 'Status', 'type' => 'status'],
        ];

        $mapRow = fn (Item $item): array => [
            'id' => $item->id,
            'name' => $item->name,
            'store_name' => $item->store?->name ?? 'N/A',
            'category_name' => $item->category?->name ?? 'N/A',
            'price' => round((float) $item->price, 2),
            'stock' => (int) ($item->stock ?? 0),
            'order_count' => (int) ($item->order_count ?? 0),
            'status' => $item->status ? 'active' : 'inactive',
        ];

        $ordered = (clone $baseQuery)->orderBy($lowStockOnly ? 'stock' : 'id');

        return [
            'reportKey' => $lowStockOnly ? 'low-stock-report' : 'stock-report',
            'title' => $lowStockOnly ? 'Low Stock Alert Report' : 'Inventory Stock Report',
            'summary' => [
                'total_items' => (int) ($agg->total_items ?? 0),
                'total_units' => (int) ($agg->total_units ?? 0),
                'inventory_value' => round((float) ($agg->inventory_value ?? 0), 2),
                'threshold' => $threshold,
            ],
            'columns' => $columns,
            'rows' => $forExport ? null : $ordered->paginate(25)->withQueryString()->through($mapRow),
            'exportRows' => $forExport ? $ordered->cursor()->map($mapRow) : collect(),
            'exportBaseUrl' => $lowStockOnly
                ? '/admin/transactions/report/low-stock-report/export'
                : '/admin/transactions/report/stock-report/export',
        ];
    }

    private function buildExpenseData(Request $request, bool $forExport = false): array
    {
        [$from, $to] = self::resolveDateRange($request);
        $search = trim((string) $request->query('search', ''));
        $createdBy = (string) $request->query('created_by', 'all');

        $baseQuery = Expense::query()
            ->whereNull('trip_id')
            ->whereNull('ride_id')
            ->whereNull('service_booking_id')
            ->when($from && $to, fn (Builder $q) => $q->whereBetween('created_at', [$from, $to]))
            ->when($createdBy !== '' && $createdBy !== 'all', fn (Builder $q) => $q->where('created_by', $createdBy))
            ->when($search !== '', function (Builder $q) use ($search) {
                $q->where(function (Builder $sub) use ($search) {
                    $sub->where('type', 'like', "%{$search}%")
                        ->orWhere('description', 'like', "%{$search}%")
                        ->orWhere('order_id', 'like', "%{$search}%");
                });
            });

        $agg = (clone $baseQuery)->selectRaw('
            COUNT(*) as total_count,
            COALESCE(SUM(amount), 0) as total_amount
        ')->first();

        $columns = [
            ['key' => 'id', 'label' => 'ID', 'type' => 'number'],
            ['key' => 'type', 'label' => 'Expense Type', 'type' => 'text'],
            ['key' => 'order_id', 'label' => 'Order ID', 'type' => 'number'],
            ['key' => 'created_by', 'label' => 'Created By', 'type' => 'text'],
            ['key' => 'amount', 'label' => 'Amount', 'type' => 'currency'],
            ['key' => 'description', 'label' => 'Description', 'type' => 'text'],
            ['key' => 'created_at', 'label' => 'Date', 'type' => 'date'],
        ];

        $mapRow = fn (Expense $e): array => [
            'id' => $e->id,
            'type' => (string) $e->type,
            'order_id' => $e->order_id,
            'created_by' => (string) ($e->created_by ?? 'admin'),
            'amount' => round((float) $e->amount, 2),
            'description' => (string) ($e->description ?? ''),
            'created_at' => $e->created_at?->toDateTimeString() ?? '',
        ];

        $ordered = (clone $baseQuery)->orderByDesc('id');

        return [
            'reportKey' => 'expense-report',
            'title' => 'Expense Report',
            'summary' => [
                'total_records' => (int) ($agg->total_count ?? 0),
                'total_expense' => round((float) ($agg->total_amount ?? 0), 2),
            ],
            'columns' => $columns,
            'rows' => $forExport ? null : $ordered->paginate(25)->withQueryString()->through($mapRow),
            'exportRows' => $forExport ? $ordered->cursor()->map($mapRow) : collect(),
            'exportBaseUrl' => '/admin/transactions/report/expense-report/export',
        ];
    }

    private function buildDisbursementData(Request $request, bool $forExport = false): array
    {
        [$from, $to] = self::resolveDateRange($request);
        $tab = (string) $request->query('tab', 'all');
        $status = (string) $request->query('status', 'all');
        $search = trim((string) $request->query('search', ''));

        $baseQuery = DisbursementDetails::query()
            ->with(['disbursement:id,title,created_for', 'store:id,name', 'vendor:id,f_name,l_name', 'deliveryMan:id,f_name,l_name'])
            ->when($from && $to, fn (Builder $q) => $q->whereBetween('created_at', [$from, $to]))
            ->when($tab === 'store', fn (Builder $q) => $q->whereNotNull('vendor_id'))
            ->when($tab === 'dm', fn (Builder $q) => $q->whereNotNull('delivery_man_id'))
            ->when($status !== '' && $status !== 'all', fn (Builder $q) => $q->where('status', $status))
            ->when($search !== '', function (Builder $q) use ($search) {
                $q->whereHas('disbursement', fn (Builder $d) => $d->where('title', 'like', "%{$search}%"))
                    ->orWhereHas('store', fn (Builder $s) => $s->where('name', 'like', "%{$search}%"));
            });

        $agg = (clone $baseQuery)->selectRaw('
            COUNT(*) as total_count,
            COALESCE(SUM(disbursement_amount), 0) as total_amount
        ')->first();

        $columns = [
            ['key' => 'id', 'label' => 'ID', 'type' => 'number'],
            ['key' => 'batch_title', 'label' => 'Batch', 'type' => 'text'],
            ['key' => 'recipient_type', 'label' => 'Type', 'type' => 'text'],
            ['key' => 'recipient', 'label' => 'Recipient', 'type' => 'text'],
            ['key' => 'disbursement_amount', 'label' => 'Amount', 'type' => 'currency'],
            ['key' => 'status', 'label' => 'Status', 'type' => 'status'],
            ['key' => 'created_at', 'label' => 'Date', 'type' => 'date'],
        ];

        $mapRow = function (DisbursementDetails $d): array {
            $isDm = $d->delivery_man_id !== null;
            $recipient = $isDm
                ? ($d->deliveryMan?->full_name ?: 'DM #'.$d->delivery_man_id)
                : ($d->store?->name ?? trim(($d->vendor?->f_name ?? '').' '.($d->vendor?->l_name ?? '')) ?: 'Vendor #'.$d->vendor_id);

            return [
                'id' => $d->id,
                'batch_title' => $d->disbursement?->title ?? 'Batch #'.$d->disbursement_id,
                'recipient_type' => $isDm ? 'Deliveryman' : 'Store',
                'recipient' => $recipient,
                'disbursement_amount' => round((float) $d->disbursement_amount, 2),
                'status' => (string) $d->status,
                'created_at' => $d->created_at?->toDateTimeString() ?? '',
            ];
        };

        $ordered = (clone $baseQuery)->orderByDesc('id');

        return [
            'reportKey' => 'disbursement-report',
            'title' => 'Disbursement Report',
            'summary' => [
                'total_payouts' => (int) ($agg->total_count ?? 0),
                'total_amount' => round((float) ($agg->total_amount ?? 0), 2),
            ],
            'columns' => $columns,
            'rows' => $forExport ? null : $ordered->paginate(25)->withQueryString()->through($mapRow),
            'exportRows' => $forExport ? $ordered->cursor()->map($mapRow) : collect(),
            'exportBaseUrl' => '/admin/transactions/report/disbursement-report/export',
        ];
    }

    private function renderReport(
        Request $request,
        string $reportKey,
        string $title,
        array $summary,
        array $columns,
        mixed $rows,
        mixed $exportRows,
        string $exportBaseUrl,
    ): Response {
        return Inertia::render('Reports/ReportViewer', [
            'reportKey' => $reportKey,
            'title' => $title,
            'summary' => $summary,
            'columns' => $columns,
            'rows' => $rows,
            'filters' => self::filterPayload($request),
            'exportBaseUrl' => $exportBaseUrl,
        ]);
    }

    public static function filterPayload(Request $request): array
    {
        $zoneId = self::scopedZoneId($request);

        return [
            'search' => trim((string) $request->query('search', '')),
            'filter' => (string) $request->query('filter', 'all_time'),
            'from' => (string) $request->query('from', ''),
            'to' => (string) $request->query('to', ''),
            'zone_id' => $zoneId ?? 'all',
            'module_id' => $request->query('module_id', 'all'),
            'store_id' => $request->query('store_id', 'all'),
            'status' => $request->query('status', 'all'),
            'zones' => Zone::query()->where('status', 1)->orderBy('name')->get(['id', 'name']),
            'modules' => Module::query()->where('status', 1)->orderBy('id')->get(['id', 'module_name', 'module_type']),
            'stores' => Store::query()->when($zoneId, fn (Builder $q, int $z) => $q->where('zone_id', $z))->orderBy('name')->limit(100)->get(['id', 'name']),
        ];
    }

    public static function scopedZoneId(Request $request): ?int
    {
        $admin = Auth::guard('admin')->user();
        if ($admin && $admin->zone_id !== null) {
            return (int) $admin->zone_id;
        }

        $qZone = $request->query('zone_id');

        return ($qZone !== null && $qZone !== '' && $qZone !== 'all') ? (int) $qZone : null;
    }

    public static function requestedModuleId(Request $request): ?int
    {
        $m = $request->query('module_id');

        return ($m !== null && $m !== '' && $m !== 'all' && is_numeric($m)) ? (int) $m : null;
    }

    public static function requestedStoreId(Request $request): ?int
    {
        $s = $request->query('store_id');

        return ($s !== null && $s !== '' && $s !== 'all' && is_numeric($s)) ? (int) $s : null;
    }

    /**
     * @return array{0: ?Carbon, 1: ?Carbon}
     */
    public static function resolveDateRange(Request $request): array
    {
        $filter = (string) $request->query('filter', 'all_time');
        $from = $request->query('from');
        $to = $request->query('to');

        if ($from && $to) {
            try {
                return [Carbon::parse((string) $from)->startOfDay(), Carbon::parse((string) $to)->endOfDay()];
            } catch (\Throwable) {
                return [null, null];
            }
        }

        return match ($filter) {
            'today' => [now()->startOfDay(), now()->endOfDay()],
            'this_week' => [now()->startOfWeek(), now()->endOfWeek()],
            'this_month' => [now()->startOfMonth(), now()->endOfMonth()],
            'this_year' => [now()->startOfYear(), now()->endOfYear()],
            'previous_year' => [now()->subYear()->startOfYear(), now()->subYear()->endOfYear()],
            default => [null, null],
        };
    }

    public static function paginateCollection(Collection $items, Request $request, int $perPage = 25): LengthAwarePaginator
    {
        $page = max(1, (int) $request->query('page', 1));
        $slice = $items->forPage($page, $perPage)->values();

        return new LengthAwarePaginator(
            $slice,
            $items->count(),
            $perPage,
            $page,
            ['path' => $request->url(), 'query' => $request->query()]
        );
    }

    public static function streamReportExport(string $filename, string $title, array $columns, iterable $rows, string $type)
    {
        $normalizedType = strtolower($type);

        if ($normalizedType === 'pdf') {
            $headersHtml = '';
            foreach ($columns as $col) {
                $headersHtml .= '<th>'.e($col['label']).'</th>';
            }

            $bodyHtml = '';
            foreach ($rows as $row) {
                $bodyHtml .= '<tr>';
                foreach ($columns as $col) {
                    $val = $row[$col['key']] ?? '';
                    $bodyHtml .= '<td>'.e((string) $val).'</td>';
                }
                $bodyHtml .= '</tr>';
            }

            $safeTitle = e($title);
            $generated = now()->format('d M Y H:i');
            $html = "<!DOCTYPE html><html><head><meta charset=\"utf-8\"><title>{$safeTitle}</title>"
                .'<style>body{font-family:DejaVu Sans,sans-serif;font-size:10px;color:#1e293b}h2{margin:0 0 4px;color:#0f766e}p{margin:0 0 12px;color:#64748b}table{width:100%;border-collapse:collapse}th{background:#0f766e;color:#fff;padding:6px;text-align:left;font-size:9px}td{border-bottom:1px solid #e2e8f0;padding:5px;font-size:9px}</style>'
                ."</head><body><h2>{$safeTitle}</h2><p>Generated: {$generated}</p>"
                ."<table><thead><tr>{$headersHtml}</tr></thead><tbody>{$bodyHtml}</tbody></table></body></html>";

            return Pdf::loadHTML($html)->setPaper('a4', 'landscape')->download("{$filename}.pdf");
        }

        $ext = $normalizedType === 'csv' ? 'csv' : 'xlsx';

        $generator = (function () use ($columns, $rows) {
            $hasRows = false;
            foreach ($rows as $row) {
                $hasRows = true;
                $formatted = [];
                foreach ($columns as $col) {
                    $formatted[$col['label']] = $row[$col['key']] ?? '';
                }
                yield $formatted;
            }
            if (! $hasRows) {
                $empty = [];
                foreach ($columns as $col) {
                    $empty[$col['label']] = '';
                }
                yield $empty;
            }
        })();

        return (new FastExcel($generator))->download("{$filename}.{$ext}");
    }
}
