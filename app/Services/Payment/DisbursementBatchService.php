<?php

namespace App\Services\Payment;

use App\Models\BusinessSetting;
use App\Models\DeliveryMan;
use App\Models\DeliveryManWallet;
use App\Models\Disbursement;
use App\Models\DisbursementDetails;
use App\Models\DisbursementWithdrawalMethod;
use App\Models\ProvideDMEarning;
use App\Models\StoreWallet;
use App\Models\Vendor;
use App\Models\WithdrawRequest;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class DisbursementBatchService
{
    public const VALID_STATUSES = ['pending', 'completed', 'canceled'];

    public function batchList(string $createdFor, string $status = 'all', string $search = '', int $perPage = 20): LengthAwarePaginator
    {
        return Disbursement::query()
            ->where('created_for', $createdFor)
            ->when($status !== '' && $status !== 'all', fn ($q) => $q->where('status', $status))
            ->when(trim($search) !== '', function ($q) use ($search) {
                $term = trim($search);
                $q->where(function ($sub) use ($term) {
                    $sub->where('title', 'like', "%{$term}%")
                        ->orWhere('description', 'like', "%{$term}%")
                        ->orWhere('id', 'like', "%{$term}%");
                });
            })
            ->withCount([
                'details',
                'details as pending_details_count' => fn ($q) => $q->where('status', 'pending'),
                'details as completed_details_count' => fn ($q) => $q->where('status', 'completed'),
                'details as canceled_details_count' => fn ($q) => $q->where('status', 'canceled'),
            ])
            ->orderByDesc('id')
            ->paginate($perPage)
            ->withQueryString();
    }

    /**
     * @return array<string, int>
     */
    public function batchSummary(string $createdFor): array
    {
        $counts = Disbursement::query()
            ->where('created_for', $createdFor)
            ->selectRaw('status, COUNT(*) as batches')
            ->groupBy('status')
            ->pluck('batches', 'status');

        return [
            'all' => (int) $counts->sum(),
            'pending' => (int) ($counts['pending'] ?? 0),
            'completed' => (int) ($counts['completed'] ?? 0),
            'partially_completed' => (int) ($counts['partially_completed'] ?? 0),
            'canceled' => (int) ($counts['canceled'] ?? 0),
        ];
    }

    /**
     * @return array<string, array{count: int, amount: float}>
     */
    public function payoutSummary(string $createdFor, ?int $disbursementId = null): array
    {
        $rows = DisbursementDetails::query()
            ->when($disbursementId !== null, function ($q) use ($disbursementId) {
                $q->where('disbursement_id', $disbursementId);
            }, function ($q) use ($createdFor) {
                $q->join('disbursements', 'disbursements.id', '=', 'disbursement_details.disbursement_id')
                    ->where('disbursements.created_for', $createdFor);
            })
            ->selectRaw('disbursement_details.status as status, COUNT(*) as payouts, COALESCE(SUM(disbursement_details.disbursement_amount), 0) as amount')
            ->groupBy('disbursement_details.status')
            ->get()
            ->keyBy('status');

        $result = [];
        foreach (self::VALID_STATUSES as $state) {
            $row = $rows->get($state);
            $result[$state] = [
                'count' => (int) ($row?->payouts ?? 0),
                'amount' => round((float) ($row?->amount ?? 0), 2),
            ];
        }

        return $result;
    }

    public function findBatchOrFail(string $createdFor, int $id): Disbursement
    {
        return Disbursement::query()
            ->where('created_for', $createdFor)
            ->findOrFail($id);
    }

    public function generateStoreBatch(?float $minimumAmount = null, ?string $title = null, ?string $description = null): ?Disbursement
    {
        $precision = $this->precision();
        $minAmount = $minimumAmount ?? (float) BusinessSetting::getValue('store_disbursement_min_amount', 0);

        $vendors = Vendor::query()
            ->where('status', 1)
            ->whereHas('stores', fn ($q) => $q->where('status', 1))
            ->whereHas('disbursementMethod')
            ->with('disbursementMethod')
            ->orderBy('id')
            ->get(['id']);

        return DB::transaction(function () use ($vendors, $minAmount, $title, $description, $precision): ?Disbursement {
            $detailRows = [];
            $totalAmount = 0.0;
            $now = now();

            $nextId = ((int) (Disbursement::query()->lockForUpdate()->max('id') ?? 999)) + 1;

            foreach ($vendors as $vendor) {
                $method = $vendor->disbursementMethod;
                if (! $method) {
                    continue;
                }

                $wallet = StoreWallet::query()->where('vendor_id', $vendor->id)->lockForUpdate()->first();
                if (! $wallet) {
                    continue;
                }

                $owed = (float) $wallet->total_withdrawn
                    + (float) $wallet->pending_withdraw
                    + (float) ($wallet->collected_cash ?? 0);

                $available = round((float) $wallet->total_earning - $owed, $precision);
                if ($available <= 0 || $available < $minAmount) {
                    continue;
                }

                $detailRows[] = [
                    'disbursement_id' => $nextId,
                    'store_id' => $method->store_id,
                    'delivery_man_id' => null,
                    'vendor_id' => $vendor->id,
                    'disbursement_amount' => $available,
                    'payment_method' => $method->id,
                    'status' => 'pending',
                    'created_at' => $now,
                    'updated_at' => $now,
                ];

                $wallet->pending_withdraw = round((float) $wallet->pending_withdraw + $available, $precision);
                $this->assertWalletInvariant($wallet, $precision);
                $wallet->save();

                $totalAmount = round($totalAmount + $available, $precision);
            }

            if ($totalAmount <= 0 || $detailRows === []) {
                return null;
            }

            $disbursement = new Disbursement();
            $disbursement->id = $nextId;
            $disbursement->title = $title ?: ('Disbursement # ' . $nextId);
            $disbursement->description = $description;
            $disbursement->total_amount = $totalAmount;
            $disbursement->status = 'pending';
            $disbursement->created_for = 'store';
            $disbursement->save();

            DisbursementDetails::query()->insert($detailRows);

            return $disbursement->fresh('details');
        });
    }

    public function generateDeliveryManBatch(?float $minimumAmount = null, ?string $title = null, ?string $description = null): ?Disbursement
    {
        $precision = $this->precision();
        $minAmount = $minimumAmount ?? (float) BusinessSetting::getValue('dm_disbursement_min_amount', 0);

        $deliveryMen = DeliveryMan::query()
            ->where('type', 'zone_wise')
            ->where('earning', 1)
            ->orderBy('id')
            ->get(['id']);

        $defaultMethods = DisbursementWithdrawalMethod::query()
            ->whereNotNull('delivery_man_id')
            ->where('is_default', 1)
            ->get()
            ->keyBy('delivery_man_id');

        return DB::transaction(function () use ($deliveryMen, $defaultMethods, $minAmount, $title, $description, $precision): ?Disbursement {
            $detailRows = [];
            $totalAmount = 0.0;
            $now = now();

            $nextId = ((int) (Disbursement::query()->lockForUpdate()->max('id') ?? 999)) + 1;

            foreach ($deliveryMen as $dm) {
                $method = $defaultMethods->get($dm->id);
                if (! $method) {
                    continue;
                }

                $wallet = DeliveryManWallet::query()->where('delivery_man_id', $dm->id)->lockForUpdate()->first();
                if (! $wallet) {
                    continue;
                }

                $owed = (float) $wallet->total_withdrawn
                    + (float) $wallet->pending_withdraw
                    + (float) ($wallet->collected_cash ?? 0);

                $available = round((float) $wallet->total_earning - $owed, $precision);
                if ($available <= 0 || $available < $minAmount) {
                    continue;
                }

                $detailRows[] = [
                    'disbursement_id' => $nextId,
                    'store_id' => null,
                    'delivery_man_id' => $dm->id,
                    'vendor_id' => null,
                    'disbursement_amount' => $available,
                    'payment_method' => $method->id,
                    'status' => 'pending',
                    'created_at' => $now,
                    'updated_at' => $now,
                ];

                $wallet->pending_withdraw = round((float) $wallet->pending_withdraw + $available, $precision);
                $this->assertWalletInvariant($wallet, $precision);
                $wallet->save();

                $totalAmount = round($totalAmount + $available, $precision);
            }

            if ($totalAmount <= 0 || $detailRows === []) {
                return null;
            }

            $disbursement = new Disbursement();
            $disbursement->id = $nextId;
            $disbursement->title = $title ?: ('Disbursement # ' . $nextId);
            $disbursement->description = $description;
            $disbursement->total_amount = $totalAmount;
            $disbursement->status = 'pending';
            $disbursement->created_for = 'delivery_man';
            $disbursement->save();

            DisbursementDetails::query()->insert($detailRows);

            return $disbursement->fresh('details');
        });
    }

    public function updateStoreStatus(int $detailId, string $status): DisbursementDetails
    {
        $this->assertValidStatus($status);

        return DB::transaction(function () use ($detailId, $status): DisbursementDetails {
            $detail = DisbursementDetails::query()
                ->with('disbursement')
                ->lockForUpdate()
                ->findOrFail($detailId);

            if ($detail->disbursement && $detail->disbursement->created_for !== 'store') {
                throw ValidationException::withMessages([
                    'detail_id' => ['Disbursement detail does not belong to a store batch.'],
                ]);
            }

            $updated = $this->applyStoreStatus($detail, $status);
            $this->syncBatchStatus($detail->disbursement_id);

            return $updated;
        });
    }

    public function updateDeliveryManStatus(int $detailId, string $status): DisbursementDetails
    {
        $this->assertValidStatus($status);

        return DB::transaction(function () use ($detailId, $status): DisbursementDetails {
            $detail = DisbursementDetails::query()
                ->with('disbursement')
                ->lockForUpdate()
                ->findOrFail($detailId);

            if ($detail->disbursement && $detail->disbursement->created_for !== 'delivery_man') {
                throw ValidationException::withMessages([
                    'detail_id' => ['Disbursement detail does not belong to a deliveryman batch.'],
                ]);
            }

            $updated = $this->applyDeliveryManStatus($detail, $status);
            $this->syncBatchStatus($detail->disbursement_id);

            return $updated;
        });
    }

    public function applyStoreStatus(DisbursementDetails $detail, string $status): DisbursementDetails
    {
        $this->assertValidStatus($status);
        $precision = $this->precision();

        $vendorId = (int) $detail->vendor_id;
        $wallet = StoreWallet::query()->where('vendor_id', $vendorId)->lockForUpdate()->first();
        if (! $wallet) {
            throw ValidationException::withMessages(['wallet' => ['Store wallet not found.']]);
        }

        $this->assertWalletInvariant($wallet, $precision);

        $currentStatus = (string) $detail->status;
        if ($currentStatus === $status) {
            return $detail;
        }

        $amount = round((float) $detail->disbursement_amount, $precision);
        $pendingWithdraw = round((float) $wallet->pending_withdraw, $precision);
        $totalWithdrawn = round((float) $wallet->total_withdrawn, $precision);

        if ($status === 'completed') {
            if ($currentStatus === 'pending') {
                if ($pendingWithdraw < $amount) {
                    throw ValidationException::withMessages(['status' => ['Pending withdraw is lower than disbursement amount.']]);
                }
                $wallet->pending_withdraw = max(0.0, round($pendingWithdraw - $amount, $precision));
                $wallet->total_withdrawn = round($totalWithdrawn + $amount, $precision);
            } elseif ($currentStatus === 'canceled') {
                $wallet->total_withdrawn = round($totalWithdrawn + $amount, $precision);
            }

            $withdrawMethod = DisbursementWithdrawalMethod::query()->find($detail->payment_method);
            $withdraw = WithdrawRequest::query()->firstOrNew([
                'transaction_note' => (string) $detail->id,
                'vendor_id' => $vendorId,
            ]);
            $withdraw->amount = $amount;
            $withdraw->withdrawal_method_id = $detail->payment_method;
            $withdraw->withdrawal_method_fields = $withdrawMethod?->method_fields;
            $withdraw->approved = 1;
            $withdraw->type = 'disbursement';
            $withdraw->save();
        } elseif ($status === 'canceled') {
            if ($currentStatus === 'completed') {
                throw ValidationException::withMessages([
                    'status' => ['Cannot cancel a completed disbursement directly; revert to pending first.'],
                ]);
            }
            if ($currentStatus === 'pending') {
                if ($pendingWithdraw < $amount) {
                    throw ValidationException::withMessages(['status' => ['Pending withdraw is lower than disbursement amount.']]);
                }
                $wallet->pending_withdraw = max(0.0, round($pendingWithdraw - $amount, $precision));
            }
        } elseif ($status === 'pending') {
            if ($currentStatus === 'completed') {
                if ($totalWithdrawn < $amount) {
                    throw ValidationException::withMessages(['status' => ['Total withdrawn is lower than disbursement amount.']]);
                }
                WithdrawRequest::query()
                    ->where('transaction_note', (string) $detail->id)
                    ->where('vendor_id', $vendorId)
                    ->where('type', 'disbursement')
                    ->delete();

                $wallet->total_withdrawn = max(0.0, round($totalWithdrawn - $amount, $precision));
                $wallet->pending_withdraw = round($pendingWithdraw + $amount, $precision);
            } elseif ($currentStatus === 'canceled') {
                $wallet->pending_withdraw = round($pendingWithdraw + $amount, $precision);
            }
        }

        $this->assertWalletInvariant($wallet, $precision);

        $wallet->save();
        $detail->status = $status;
        $detail->save();

        return $detail;
    }

    public function applyDeliveryManStatus(DisbursementDetails $detail, string $status): DisbursementDetails
    {
        $this->assertValidStatus($status);
        $precision = $this->precision();

        $dmId = (int) $detail->delivery_man_id;
        $wallet = DeliveryManWallet::query()->where('delivery_man_id', $dmId)->lockForUpdate()->first();
        if (! $wallet) {
            throw ValidationException::withMessages(['wallet' => ['Deliveryman wallet not found.']]);
        }

        $this->assertWalletInvariant($wallet, $precision);

        $currentStatus = (string) $detail->status;
        if ($currentStatus === $status) {
            return $detail;
        }

        $amount = round((float) $detail->disbursement_amount, $precision);
        $pendingWithdraw = round((float) $wallet->pending_withdraw, $precision);
        $totalWithdrawn = round((float) $wallet->total_withdrawn, $precision);

        if ($status === 'completed') {
            if ($currentStatus === 'pending') {
                if ($pendingWithdraw < $amount) {
                    throw ValidationException::withMessages(['status' => ['Pending withdraw is lower than disbursement amount.']]);
                }
                $wallet->pending_withdraw = max(0.0, round($pendingWithdraw - $amount, $precision));
                $wallet->total_withdrawn = round($totalWithdrawn + $amount, $precision);
            } elseif ($currentStatus === 'canceled') {
                $wallet->total_withdrawn = round($totalWithdrawn + $amount, $precision);
            }

            $withdrawMethod = DisbursementWithdrawalMethod::query()->find($detail->payment_method);
            $earning = ProvideDMEarning::query()->firstOrNew([
                'ref' => (string) $detail->id,
                'delivery_man_id' => $dmId,
            ]);
            $earning->method = $withdrawMethod?->method_name;
            $earning->amount = $amount;
            $earning->save();
        } elseif ($status === 'canceled') {
            if ($currentStatus === 'completed') {
                throw ValidationException::withMessages([
                    'status' => ['Cannot cancel a completed disbursement directly; revert to pending first.'],
                ]);
            }
            if ($currentStatus === 'pending') {
                if ($pendingWithdraw < $amount) {
                    throw ValidationException::withMessages(['status' => ['Pending withdraw is lower than disbursement amount.']]);
                }
                $wallet->pending_withdraw = max(0.0, round($pendingWithdraw - $amount, $precision));
            }
        } elseif ($status === 'pending') {
            if ($currentStatus === 'completed') {
                if ($totalWithdrawn < $amount) {
                    throw ValidationException::withMessages(['status' => ['Total withdrawn is lower than disbursement amount.']]);
                }
                ProvideDMEarning::query()
                    ->where('ref', (string) $detail->id)
                    ->where('delivery_man_id', $dmId)
                    ->delete();

                $wallet->total_withdrawn = max(0.0, round($totalWithdrawn - $amount, $precision));
                $wallet->pending_withdraw = round($pendingWithdraw + $amount, $precision);
            } elseif ($currentStatus === 'canceled') {
                $wallet->pending_withdraw = round($pendingWithdraw + $amount, $precision);
            }
        }

        $this->assertWalletInvariant($wallet, $precision);

        $wallet->save();
        $detail->status = $status;
        $detail->save();

        return $detail;
    }

    public function syncBatchStatus(int $disbursementId): Disbursement
    {
        $details = DisbursementDetails::query()
            ->where('disbursement_id', $disbursementId)
            ->get(['id', 'status']);

        $disbursement = Disbursement::query()->findOrFail($disbursementId);
        $total = $details->count();

        if ($total === 0) {
            $disbursement->status = 'pending';
            $disbursement->save();

            return $disbursement;
        }

        $counts = $details->countBy('status');

        if (($counts['pending'] ?? 0) === $total) {
            $disbursement->status = 'pending';
        } elseif (($counts['canceled'] ?? 0) === $total) {
            $disbursement->status = 'canceled';
        } elseif (($counts['completed'] ?? 0) === $total) {
            $disbursement->status = 'completed';
        } else {
            $disbursement->status = 'partially_completed';
        }

        $disbursement->save();

        return $disbursement;
    }

    /**
     * Enrich detail rows with their DisbursementWithdrawalMethod snapshot without altering models.
     */
    public function attachPaymentMethods(Collection $details): Collection
    {
        $methodIds = $details->pluck('payment_method')->unique()->filter()->all();
        if ($methodIds === []) {
            return $details;
        }

        $methods = DisbursementWithdrawalMethod::query()
            ->whereIn('id', $methodIds)
            ->get()
            ->keyBy('id');

        return $details->each(function (DisbursementDetails $detail) use ($methods) {
            $method = $methods->get($detail->payment_method);
            $detail->setAttribute('withdraw_method', $method);
        });
    }

    private function assertValidStatus(string $status): void
    {
        if (! in_array($status, self::VALID_STATUSES, true)) {
            throw ValidationException::withMessages([
                'status' => ['Invalid disbursement status. Allowed: pending, completed, canceled.'],
            ]);
        }
    }

    private function assertWalletInvariant(StoreWallet|DeliveryManWallet $wallet, int $precision): void
    {
        $balance = round(
            (float) $wallet->total_earning
            - (
                (float) $wallet->total_withdrawn
                + (float) $wallet->pending_withdraw
                + (float) ($wallet->collected_cash ?? 0)
            ),
            $precision
        );

        if ($balance < 0) {
            throw ValidationException::withMessages([
                'status' => ['Wallet balance invariant violated: available balance cannot become negative.'],
            ]);
        }
    }

    private function precision(): int
    {
        return max(0, (int) BusinessSetting::getValue('digit_after_decimal_point', 2));
    }
}
