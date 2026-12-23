<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\Order;
use App\Models\Store;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;
use Modules\TaxModule\Models\OrderTax;

class TaxReportController extends Controller
{
    public function adminTaxReport(Request $request): Response
    {
        $payload = $this->buildAdminTaxData($request);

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

    public function adminTaxExport(Request $request, string $type)
    {
        $payload = $this->buildAdminTaxData($request, forExport: true);

        return ReportController::streamReportExport('admin-tax-report', $payload['title'], $payload['columns'], $payload['exportRows'], $type);
    }

    public function vendorWiseTaxes(Request $request): Response
    {
        $payload = $this->buildVendorTaxData($request);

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

    public function vendorWiseTaxesExport(Request $request, string $type)
    {
        $payload = $this->buildVendorTaxData($request, forExport: true);

        return ReportController::streamReportExport('vendor-wise-tax-report', $payload['title'], $payload['columns'], $payload['exportRows'], $type);
    }

    private function buildAdminTaxData(Request $request, bool $forExport = false): array
    {
        [$from, $to] = ReportController::resolveDateRange($request);
        $zoneId = ReportController::scopedZoneId($request);
        $search = trim((string) $request->query('search', ''));
        $taxPayer = (string) $request->query('tax_payer', 'all');

        $baseQuery = OrderTax::query()
            ->when($from && $to, fn (Builder $q) => $q->whereBetween('created_at', [$from, $to]))
            ->when($taxPayer !== '' && $taxPayer !== 'all', fn (Builder $q) => $q->where('tax_payer', $taxPayer))
            ->when($zoneId, function (Builder $q, int $z) {
                $orderIds = Order::query()->where('zone_id', $z)->pluck('id');
                $q->whereIn('order_id', $orderIds);
            })
            ->when($search !== '', function (Builder $q) use ($search) {
                $q->where(function (Builder $sub) use ($search) {
                    $sub->where('tax_name', 'like', "%{$search}%")
                        ->orWhere('order_id', 'like', "%{$search}%")
                        ->orWhere('tax_on', 'like', "%{$search}%");
                });
            });

        $agg = (clone $baseQuery)->selectRaw('
            COUNT(*) as total_lines,
            COALESCE(SUM(before_tax_amount), 0) as total_before_tax,
            COALESCE(SUM(tax_amount), 0) as total_tax,
            COALESCE(SUM(after_tax_amount), 0) as total_after_tax
        ')->first();

        $columns = [
            ['key' => 'id', 'label' => 'ID', 'type' => 'number'],
            ['key' => 'order_id', 'label' => 'Order ID', 'type' => 'number'],
            ['key' => 'tax_name', 'label' => 'Tax Name', 'type' => 'text'],
            ['key' => 'tax_on', 'label' => 'Tax Source', 'type' => 'text'],
            ['key' => 'tax_payer', 'label' => 'Tax Payer', 'type' => 'text'],
            ['key' => 'tax_rate', 'label' => 'Rate (%)', 'type' => 'number'],
            ['key' => 'before_tax_amount', 'label' => 'Taxable Base', 'type' => 'currency'],
            ['key' => 'tax_amount', 'label' => 'Tax Amount', 'type' => 'currency'],
            ['key' => 'after_tax_amount', 'label' => 'Gross Amount', 'type' => 'currency'],
            ['key' => 'created_at', 'label' => 'Date', 'type' => 'date'],
        ];

        $mapRow = fn (OrderTax $row): array => [
            'id' => $row->id,
            'order_id' => $row->order_id,
            'tax_name' => (string) $row->tax_name,
            'tax_on' => (string) $row->tax_on,
            'tax_payer' => (string) ($row->tax_payer ?? 'vendor'),
            'tax_rate' => round((float) $row->tax_rate, 2),
            'before_tax_amount' => round((float) $row->before_tax_amount, 2),
            'tax_amount' => round((float) $row->tax_amount, 2),
            'after_tax_amount' => round((float) $row->after_tax_amount, 2),
            'created_at' => $row->created_at?->toDateTimeString() ?? '',
        ];

        $ordered = (clone $baseQuery)->orderByDesc('id');

        return [
            'reportKey' => 'get-tax-report',
            'title' => 'Admin Tax & GST Report',
            'summary' => [
                'total_tax_lines' => (int) ($agg->total_lines ?? 0),
                'total_taxable_amount' => round((float) ($agg->total_before_tax ?? 0), 2),
                'total_tax_collected' => round((float) ($agg->total_tax ?? 0), 2),
                'total_after_tax' => round((float) ($agg->total_after_tax ?? 0), 2),
            ],
            'columns' => $columns,
            'rows' => $forExport ? null : $ordered->paginate(25)->withQueryString()->through($mapRow),
            'exportRows' => $forExport ? $ordered->cursor()->map($mapRow) : collect(),
            'exportBaseUrl' => '/admin/transactions/report/get-tax-report/export',
        ];
    }

    private function buildVendorTaxData(Request $request, bool $forExport = false): array
    {
        [$from, $to] = ReportController::resolveDateRange($request);
        $zoneId = ReportController::scopedZoneId($request);
        $storeId = ReportController::requestedStoreId($request);
        $search = trim((string) $request->query('search', ''));

        $stores = Store::query()
            ->with('zone:id,name')
            ->when($zoneId, fn (Builder $q, int $z) => $q->where('zone_id', $z))
            ->when($storeId, fn (Builder $q, int $s) => $q->where('id', $s))
            ->when($search !== '', fn (Builder $q) => $q->where('name', 'like', "%{$search}%"))
            ->orderBy('name')
            ->get();

        $storeIds = $stores->pluck('id')->all();

        $taxByStore = OrderTax::query()
            ->whereIn('store_id', $storeIds ?: [0])
            ->when($from && $to, fn (Builder $q) => $q->whereBetween('created_at', [$from, $to]))
            ->selectRaw('
                store_id,
                COUNT(DISTINCT order_id) as order_count,
                COALESCE(SUM(before_tax_amount), 0) as total_before_tax,
                COALESCE(SUM(tax_amount), 0) as total_tax,
                COALESCE(SUM(after_tax_amount), 0) as total_after_tax
            ')
            ->groupBy('store_id')
            ->get()
            ->keyBy('store_id');

        $orderTaxFallback = Order::query()
            ->whereIn('store_id', $storeIds ?: [0])
            ->withoutRepeatContainer()
            ->when($from && $to, fn (Builder $q) => $q->whereBetween('created_at', [$from, $to]))
            ->selectRaw('
                store_id,
                COUNT(*) as order_count,
                COALESCE(SUM(order_amount), 0) as order_amount,
                COALESCE(SUM(total_tax_amount), 0) as order_tax
            ')
            ->groupBy('store_id')
            ->get()
            ->keyBy('store_id');

        $rowsCollection = $stores->map(function (Store $store) use ($taxByStore, $orderTaxFallback): array {
            $ot = $taxByStore->get($store->id);
            $ord = $orderTaxFallback->get($store->id);

            $orderCount = (int) ($ot?->order_count ?: ($ord?->order_count ?? 0));
            $taxAmount = round((float) ($ot ? $ot->total_tax : ($ord?->order_tax ?? 0)), 2);
            $taxableBase = round((float) ($ot ? $ot->total_before_tax : max(0, ((float) ($ord?->order_amount ?? 0)) - $taxAmount)), 2);
            $grossAmount = round((float) ($ot ? $ot->total_after_tax : ($ord?->order_amount ?? 0)), 2);

            return [
                'store_id' => $store->id,
                'store_name' => $store->name,
                'zone_name' => $store->zone?->name ?? 'N/A',
                'total_orders' => $orderCount,
                'taxable_amount' => $taxableBase,
                'total_tax' => $taxAmount,
                'gross_amount' => $grossAmount,
            ];
        });

        $columns = [
            ['key' => 'store_id', 'label' => 'Store ID', 'type' => 'number'],
            ['key' => 'store_name', 'label' => 'Store Name', 'type' => 'text'],
            ['key' => 'zone_name', 'label' => 'Zone', 'type' => 'text'],
            ['key' => 'total_orders', 'label' => 'Orders', 'type' => 'number'],
            ['key' => 'taxable_amount', 'label' => 'Taxable Sales', 'type' => 'currency'],
            ['key' => 'total_tax', 'label' => 'VAT / GST Amount', 'type' => 'currency'],
            ['key' => 'gross_amount', 'label' => 'Total Incl. Tax', 'type' => 'currency'],
        ];

        return [
            'reportKey' => 'vendor-wise-taxes',
            'title' => 'Vendor VAT / GST Report',
            'summary' => [
                'total_stores' => $rowsCollection->count(),
                'total_orders' => (int) $rowsCollection->sum('total_orders'),
                'total_taxable_amount' => round((float) $rowsCollection->sum('taxable_amount'), 2),
                'total_tax_amount' => round((float) $rowsCollection->sum('total_tax'), 2),
                'total_gross_amount' => round((float) $rowsCollection->sum('gross_amount'), 2),
            ],
            'columns' => $columns,
            'rows' => $forExport ? null : ReportController::paginateCollection($rowsCollection, $request),
            'exportRows' => $forExport ? $rowsCollection : collect(),
            'exportBaseUrl' => '/admin/transactions/report/vendor-wise-taxes/export',
        ];
    }
}
