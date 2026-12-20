<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Models\WalletBonus;
use App\Models\WalletTransaction;
use App\Services\Payment\CustomerWalletService;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;
use Rap2hpoutre\FastExcel\FastExcel;

class CustomerWalletController extends Controller
{
    public function __construct(private readonly CustomerWalletService $walletService)
    {
    }

    public function addFundView(): Response
    {
        return Inertia::render('Customers/WalletAddFund', [
            'walletEnabled' => $this->walletService->isWalletEnabled(),
            'customers' => User::query()
                ->where('status', 1)
                ->orderByDesc('id')
                ->limit(100)
                ->get(['id', 'f_name', 'l_name', 'phone', 'email', 'wallet_balance']),
            'activeBonuses' => WalletBonus::query()
                ->where('status', true)
                ->orderByDesc('id')
                ->get(),
        ]);
    }

    public function addFund(Request $request): RedirectResponse|JsonResponse
    {
        $data = $request->validate([
            'customer_id' => ['required', 'integer', 'exists:users,id'],
            'amount' => ['required', 'numeric', 'gt:0'],
            'reference' => ['nullable', 'string', 'max:191'],
        ]);

        if (! $this->walletService->isWalletEnabled()) {
            $message = 'Customer wallet is currently disabled.';
            if ($this->wantsRawJson($request)) {
                return response()->json(['message' => $message], 422);
            }

            return back()->with('error', $message);
        }

        $user = User::query()->findOrFail((int) $data['customer_id']);
        $transaction = $this->walletService->addFund(
            $user,
            (float) $data['amount'],
            (string) ($data['reference'] ?? ''),
        );

        if (! $transaction) {
            $message = 'Failed to add wallet fund.';
            if ($this->wantsRawJson($request)) {
                return response()->json(['message' => $message], 422);
            }

            return back()->with('error', $message);
        }

        $user->refresh();

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'message' => 'Fund added successfully.',
                'transaction' => $transaction,
                'wallet_balance' => (float) $user->wallet_balance,
            ]);
        }

        return back()->with('success', 'Fund added successfully.');
    }

    public function report(Request $request): Response
    {
        $query = $this->filteredQuery($request);

        $summaryRow = (clone $query)->selectRaw("
            COALESCE(SUM(credit + admin_bonus), 0) as total_credit,
            COALESCE(SUM(debit), 0) as total_debit,
            COALESCE(SUM(CASE WHEN transaction_type = 'add_fund_by_admin' THEN credit + admin_bonus ELSE 0 END), 0) as add_fund_by_admin,
            COALESCE(SUM(CASE WHEN transaction_type = 'add_fund' THEN credit + admin_bonus ELSE 0 END), 0) as add_fund_bonus,
            COALESCE(SUM(CASE WHEN transaction_type = 'order_refund' THEN credit ELSE 0 END), 0) as order_refund,
            COALESCE(SUM(CASE WHEN transaction_type = 'loyalty_point' THEN credit ELSE 0 END), 0) as loyalty_point,
            COALESCE(SUM(CASE WHEN transaction_type = 'referrer' THEN credit ELSE 0 END), 0) as referrer
        ")->first();

        $transactions = (clone $query)
            ->orderByDesc('id')
            ->paginate(20)
            ->withQueryString();

        $this->enrichUsers($transactions);

        return Inertia::render('Customers/WalletReport', [
            'transactions' => $transactions,
            'summary' => [
                'total_credit' => (float) ($summaryRow->total_credit ?? 0),
                'total_debit' => (float) ($summaryRow->total_debit ?? 0),
                'add_fund_by_admin' => (float) ($summaryRow->add_fund_by_admin ?? 0),
                'add_fund_bonus' => (float) ($summaryRow->add_fund_bonus ?? 0),
                'order_refund' => (float) ($summaryRow->order_refund ?? 0),
                'loyalty_point' => (float) ($summaryRow->loyalty_point ?? 0),
                'referrer' => (float) ($summaryRow->referrer ?? 0),
            ],
            'customers' => User::query()->orderBy('f_name')->limit(100)->get(['id', 'f_name', 'l_name', 'phone']),
            'filters' => [
                'from' => $request->query('from'),
                'to' => $request->query('to'),
                'transaction_type' => $request->query('transaction_type', 'all'),
                'customer_id' => $request->query('customer_id'),
                'search' => trim((string) $request->query('search', '')),
            ],
        ]);
    }

    public function export(Request $request, string $type)
    {
        $items = $this->filteredQuery($request)->orderByDesc('id')->get();
        $users = User::query()->whereIn('id', $items->pluck('user_id')->unique()->filter()->all())
            ->get(['id', 'f_name', 'l_name', 'phone'])
            ->keyBy('id');

        $rows = $items->map(function (WalletTransaction $t) use ($users) {
            $u = $users->get($t->user_id);

            return [
                'Transaction ID' => $t->transaction_id,
                'Customer' => $u?->full_name ?? '',
                'Phone' => $u?->phone ?? '',
                'Type' => $t->transaction_type ?? '',
                'Credit' => $t->credit,
                'Debit' => $t->debit,
                'Admin Bonus' => $t->admin_bonus,
                'Balance' => $t->balance,
                'Reference' => $t->reference ?? '',
                'Date' => $t->created_at?->toDateTimeString() ?? '',
            ];
        });

        $ext = $type === 'csv' ? 'csv' : 'xlsx';

        return (new FastExcel($rows))->download("wallet_transactions.{$ext}");
    }

    private function filteredQuery(Request $request): Builder
    {
        $from = $request->query('from');
        $to = $request->query('to');
        $type = $request->query('transaction_type');
        $customerId = $request->query('customer_id');
        $search = trim((string) $request->query('search', ''));

        return WalletTransaction::query()
            ->when($from, fn ($q) => $q->whereDate('created_at', '>=', $from))
            ->when($to, fn ($q) => $q->whereDate('created_at', '<=', $to))
            ->when($type && $type !== 'all', fn ($q) => $q->where('transaction_type', $type))
            ->when($customerId && is_numeric($customerId), fn ($q) => $q->where('user_id', (int) $customerId))
            ->when($search !== '', function ($q) use ($search) {
                $matchingUserIds = User::query()
                    ->where('f_name', 'like', "%{$search}%")
                    ->orWhere('l_name', 'like', "%{$search}%")
                    ->orWhere('phone', 'like', "%{$search}%")
                    ->orWhere('email', 'like', "%{$search}%")
                    ->pluck('id');

                $q->where(function ($sub) use ($search, $matchingUserIds) {
                    $sub->where('transaction_id', 'like', "%{$search}%")
                        ->orWhere('reference', 'like', "%{$search}%")
                        ->orWhereIn('user_id', $matchingUserIds);
                });
            });
    }

    private function enrichUsers($paginator): void
    {
        $ids = $paginator->getCollection()->pluck('user_id')->unique()->filter()->all();
        if ($ids === []) {
            return;
        }

        $users = User::query()->whereIn('id', $ids)->get(['id', 'f_name', 'l_name', 'phone', 'email'])->keyBy('id');

        $paginator->through(function (WalletTransaction $txn) use ($users) {
            $txn->setAttribute('user', $users->get($txn->user_id));

            return $txn;
        });
    }

    private function wantsRawJson(Request $request): bool
    {
        return $request->expectsJson() && ! $request->header('X-Inertia');
    }
}
