<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\BusinessSetting;
use App\Models\DisbursementDetails;
use App\Services\Payment\DisbursementBatchService;
use Barryvdh\DomPDF\Facade\Pdf;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;
use Rap2hpoutre\FastExcel\FastExcel;

class StoreDisbursementController extends Controller
{
    public function __construct(private readonly DisbursementBatchService $batchService)
    {
    }

    public function list(Request $request): Response
    {
        $status = (string) $request->query('status', 'all');
        $search = trim((string) $request->query('search', ''));

        return Inertia::render('Finance/StoreDisbursements', [
            'disbursements' => $this->batchService->batchList('store', $status, $search),
            'batchSummary' => $this->batchService->batchSummary('store'),
            'payoutSummary' => $this->batchService->payoutSummary('store'),
            'minAmount' => (float) BusinessSetting::getValue('store_disbursement_min_amount', 0),
            'filters' => [
                'status' => $status,
                'search' => $search,
            ],
        ]);
    }

    public function generate(Request $request): RedirectResponse|JsonResponse
    {
        $data = $request->validate([
            'minimum_amount' => ['nullable', 'numeric', 'min:0'],
            'title' => ['nullable', 'string', 'max:255'],
            'description' => ['nullable', 'string', 'max:1000'],
        ]);

        $batch = $this->batchService->generateStoreBatch(
            minimumAmount: isset($data['minimum_amount']) ? (float) $data['minimum_amount'] : null,
            title: $data['title'] ?? null,
            description: $data['description'] ?? null,
        );

        if (! $batch) {
            $message = 'No eligible stores met the minimum disbursement balance.';
            if ($this->wantsRawJson($request)) {
                return response()->json(['ok' => false, 'message' => $message], 422);
            }

            return back()->with('error', $message);
        }

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'ok' => true,
                'message' => 'Store disbursement batch generated.',
                'disbursement' => $batch,
            ], 201);
        }

        return back()->with('success', 'Store disbursement batch generated.');
    }

    public function view(Request $request, int $id): Response|JsonResponse
    {
        $disbursement = $this->batchService->findBatchOrFail('store', $id);
        $status = (string) $request->query('status', 'all');
        $search = trim((string) $request->query('search', ''));

        $details = $this->detailQuery($id, $status, $search)
            ->orderByDesc('id')
            ->paginate(20)
            ->withQueryString();

        $this->batchService->attachPaymentMethods($details->getCollection());

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'disbursement' => $disbursement,
                'details' => $details,
                'payout_summary' => $this->batchService->payoutSummary('store', $id),
            ]);
        }

        return Inertia::render('Finance/DisbursementView', [
            'type' => 'store',
            'disbursement' => $disbursement,
            'details' => $details,
            'payoutSummary' => $this->batchService->payoutSummary('store', $id),
            'filters' => [
                'status' => $status,
                'search' => $search,
            ],
        ]);
    }

    public function status(Request $request, int $detailId): RedirectResponse|JsonResponse
    {
        $data = $request->validate([
            'status' => ['required', 'string', 'in:pending,completed,canceled'],
        ]);

        $detail = $this->batchService->updateStoreStatus($detailId, $data['status']);

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'ok' => true,
                'message' => 'Disbursement status updated.',
                'detail' => $detail,
                'batch' => $detail->disbursement?->fresh(),
            ]);
        }

        return back()->with('success', 'Disbursement status updated.');
    }

    public function export(Request $request, int $id, string $type)
    {
        $disbursement = $this->batchService->findBatchOrFail('store', $id);
        $status = (string) $request->query('status', 'all');
        $search = trim((string) $request->query('search', ''));

        $details = $this->detailQuery($id, $status, $search)->orderByDesc('id')->get();
        $this->batchService->attachPaymentMethods($details);

        if ($type === 'pdf') {
            $rowsHtml = '';
            foreach ($details as $row) {
                $vendorName = e($row->vendor?->full_name ?? 'Vendor #' . $row->vendor_id);
                $methodName = e($row->withdraw_method?->method_name ?? '-');
                $amt = number_format((float) $row->disbursement_amount, 2);
                $st = e($row->status);
                $rowsHtml .= "<tr><td>{$row->id}</td><td>{$vendorName}</td><td>{$methodName}</td><td>{$amt}</td><td>{$st}</td></tr>";
            }

            $title = e($disbursement->title);
            $html = "<!DOCTYPE html><html><head><meta charset=\"utf-8\"><title>{$title}</title><style>body{font-family:DejaVu Sans,sans-serif;font-size:12px}table{width:100%;border-collapse:collapse;margin-top:16px}th,td{border:1px solid #cbd5e1;padding:6px;text-align:left}</style></head><body><h2>{$title} (Store Disbursement)</h2><p>Status: {$disbursement->status} | Total: " . number_format((float) $disbursement->total_amount, 2) . "</p><table><thead><tr><th>ID</th><th>Vendor</th><th>Method</th><th>Amount</th><th>Status</th></tr></thead><tbody>{$rowsHtml}</tbody></table></body></html>";

            return Pdf::loadHTML($html)->download("store-disbursement-{$disbursement->id}.pdf");
        }

        $rows = $details->map(function (DisbursementDetails $row) {
            return [
                'Detail ID' => $row->id,
                'Vendor' => $row->vendor?->full_name ?? '',
                'Stores' => $row->vendor?->stores?->pluck('name')->implode(', ') ?? '',
                'Method' => $row->withdraw_method?->method_name ?? '',
                'Amount' => $row->disbursement_amount,
                'Status' => $row->status,
                'Created At' => $row->created_at?->toDateTimeString() ?? '',
            ];
        });

        $ext = $type === 'csv' ? 'csv' : 'xlsx';

        return (new FastExcel($rows))->download("store-disbursement-{$disbursement->id}.{$ext}");
    }

    private function detailQuery(int $disbursementId, string $status, string $search): Builder
    {
        return DisbursementDetails::query()
            ->where('disbursement_id', $disbursementId)
            ->with(['vendor.stores:id,vendor_id,name', 'vendor.wallet'])
            ->when($status !== '' && $status !== 'all', fn (Builder $q) => $q->where('status', $status))
            ->when($search !== '', function (Builder $q) use ($search) {
                $q->whereHas('vendor', function (Builder $v) use ($search) {
                    $v->where('f_name', 'like', "%{$search}%")
                        ->orWhere('l_name', 'like', "%{$search}%")
                        ->orWhere('phone', 'like', "%{$search}%")
                        ->orWhereHas('stores', fn (Builder $s) => $s->where('name', 'like', "%{$search}%"));
                });
            });
    }

    private function wantsRawJson(Request $request): bool
    {
        return $request->expectsJson() && ! $request->header('X-Inertia');
    }
}
