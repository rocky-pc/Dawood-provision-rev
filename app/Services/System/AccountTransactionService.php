<?php

namespace App\Services\System;

use App\Models\AccountTransaction;
use App\Models\Admin;
use App\Models\AdminWallet;
use App\Models\BusinessSetting;
use App\Models\DeliveryMan;
use App\Models\DeliveryManWallet;
use App\Models\Store;
use App\Models\StoreWallet;
use App\Models\Vendor;
use App\Services\Vendor\VendorCashLimitService;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class AccountTransactionService
{
    public function __construct(private readonly VendorCashLimitService $cashLimitService)
    {
    }

    public function list(string $search = '', ?string $fromType = null, int $perPage = 20): LengthAwarePaginator
    {
        $paginator = AccountTransaction::query()
            ->where('type', 'collected')
            ->when($fromType && in_array($fromType, ['store', 'deliveryman'], true), fn ($q) => $q->where('from_type', $fromType))
            ->when(trim($search) !== '', function ($q) use ($search) {
                $term = trim($search);
                $q->where(function ($sub) use ($term) {
                    $sub->where('ref', 'like', "%{$term}%")
                        ->orWhere('method', 'like', "%{$term}%")
                        ->orWhere('id', 'like', "%{$term}%");
                });
            })
            ->orderByDesc('id')
            ->paginate($perPage)
            ->withQueryString();

        $this->enrichPayees($paginator);

        return $paginator;
    }

    /**
     * @return array<string, array{entries: int, amount: float}>
     */
    public function summary(): array
    {
        $rows = AccountTransaction::query()
            ->where('type', 'collected')
            ->selectRaw('from_type, COUNT(*) as entries, COALESCE(SUM(amount), 0) as amount')
            ->groupBy('from_type')
            ->get()
            ->keyBy('from_type');

        return [
            'store' => [
                'entries' => (int) ($rows->get('store')?->entries ?? 0),
                'amount' => round((float) ($rows->get('store')?->amount ?? 0), 2),
            ],
            'deliveryman' => [
                'entries' => (int) ($rows->get('deliveryman')?->entries ?? 0),
                'amount' => round((float) ($rows->get('deliveryman')?->amount ?? 0), 2),
            ],
        ];
    }

    /**
     * @return array{cash_in_hand: float, total_earning: float, pending_withdraw: float, total_withdrawn: float, name: string}
     */
    public function accountData(string $type, int $id): array
    {
        if (in_array($type, ['vendor', 'store'], true)) {
            $vendor = $type === 'store'
                ? (Store::withoutGlobalScopes()->with('vendor.wallet')->find($id)?->vendor ?? Vendor::with('wallet')->find($id))
                : Vendor::with('wallet')->find($id);

            abort_unless($vendor, 404, 'Vendor not found.');
            $wallet = $vendor->wallet;

            return [
                'id' => $vendor->id,
                'type' => 'store',
                'name' => $vendor->full_name,
                'cash_in_hand' => round((float) ($wallet?->collected_cash ?? 0), 2),
                'total_earning' => round((float) ($wallet?->total_earning ?? 0), 2),
                'pending_withdraw' => round((float) ($wallet?->pending_withdraw ?? 0), 2),
                'total_withdrawn' => round((float) ($wallet?->total_withdrawn ?? 0), 2),
            ];
        }

        if ($type === 'deliveryman') {
            $dm = DeliveryMan::with('wallet')->find($id);
            abort_unless($dm, 404, 'Deliveryman not found.');
            $wallet = $dm->wallet;

            return [
                'id' => $dm->id,
                'type' => 'deliveryman',
                'name' => $dm->full_name,
                'cash_in_hand' => round((float) ($wallet?->collected_cash ?? 0), 2),
                'total_earning' => round((float) ($wallet?->total_earning ?? 0), 2),
                'pending_withdraw' => round((float) ($wallet?->pending_withdraw ?? 0), 2),
                'total_withdrawn' => round((float) ($wallet?->total_withdrawn ?? 0), 2),
            ];
        }

        abort(404, 'Unsupported account type.');
    }

    public function collectCash(array $data): AccountTransaction
    {
        $rawType = (string) ($data['type'] ?? '');
        $type = $rawType === 'vendor' ? 'store' : $rawType;
        $amount = (float) ($data['amount'] ?? 0);
        $precision = max(0, (int) BusinessSetting::getValue('digit_after_decimal_point', 2));

        if ($amount <= 0) {
            throw ValidationException::withMessages([
                'amount' => ['Collection amount must be greater than zero.'],
            ]);
        }

        if (! in_array($type, ['store', 'deliveryman'], true)) {
            throw ValidationException::withMessages([
                'type' => ['Account type must be store or deliveryman.'],
            ]);
        }

        return DB::transaction(function () use ($type, $data, $amount, $precision): AccountTransaction {
            $vendor = null;

            if ($type === 'store') {
                $vendorId = ! empty($data['vendor_id'])
                    ? (int) $data['vendor_id']
                    : (int) (Store::withoutGlobalScopes()->find($data['store_id'] ?? 0)?->vendor_id ?? 0);

                $vendor = Vendor::query()->find($vendorId);
                if (! $vendor) {
                    throw ValidationException::withMessages([
                        'vendor_id' => ['Vendor not found for cash collection.'],
                    ]);
                }

                $wallet = StoreWallet::query()->where('vendor_id', $vendor->id)->lockForUpdate()->first();
                $fromId = $vendor->id;
            } else {
                $dmId = (int) ($data['deliveryman_id'] ?? $data['delivery_man_id'] ?? 0);
                $dm = DeliveryMan::query()->find($dmId);
                if (! $dm) {
                    throw ValidationException::withMessages([
                        'deliveryman_id' => ['Deliveryman not found for cash collection.'],
                    ]);
                }

                $wallet = DeliveryManWallet::query()->where('delivery_man_id', $dm->id)->lockForUpdate()->first();
                $fromId = $dm->id;
            }

            $currentCash = round((float) ($wallet?->collected_cash ?? 0), $precision);
            if (! $wallet || round($amount, $precision) > $currentCash) {
                throw ValidationException::withMessages([
                    'amount' => ['Insufficient collected cash balance.'],
                ]);
            }

            $wallet->collected_cash = max(0.0, round($currentCash - $amount, $precision));
            $wallet->save();

            $transaction = AccountTransaction::query()->create([
                'from_type' => $type,
                'from_id' => $fromId,
                'current_balance' => $currentCash,
                'amount' => round($amount, $precision),
                'method' => (string) ($data['method'] ?? 'cash'),
                'ref' => $data['ref'] ?? null,
                'type' => 'collected',
                'created_by' => 'admin',
            ]);

            $adminId = (int) (Admin::query()->where('role_id', 1)->value('id') ?? 1);
            $adminWallet = AdminWallet::query()->lockForUpdate()->firstOrCreate(
                ['admin_id' => $adminId],
                [
                    'total_commission_earning' => 0,
                    'digital_received' => 0,
                    'manual_received' => 0,
                    'delivery_charge' => 0,
                ]
            );
            $adminWallet->manual_received = round((float) $adminWallet->manual_received + $amount, $precision);
            $adminWallet->save();

            if ($type === 'store' && $vendor) {
                $this->cashLimitService->enforce($vendor);
            }

            return $transaction;
        });
    }

    public function findWithPayeeOrFail(int $id): AccountTransaction
    {
        $tx = AccountTransaction::query()->findOrFail($id);

        if ($tx->from_type === 'store') {
            $vendor = Vendor::with(['stores:id,vendor_id,name', 'wallet'])->find($tx->from_id);
            $tx->setAttribute('vendor', $vendor);
        } elseif ($tx->from_type === 'deliveryman') {
            $dm = DeliveryMan::with(['zone:id,name', 'wallet'])->find($tx->from_id);
            $tx->setAttribute('deliveryman', $dm);
        }

        return $tx;
    }

    public function delete(int $id): void
    {
        $tx = AccountTransaction::query()->findOrFail($id);
        $tx->delete();
    }

    private function enrichPayees(LengthAwarePaginator $paginator): void
    {
        $collection = $paginator->getCollection();
        $vendorIds = $collection->where('from_type', 'store')->pluck('from_id')->unique()->filter()->all();
        $dmIds = $collection->where('from_type', 'deliveryman')->pluck('from_id')->unique()->filter()->all();

        $vendors = $vendorIds === []
            ? collect()
            : Vendor::with('stores:id,vendor_id,name')->whereIn('id', $vendorIds)->get(['id', 'f_name', 'l_name', 'phone'])->keyBy('id');

        $dms = $dmIds === []
            ? collect()
            : DeliveryMan::query()->whereIn('id', $dmIds)->get(['id', 'f_name', 'l_name', 'phone'])->keyBy('id');

        $paginator->through(function (AccountTransaction $tx) use ($vendors, $dms) {
            if ($tx->from_type === 'store') {
                $tx->setAttribute('vendor', $vendors->get($tx->from_id));
            } elseif ($tx->from_type === 'deliveryman') {
                $tx->setAttribute('deliveryman', $dms->get($tx->from_id));
            }

            return $tx;
        });
    }
}
