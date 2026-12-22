<?php

namespace App\Http\Controllers\Admin\Finance;

use App\Http\Controllers\Controller;
use App\Models\BusinessSetting;
use App\Models\DeliveryManWallet;
use App\Models\StoreWallet;
use App\Models\WithdrawRequest;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;
use Rap2hpoutre\FastExcel\FastExcel;

class WithdrawController extends Controller
{
    public function storeList(Request $request): Response
    {
        $status = (string) $request->query('status', 'all');
        $search = trim((string) $request->query('search', ''));

        $requests = $this->storeQuery($status, $search)
            ->orderByDesc('id')
            ->paginate(20)
            ->withQueryString();

        $requests->through(fn (WithdrawRequest $wr) => $this->transformRequest($wr));

        return Inertia::render('Finance/StoreWithdraws', [
            'withdrawRequests' => $requests,
            'summary' => $this->summaryFor('vendor_id'),
            'filters' => [
                'status' => $status,
                'search' => $search,
            ],
        ]);
    }

    public function storeDetails(int $id): JsonResponse
    {
        $withdraw = WithdrawRequest::query()
            ->whereNotNull('vendor_id')
            ->with(['vendor.stores:id,vendor_id,name,phone', 'vendor.wallet', 'method', 'disbursementMethod'])
            ->findOrFail($id);

        return response()->json([
            'withdraw_request' => $this->transformRequest($withdraw),
        ]);
    }

