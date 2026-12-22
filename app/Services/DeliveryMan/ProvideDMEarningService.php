<?php

namespace App\Services\DeliveryMan;

use App\Models\BusinessSetting;
use App\Models\DeliveryMan;
use App\Models\DeliveryManWallet;
use App\Models\ProvideDMEarning;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class ProvideDMEarningService
{
    public function list(string $search = '', int $perPage = 20): LengthAwarePaginator
    {
        $paginator = $this->filteredQuery($search)
            ->orderByDesc('id')
            ->paginate($perPage)
            ->withQueryString();

        $this->enrichDeliveryMen($paginator->getCollection());

        return $paginator;
    }

    public function exportRows(string $search = ''): Collection
    {
        $rows = $this->filteredQuery($search)->orderByDesc('id')->get();
        $this->enrichDeliveryMen($rows);

        return $rows;
    }

    /**
     * @return array{total_payments: int, total_amount: float, recipients: int, month_payments: int, month_amount: float}
     */
    public function summary(): array
    {
        $all = ProvideDMEarning::query()
            ->selectRaw('COUNT(*) as payments, COALESCE(SUM(amount), 0) as amount, COUNT(DISTINCT delivery_man_id) as recipients')
            ->first();

        $month = ProvideDMEarning::query()
            ->whereYear('created_at', now()->year)
            ->whereMonth('created_at', now()->month)
            ->selectRaw('COUNT(*) as payments, COALESCE(SUM(amount), 0) as amount')
            ->first();

        return [
            'total_payments' => (int) ($all?->payments ?? 0),
            'total_amount' => round((float) ($all?->amount ?? 0), 2),
            'recipients' => (int) ($all?->recipients ?? 0),
            'month_payments' => (int) ($month?->payments ?? 0),
            'month_amount' => round((float) ($month?->amount ?? 0), 2),
        ];
    }

    public function pay(array $data): ProvideDMEarning
    {
        $dmId = (int) ($data['deliveryman_id'] ?? $data['delivery_man_id'] ?? 0);
        $dm = DeliveryMan::query()->findOrFail($dmId);
        $amount = (float) ($data['amount'] ?? 0);
        $precision = max(0, (int) BusinessSetting::getValue('digit_after_decimal_point', 2));

        if ($amount <= 0) {
            throw ValidationException::withMessages([
                'amount' => ['Payment amount must be greater than zero.'],
            ]);
        }

        return DB::transaction(function () use ($dm, $data, $amount, $precision): ProvideDMEarning {
            $wallet = DeliveryManWallet::query()
                ->where('delivery_man_id', $dm->id)
                ->lockForUpdate()
                ->first();

            $available = $wallet
                ? round((float) $wallet->total_earning - (float) $wallet->total_withdrawn - (float) $wallet->pending_withdraw, $precision)
                : 0.0;

            if (! $wallet || round($amount, $precision) > $available) {
                throw ValidationException::withMessages([
                    'amount' => ['Insufficient deliveryman earning balance.'],
                ]);
            }

            $earning = ProvideDMEarning::query()->create([
                'delivery_man_id' => $dm->id,
                'amount' => round($amount, $precision),
                'method' => $data['method'] ?? null,
                'ref' => $data['ref'] ?? null,
            ]);

            $wallet->total_withdrawn = round((float) $wallet->total_withdrawn + $amount, $precision);
            $wallet->save();

            return $earning;
        });
    }

    public function findWithDeliveryManOrFail(int $id): ProvideDMEarning
    {
        $earning = ProvideDMEarning::query()->findOrFail($id);
        $dm = DeliveryMan::with(['zone:id,name', 'wallet'])->find($earning->delivery_man_id);
        $earning->setAttribute('delivery_man', $dm);

        return $earning;
    }

    public function delete(int $id): void
    {
        $earning = ProvideDMEarning::query()->findOrFail($id);
        $earning->delete();
    }

    private function filteredQuery(string $search): Builder
    {
        $term = trim($search);

        return ProvideDMEarning::query()
            ->when($term !== '', function (Builder $q) use ($term) {
                $dmIds = DeliveryMan::query()
                    ->where('f_name', 'like', "%{$term}%")
                    ->orWhere('l_name', 'like', "%{$term}%")
                    ->orWhere('phone', 'like', "%{$term}%")
                    ->pluck('id');

                $q->where(function (Builder $sub) use ($term, $dmIds) {
                    $sub->where('ref', 'like', "%{$term}%")
                        ->orWhere('method', 'like', "%{$term}%")
                        ->orWhereIn('delivery_man_id', $dmIds);
                });
            });
    }

    private function enrichDeliveryMen(Collection $rows): void
    {
        $dmIds = $rows->pluck('delivery_man_id')->unique()->filter()->all();
        if ($dmIds === []) {
            return;
        }

        $dms = DeliveryMan::with(['zone:id,name', 'wallet'])
            ->whereIn('id', $dmIds)
            ->get(['id', 'f_name', 'l_name', 'phone', 'email', 'zone_id'])
            ->keyBy('id');

        $rows->each(function (ProvideDMEarning $row) use ($dms) {
            $row->setAttribute('delivery_man', $dms->get($row->delivery_man_id));
        });
    }
}
