<?php

namespace App\Services\Payment;

use App\Models\DisbursementWithdrawalMethod;
use App\Models\WithdrawalMethod;
use App\Models\WithdrawRequest;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;

class WithdrawalMethodService
{
    public function list(string $search = '', int $perPage = 20): LengthAwarePaginator
    {
        $paginator = WithdrawalMethod::query()
            ->when(trim($search) !== '', function ($q) use ($search) {
                $term = trim($search);
                $q->where('method_name', 'like', "%{$term}%");
            })
            ->orderByDesc('is_default')
            ->orderByDesc('id')
            ->paginate($perPage)
            ->withQueryString();

        $ids = $paginator->getCollection()->pluck('id')->all();
        $requestCounts = $ids === []
            ? collect()
            : WithdrawRequest::query()
                ->whereIn('withdrawal_method_id', $ids)
                ->where('type', '!=', 'disbursement')
                ->selectRaw('withdrawal_method_id, COUNT(*) as total')
                ->groupBy('withdrawal_method_id')
                ->pluck('total', 'withdrawal_method_id');

        $payeeCounts = $ids === []
            ? collect()
            : DisbursementWithdrawalMethod::query()
                ->whereIn('withdrawal_method_id', $ids)
                ->selectRaw('withdrawal_method_id, COUNT(*) as total')
                ->groupBy('withdrawal_method_id')
                ->pluck('total', 'withdrawal_method_id');

        $paginator->through(function (WithdrawalMethod $method) use ($requestCounts, $payeeCounts) {
            $decoded = json_decode((string) $method->method_fields, true);
            $method->setAttribute('fields', is_array($decoded) ? $decoded : []);
            $method->setAttribute('requests_count', (int) ($requestCounts[$method->id] ?? 0));
            $method->setAttribute('payees_count', (int) ($payeeCounts[$method->id] ?? 0));

            return $method;
        });

        return $paginator;
    }

    /**
     * @return array{total: int, active: int, inactive: int, default: ?string}
     */
    public function summary(): array
    {
        $byStatus = WithdrawalMethod::query()
            ->selectRaw('is_active, COUNT(*) as methods')
            ->groupBy('is_active')
            ->pluck('methods', 'is_active');

        return [
            'total' => (int) $byStatus->sum(),
            'active' => (int) ($byStatus[1] ?? 0),
            'inactive' => (int) ($byStatus[0] ?? 0),
            'default' => WithdrawalMethod::query()->where('is_default', 1)->value('method_name'),
        ];
    }

    /**
     * @return array<int, array{input_type: string, input_name: string, placeholder: string, is_required: int}>
     */
    public function normalizeFields(array $data): array
    {
        if (isset($data['fields']) && is_array($data['fields'])) {
            $fields = [];
            foreach ($data['fields'] as $row) {
                if (! is_array($row)) {
                    continue;
                }
                $name = trim((string) ($row['input_name'] ?? $row['field_name'] ?? ''));
                if ($name === '') {
                    continue;
                }
                $fields[] = [
                    'input_type' => (string) ($row['input_type'] ?? $row['field_type'] ?? 'string'),
                    'input_name' => strtolower(str_replace(' ', '_', $name)),
                    'placeholder' => (string) ($row['placeholder'] ?? $row['placeholder_text'] ?? ''),
                    'is_required' => ! empty($row['is_required']) ? 1 : 0,
                ];
            }

            return $fields;
        }

        if (isset($data['method_fields']) && is_array($data['method_fields'])) {
            return $this->normalizeFields(['fields' => $data['method_fields']]);
        }

        $fields = [];
        foreach ((array) ($data['field_name'] ?? []) as $key => $name) {
            $cleanName = trim((string) $name);
            if ($cleanName === '') {
                continue;
            }
            $fields[] = [
                'input_type' => (string) (($data['field_type'] ?? [])[$key] ?? 'string'),
                'input_name' => strtolower(str_replace(' ', '_', $cleanName)),
                'placeholder' => (string) (($data['placeholder_text'] ?? [])[$key] ?? ''),
                'is_required' => isset($data['is_required'][$key]) && $data['is_required'][$key] ? 1 : 0,
            ];
        }

        return $fields;
    }

    public function create(array $data): WithdrawalMethod
    {
        return DB::transaction(function () use ($data): WithdrawalMethod {
            $isFirst = WithdrawalMethod::query()->count() === 0;
            $wantsDefault = ! empty($data['is_default']) || $isFirst;

            $fields = $this->normalizeFields($data);
            if ($fields === [] && isset($data['method_fields']) && is_string($data['method_fields'])) {
                $decoded = json_decode($data['method_fields'], true);
                if (is_array($decoded)) {
                    $fields = $decoded;
                }
            }

            $method = WithdrawalMethod::query()->updateOrCreate(
                ['method_name' => trim((string) $data['method_name'])],
                [
                    'method_fields' => json_encode($fields),
                    'is_default' => $wantsDefault ? 1 : 0,
                    'is_active' => array_key_exists('is_active', $data) ? (int) (bool) $data['is_active'] : 1,
                ]
            );

            if ($wantsDefault) {
                WithdrawalMethod::query()->where('id', '!=', $method->id)->update(['is_default' => 0]);
            }

            return $method->fresh();
        });
    }

    public function update(WithdrawalMethod $method, array $data): WithdrawalMethod
    {
        return DB::transaction(function () use ($method, $data): WithdrawalMethod {
            $wantsDefault = array_key_exists('is_default', $data)
                ? (bool) $data['is_default']
                : (bool) $method->is_default;

            $fields = $this->normalizeFields($data);
            if ($fields === [] && isset($data['method_fields']) && is_string($data['method_fields'])) {
                $decoded = json_decode($data['method_fields'], true);
                if (is_array($decoded)) {
                    $fields = $decoded;
                }
            }

            $method->method_name = trim((string) $data['method_name']);
            if ($fields !== [] || array_key_exists('fields', $data) || array_key_exists('field_name', $data)) {
                $method->method_fields = json_encode($fields);
            }
            $method->is_default = $wantsDefault ? 1 : 0;
            if (array_key_exists('is_active', $data)) {
                $method->is_active = (int) (bool) $data['is_active'];
            }
            $method->save();

            if ($wantsDefault) {
                WithdrawalMethod::query()->where('id', '!=', $method->id)->update(['is_default' => 0]);
            }

            return $method->fresh();
        });
    }

    public function toggleStatus(WithdrawalMethod $method): WithdrawalMethod
    {
        $method->is_active = (int) $method->is_active === 1 ? 0 : 1;
        $method->save();

        return $method->fresh();
    }

    public function makeDefault(WithdrawalMethod $method): WithdrawalMethod
    {
        return DB::transaction(function () use ($method): WithdrawalMethod {
            WithdrawalMethod::query()->where('id', '!=', $method->id)->update(['is_default' => 0]);
            $method->is_default = 1;
            $method->save();

            return $method->fresh();
        });
    }

    public function delete(WithdrawalMethod $method): void
    {
        $method->delete();
    }
}