    public function storeStatus(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $data = $request->validate([
            'approved' => ['required', 'integer', 'in:1,2'],
            'note' => ['nullable', 'string', 'max:200'],
        ]);

        $withdraw = $this->processWithdrawStatus(
            id: $id,
            actorType: 'store',
            approvedValue: (int) $data['approved'],
            note: $data['note'] ?? null,
        );

        $message = (int) $data['approved'] === 1
            ? 'Store withdraw request approved.'
            : 'Store withdraw request denied.';

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'ok' => true,
                'message' => $message,
                'withdraw_request' => $this->transformRequest($withdraw),
            ]);
        }

        return back()->with('success', $message);
    }

    public function storeExport(Request $request, string $type)
    {
        $status = (string) $request->query('status', 'all');
        $search = trim((string) $request->query('search', ''));

        $items = $this->storeQuery($status, $search)->orderByDesc('id')->get();

        $rows = $items->map(function (WithdrawRequest $wr) {
            $rawApproved = (int) ($wr->getAttributes()['approved'] ?? 0);

            return [
                'ID' => $wr->id,
                'Store' => $wr->vendor?->stores?->first()?->name ?? '',
                'Vendor' => $wr->vendor?->full_name ?? '',
                'Amount' => $wr->amount,
                'Method' => $wr->method?->method_name ?? $wr->disbursementMethod?->method_name ?? '',
                'Status' => $this->statusLabel($rawApproved),
                'Type' => $wr->type ?? 'manual',
                'Note' => $wr->transaction_note ?? '',
                'Date' => $wr->created_at?->toDateTimeString() ?? '',
            ];
        });

        $ext = $type === 'csv' ? 'csv' : 'xlsx';

        return (new FastExcel($rows))->download("store_withdraw_requests.{$ext}");
    }

    public function dmList(Request $request): Response
    {
        $status = (string) $request->query('status', 'all');
        $search = trim((string) $request->query('search', ''));

        $requests = $this->dmQuery($status, $search)
            ->orderByDesc('id')
            ->paginate(20)
            ->withQueryString();

        $requests->through(fn (WithdrawRequest $wr) => $this->transformRequest($wr));

        return Inertia::render('Finance/DmWithdraws', [
            'withdrawRequests' => $requests,
            'summary' => $this->summaryFor('delivery_man_id'),
            'filters' => [
                'status' => $status,
                'search' => $search,
            ],
        ]);
    }

    public function dmDetails(int $id): JsonResponse
    {
        $withdraw = WithdrawRequest::query()
            ->whereNotNull('delivery_man_id')
            ->with(['deliveryman.zone:id,name', 'deliveryman.wallet', 'method', 'disbursementMethod'])
            ->findOrFail($id);

        return response()->json([
            'withdraw_request' => $this->transformRequest($withdraw),
        ]);
    }

    public function dmStatus(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $data = $request->validate([
            'approved' => ['required', 'integer', 'in:1,2'],
            'note' => ['nullable', 'string', 'max:200'],
        ]);

        $withdraw = $this->processWithdrawStatus(
            id: $id,
            actorType: 'deliveryman',
            approvedValue: (int) $data['approved'],
            note: $data['note'] ?? null,
        );

        $message = (int) $data['approved'] === 1
            ? 'Deliveryman withdraw request approved.'
            : 'Deliveryman withdraw request denied.';

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'ok' => true,
                'message' => $message,
                'withdraw_request' => $this->transformRequest($withdraw),
            ]);
        }

        return back()->with('success', $message);
    }

    public function dmExport(Request $request, string $type)
    {
        $status = (string) $request->query('status', 'all');
        $search = trim((string) $request->query('search', ''));

        $items = $this->dmQuery($status, $search)->orderByDesc('id')->get();

        $rows = $items->map(function (WithdrawRequest $wr) {
            $rawApproved = (int) ($wr->getAttributes()['approved'] ?? 0);

            return [
                'ID' => $wr->id,
                'Deliveryman' => $wr->deliveryman?->full_name ?? '',
                'Phone' => $wr->deliveryman?->phone ?? '',
                'Amount' => $wr->amount,
                'Method' => $wr->method?->method_name ?? $wr->disbursementMethod?->method_name ?? '',
                'Status' => $this->statusLabel($rawApproved),
                'Type' => $wr->type ?? 'manual',
                'Note' => $wr->transaction_note ?? '',
                'Date' => $wr->created_at?->toDateTimeString() ?? '',
            ];
        });

        $ext = $type === 'csv' ? 'csv' : 'xlsx';

        return (new FastExcel($rows))->download("dm_withdraw_requests.{$ext}");
    }

    private function processWithdrawStatus(int $id, string $actorType, int $approvedValue, ?string $note): WithdrawRequest
    {
        $precision = max(0, (int) BusinessSetting::getValue('digit_after_decimal_point', 2));
        $adminId = Auth::guard('admin')->id();

        return DB::transaction(function () use ($id, $actorType, $approvedValue, $note, $precision, $adminId): WithdrawRequest {
            $query = WithdrawRequest::query()->lockForUpdate();
            if ($actorType === 'store') {
                $query->whereNotNull('vendor_id');
            } else {
                $query->whereNotNull('delivery_man_id');
            }

            $withdraw = $query->findOrFail($id);
            $currentStatus = (int) ($withdraw->getAttributes()['approved'] ?? 0);

            if ($currentStatus !== 0) {
                throw ValidationException::withMessages([
                    'approved' => ['Withdraw request has already been processed.'],
                ]);
            }

            $wallet = $actorType === 'store'
                ? StoreWallet::query()->where('vendor_id', $withdraw->vendor_id)->lockForUpdate()->first()
                : DeliveryManWallet::query()->where('delivery_man_id', $withdraw->delivery_man_id)->lockForUpdate()->first();

            if (! $wallet) {
                throw ValidationException::withMessages([
                    'wallet' => ['Wallet not found for withdraw request.'],
                ]);
            }

            $availableCheck = round(
                (float) $wallet->total_earning
                - (
                    (float) $wallet->total_withdrawn
                    + (float) $wallet->pending_withdraw
                    + (float) ($wallet->collected_cash ?? 0)
                ),
                $precision
            );

            if ($availableCheck < 0) {
                throw ValidationException::withMessages([
                    'amount' => ['Balance mismatched: total earning is lower than total withdrawn, pending withdraw, and collected cash.'],
                ]);
            }

            $amount = round((float) $withdraw->amount, $precision);
            $pending = round((float) $wallet->pending_withdraw, $precision);

            if ($pending < $amount) {
                throw ValidationException::withMessages([
                    'amount' => ['Pending withdraw balance is lower than the requested amount.'],
                ]);
            }

            if ($approvedValue === 1) {
                $wallet->total_withdrawn = round((float) $wallet->total_withdrawn + $amount, $precision);
                $wallet->pending_withdraw = max(0.0, round($pending - $amount, $precision));
            } else {
                $wallet->pending_withdraw = max(0.0, round($pending - $amount, $precision));
            }

            $wallet->save();

            $withdraw->approved = $approvedValue;
            $withdraw->transaction_note = $note;
            if ($adminId) {
                $withdraw->admin_id = $adminId;
            }
            $withdraw->save();

            return $withdraw->fresh(['vendor.stores:id,vendor_id,name', 'vendor.wallet', 'deliveryman.wallet', 'method', 'disbursementMethod']);
        });
    }

    private function storeQuery(string $status, string $search): Builder
    {
        return WithdrawRequest::query()
            ->whereNotNull('vendor_id')
            ->with(['vendor.stores:id,vendor_id,name', 'vendor.wallet', 'method', 'disbursementMethod'])
            ->when($this->mapStatusFilter($status) !== null, fn (Builder $q) => $q->where('approved', $this->mapStatusFilter($status)))
            ->when($search !== '', function (Builder $q) use ($search) {
                $q->where(function (Builder $sub) use ($search) {
                    $sub->where('transaction_note', 'like', "%{$search}%")
                        ->orWhere('id', 'like', "%{$search}%")
                        ->orWhereHas('vendor', function (Builder $v) use ($search) {
                            $v->where('f_name', 'like', "%{$search}%")
                                ->orWhere('l_name', 'like', "%{$search}%")
                                ->orWhere('phone', 'like', "%{$search}%")
                                ->orWhereHas('stores', fn (Builder $s) => $s->where('name', 'like', "%{$search}%"));
                        });
                });
            });
    }

    private function dmQuery(string $status, string $search): Builder
    {
        return WithdrawRequest::query()
            ->whereNotNull('delivery_man_id')
            ->with(['deliveryman.zone:id,name', 'deliveryman.wallet', 'method', 'disbursementMethod'])
            ->when($this->mapStatusFilter($status) !== null, fn (Builder $q) => $q->where('approved', $this->mapStatusFilter($status)))
            ->when($search !== '', function (Builder $q) use ($search) {
                $q->where(function (Builder $sub) use ($search) {
                    $sub->where('transaction_note', 'like', "%{$search}%")
                        ->orWhere('id', 'like', "%{$search}%")
                        ->orWhereHas('deliveryman', function (Builder $dm) use ($search) {
                            $dm->where('f_name', 'like', "%{$search}%")
                                ->orWhere('l_name', 'like', "%{$search}%")
                                ->orWhere('phone', 'like', "%{$search}%");
                        });
                });
            });
    }

    private function mapStatusFilter(string $status): ?int
    {
        return match ($status) {
            'pending', '0' => 0,
            'approved', '1' => 1,
            'denied', '2' => 2,
            default => null,
        };
    }

    /**
     * @return array<string, array{count: int, amount: float}>
     */
    private function summaryFor(string $actorColumn): array
    {
        $rows = WithdrawRequest::query()
            ->whereNotNull($actorColumn)
            ->selectRaw('approved, COUNT(*) as total_count, COALESCE(SUM(amount), 0) as total_amount')
            ->groupBy('approved')
            ->get()
            ->keyBy(fn ($row) => (int) ($row->getAttributes()['approved'] ?? $row->approved));

        $pending = $rows->get(0);
        $approved = $rows->get(1);
        $denied = $rows->get(2);

        $allCount = (int) (($pending?->total_count ?? 0) + ($approved?->total_count ?? 0) + ($denied?->total_count ?? 0));
        $allAmount = round((float) (($pending?->total_amount ?? 0) + ($approved?->total_amount ?? 0) + ($denied?->total_amount ?? 0)), 2);

        return [
            'all' => ['count' => $allCount, 'amount' => $allAmount],
            'pending' => ['count' => (int) ($pending?->total_count ?? 0), 'amount' => round((float) ($pending?->total_amount ?? 0), 2)],
            'approved' => ['count' => (int) ($approved?->total_count ?? 0), 'amount' => round((float) ($approved?->total_amount ?? 0), 2)],
            'denied' => ['count' => (int) ($denied?->total_count ?? 0), 'amount' => round((float) ($denied?->total_amount ?? 0), 2)],
        ];
    }

    private function transformRequest(WithdrawRequest $wr): WithdrawRequest
    {
        $rawApproved = (int) ($wr->getAttributes()['approved'] ?? 0);
        $wr->setAttribute('approved_status', $rawApproved);
        $wr->setAttribute('status_label', $this->statusLabel($rawApproved));
        $decodedFields = json_decode((string) $wr->withdrawal_method_fields, true);
        $wr->setAttribute('method_fields_decoded', is_array($decodedFields) ? $decodedFields : []);

        return $wr;
    }

    private function statusLabel(int $approved): string
    {
        return match ($approved) {
            1 => 'approved',
            2 => 'denied',
            default => 'pending',
        };
    }

    private function wantsRawJson(Request $request): bool
    {
        return $request->expectsJson() && ! $request->header('X-Inertia');
    }
}
