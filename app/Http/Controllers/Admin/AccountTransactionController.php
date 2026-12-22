<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\DeliveryMan;
use App\Models\Store;
use App\Models\Vendor;
use App\Services\System\AccountTransactionService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

class AccountTransactionController extends Controller
{
    public function __construct(private readonly AccountTransactionService $accountTransactionService)
    {
    }

    public function index(Request $request): Response
    {
        $search = trim((string) $request->query('search', ''));
        $fromType = $request->query('from_type');

        return Inertia::render('Finance/CollectCash', [
            'transactions' => $this->accountTransactionService->list($search, $fromType),
            'summary' => $this->accountTransactionService->summary(),
            'vendors' => Vendor::query()
                ->with(['stores:id,vendor_id,name', 'wallet:id,vendor_id,collected_cash,total_earning'])
                ->where('status', 1)
                ->orderBy('f_name')
                ->limit(100)
                ->get(['id', 'f_name', 'l_name', 'phone']),
            'stores' => Store::withoutGlobalScopes()
                ->where('status', 1)
                ->orderBy('name')
                ->limit(100)
                ->get(['id', 'vendor_id', 'name']),
            'deliveryMen' => DeliveryMan::query()
                ->with('wallet:id,delivery_man_id,collected_cash,total_earning')
                ->where('status', 1)
                ->orderBy('f_name')
                ->limit(100)
                ->get(['id', 'f_name', 'l_name', 'phone']),
            'filters' => [
                'search' => $search,
                'from_type' => $fromType,
            ],
        ]);
    }

    public function accountData(string $type, int $id): JsonResponse
    {
        return response()->json($this->accountTransactionService->accountData($type, $id));
    }

    public function store(Request $request): RedirectResponse|JsonResponse
    {
        $data = $request->validate([
            'type' => ['required', 'string', 'in:store,vendor,deliveryman'],
            'vendor_id' => ['nullable', 'integer', 'exists:vendors,id'],
            'store_id' => ['nullable', 'integer', 'exists:stores,id'],
            'deliveryman_id' => ['nullable', 'integer', 'exists:delivery_men,id'],
            'delivery_man_id' => ['nullable', 'integer', 'exists:delivery_men,id'],
            'amount' => ['required', 'numeric', 'gt:0'],
            'method' => ['required', 'string', 'max:191'],
            'ref' => ['nullable', 'string', 'max:255'],
        ]);

        if (($data['vendor_id'] ?? $data['store_id'] ?? null) && ($data['deliveryman_id'] ?? $data['delivery_man_id'] ?? null)) {
            throw ValidationException::withMessages([
                'type' => ['Cannot select both store/vendor and deliveryman in a single collection.'],
            ]);
        }

        $transaction = $this->accountTransactionService->collectCash($data);

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'ok' => true,
                'message' => 'Cash collected successfully.',
                'transaction' => $transaction,
            ], 201);
        }

        return back()->with('success', 'Cash collected successfully.');
    }

    public function show(Request $request, int $id): Response|JsonResponse
    {
        $transaction = $this->accountTransactionService->findWithPayeeOrFail($id);

        if ($this->wantsRawJson($request)) {
            return response()->json(['transaction' => $transaction]);
        }

        return Inertia::render('Finance/CollectCashShow', [
            'transaction' => $transaction,
        ]);
    }

    public function destroy(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $this->accountTransactionService->delete($id);

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'ok' => true,
                'message' => 'Account transaction deleted.',
            ]);
        }

        return back()->with('success', 'Account transaction deleted.');
    }

    private function wantsRawJson(Request $request): bool
    {
        return $request->expectsJson() && ! $request->header('X-Inertia');
    }
}
