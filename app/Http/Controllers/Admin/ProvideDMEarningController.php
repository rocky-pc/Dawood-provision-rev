<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\DeliveryMan;
use App\Models\ProvideDMEarning;
use App\Services\DeliveryMan\ProvideDMEarningService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;
use Rap2hpoutre\FastExcel\FastExcel;

class ProvideDMEarningController extends Controller
{
    public function __construct(private readonly ProvideDMEarningService $earningService)
    {
    }

    public function index(Request $request): Response
    {
        $search = trim((string) $request->query('search', ''));

        return Inertia::render('Finance/PayDmEarnings', [
            'earnings' => $this->earningService->list($search),
            'summary' => $this->earningService->summary(),
            'deliveryMen' => DeliveryMan::query()
                ->with('wallet:id,delivery_man_id,total_earning,total_withdrawn,pending_withdraw,collected_cash')
                ->where('status', 1)
                ->where('earning', 1)
                ->orderBy('f_name')
                ->limit(100)
                ->get(['id', 'f_name', 'l_name', 'phone']),
            'filters' => [
                'search' => $search,
            ],
        ]);
    }

    public function store(Request $request): RedirectResponse|JsonResponse
    {
        $data = $request->validate([
            'deliveryman_id' => ['required_without:delivery_man_id', 'nullable', 'integer', 'exists:delivery_men,id'],
            'delivery_man_id' => ['required_without:deliveryman_id', 'nullable', 'integer', 'exists:delivery_men,id'],
            'amount' => ['required', 'numeric', 'gt:0'],
            'method' => ['nullable', 'string', 'max:191'],
            'ref' => ['nullable', 'string', 'max:191'],
        ]);

        $earning = $this->earningService->pay($data);

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'ok' => true,
                'message' => 'Deliveryman earning paid successfully.',
                'earning' => $earning,
            ], 201);
        }

        return back()->with('success', 'Deliveryman earning paid successfully.');
    }

    public function show(Request $request, int $id): Response|JsonResponse
    {
        $earning = $this->earningService->findWithDeliveryManOrFail($id);

        if ($this->wantsRawJson($request)) {
            return response()->json(['earning' => $earning]);
        }

        return Inertia::render('Finance/PayDmEarningShow', [
            'earning' => $earning,
        ]);
    }

    public function destroy(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $this->earningService->delete($id);

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'ok' => true,
                'message' => 'Deliveryman earning record deleted.',
            ]);
        }

        return back()->with('success', 'Deliveryman earning record deleted.');
    }

    public function export(Request $request, string $type)
    {
        $search = trim((string) $request->query('search', ''));
        $items = $this->earningService->exportRows($search);

        $rows = $items->map(function (ProvideDMEarning $item) {
            return [
                'ID' => $item->id,
                'Deliveryman' => $item->delivery_man?->full_name ?? '',
                'Phone' => $item->delivery_man?->phone ?? '',
                'Amount' => $item->amount,
                'Method' => $item->method ?? '',
                'Reference' => $item->ref ?? '',
                'Date' => $item->created_at?->toDateTimeString() ?? '',
            ];
        });

        $ext = $type === 'csv' ? 'csv' : 'xlsx';

        return (new FastExcel($rows))->download("dm_earnings_paid.{$ext}");
    }

    private function wantsRawJson(Request $request): bool
    {
        return $request->expectsJson() && ! $request->header('X-Inertia');
    }
}
