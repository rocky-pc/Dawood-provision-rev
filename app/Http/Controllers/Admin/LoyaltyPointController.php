<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\LoyaltyPointTransaction;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;
use Rap2hpoutre\FastExcel\FastExcel;

class LoyaltyPointController extends Controller
{
    public function report(Request $request): Response
    {
        $query = $this->filteredQuery($request);

        $summaryRow = (clone $query)->selectRaw('
            COALESCE(SUM(credit), 0) as total_credit,
            COALESCE(SUM(debit), 0) as total_debit
        ')->first();

        $transactions = (clone $query)
            ->orderByDesc('id')
            ->paginate(20)
            ->withQueryString();

        $ids = $transactions->getCollection()->pluck('user_id')->unique()->filter()->all();
        if ($ids !== []) {
            $users = User::query()->whereIn('id', $ids)->get(['id', 'f_name', 'l_name', 'phone', 'email'])->keyBy('id');
            $transactions->through(function (LoyaltyPointTransaction $txn) use ($users) {
                $txn->setAttribute('user', $users->get($txn->user_id));

                return $txn;
            });
        }

        $totalCredit = (float) ($summaryRow->total_credit ?? 0);
        $totalDebit = (float) ($summaryRow->total_debit ?? 0);

        return Inertia::render('Customers/LoyaltyReport', [
            'transactions' => $transactions,
            'summary' => [
                'total_credit' => $totalCredit,
                'total_debit' => $totalDebit,
                'balance' => round($totalCredit - $totalDebit, 3),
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

        $rows = $items->map(function (LoyaltyPointTransaction $t) use ($users) {
            $u = $users->get($t->user_id);

            return [
                'Transaction ID' => $t->transaction_id,
                'Customer' => $u?->full_name ?? '',
                'Phone' => $u?->phone ?? '',
                'Type' => $t->transaction_type ?? '',
                'Credit' => $t->credit,
                'Debit' => $t->debit,
                'Balance' => $t->balance,
                'Reference' => $t->reference ?? '',
                'Date' => $t->created_at?->toDateTimeString() ?? '',
            ];
        });

        $ext = $type === 'csv' ? 'csv' : 'xlsx';

        return (new FastExcel($rows))->download("loyalty_point_transactions.{$ext}");
    }

    private function filteredQuery(Request $request): Builder
    {
        $from = $request->query('from');
        $to = $request->query('to');
        $type = $request->query('transaction_type');
        $customerId = $request->query('customer_id');
        $search = trim((string) $request->query('search', ''));

        return LoyaltyPointTransaction::query()
            ->when($from, fn ($q) => $q->whereDate('created_at', '>=', $from))
            ->when($to, fn ($q) => $q->whereDate('created_at', '<=', $to))
            ->when($type && $type !== 'all', fn ($q) => $q->where('transaction_type', $type))
            ->when($customerId && is_numeric($customerId), fn ($q) => $q->where('user_id', (int) $customerId))
            ->when($search !== '', function ($q) use ($search) {
                $matchingUserIds = User::query()
                    ->where('f_name', 'like', "%{$search}%")
                    ->orWhere('l_name', 'like', "%{$search}%")
                    ->orWhere('phone', 'like', "%{$search}%")
                    ->pluck('id');

                $q->where(function ($sub) use ($search, $matchingUserIds) {
                    $sub->where('transaction_id', 'like', "%{$search}%")
                        ->orWhere('reference', 'like', "%{$search}%")
                        ->orWhereIn('user_id', $matchingUserIds);
                });
            });
    }
}
