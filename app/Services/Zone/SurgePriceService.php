<?php

namespace App\Services\Zone;

use App\Models\SurgePrice;
use App\Models\SurgePriceDate;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;

class SurgePriceService
{
    /** @var array<string, array{title:string,customer_note:string,customer_note_status:int,price:float,price_type:string}> */
    private static array $memo = [];

    public function flushMemo(): void
    {
        self::$memo = [];
    }

    /**
     * Resolve the active surge rule for a (zone, module) at a specific moment (e.g. order schedule_at or now).
     *
     * @return array{title:string,customer_note:string,customer_note_status:int,price:float,price_type:string}
     */
    public function resolve(mixed $zoneId, mixed $moduleId, mixed $datetime = null): array
    {
        if (empty($zoneId) || empty($moduleId)) {
            return $this->empty();
        }

        $when = $datetime instanceof Carbon
            ? $datetime->copy()
            : Carbon::parse($datetime ?: 'now');

        $key = (int) $zoneId.':'.(int) $moduleId.':'.$when->format('Y-m-d H:i');

        return self::$memo[$key] ??= $this->lookup((int) $zoneId, (int) $moduleId, $when);
    }

    public function surgeAmount(float $charge, ?array $surge): float
    {
        $price = (float) ($surge['price'] ?? 0);

        if ($price <= 0 || $charge <= 0) {
            return 0.0;
        }

        return ($surge['price_type'] ?? 'amount') === 'percent'
            ? ($charge * $price) / 100.0
            : $price;
    }

    public function applyToFee(float $fee, array $surge): float
    {
        return $fee + $this->surgeAmount($fee, $surge);
    }

    public function customerNote(array $surge, ?float $charge = null): ?string
    {
        if ((int) ($surge['customer_note_status'] ?? 0) !== 1) {
            return null;
        }

        if ((float) ($surge['price'] ?? 0) <= 0 || ($charge !== null && $charge <= 0)) {
            return null;
        }

        $note = trim((string) ($surge['customer_note'] ?? ''));

        return $note === '' ? null : $note;
    }

    /**
     * @return array{title:string,customer_note:string,customer_note_status:int,price:float,price_type:string}
     */
    public function empty(): array
    {
        return [
            'title' => '',
            'customer_note' => '',
            'customer_note_status' => 0,
            'price' => 0.0,
            'price_type' => 'amount',
        ];
    }

    public function create(array $data): SurgePrice
    {
        return DB::transaction(function () use ($data) {
            $surge = SurgePrice::query()->create(
                $this->attributes($data) + [
                    'zone_id' => (int) $data['zone_id'],
                    'status' => array_key_exists('status', $data) ? (bool) $data['status'] : true,
                ]
            );

            $this->writeWindows($surge);
            $this->flushMemo();

            return $surge;
        });
    }

    public function update(int $id, array $data): ?SurgePrice
    {
        return DB::transaction(function () use ($id, $data) {
            $surge = SurgePrice::query()->find($id);
            if (! $surge) {
                return null;
            }

            $attrs = $this->attributes($data);
            if (! empty($data['zone_id'])) {
                $attrs['zone_id'] = (int) $data['zone_id'];
            }
            if (array_key_exists('status', $data)) {
                $attrs['status'] = (bool) $data['status'];
            }

            $surge->update($attrs);

            SurgePriceDate::query()->where('surge_price_id', $surge->id)->delete();
            $this->writeWindows($surge);
            $this->flushMemo();

            return $surge;
        });
    }

    public function delete(int $id): bool
    {
        return DB::transaction(function () use ($id) {
            $surge = SurgePrice::query()->find($id);
            if (! $surge) {
                return false;
            }

            SurgePriceDate::query()->where('surge_price_id', $surge->id)->delete();
            $this->flushMemo();

            return (bool) $surge->delete();
        });
    }

    public function updateStatus(int $id, bool $status): bool
    {
        $surge = SurgePrice::query()->find($id);
        if (! $surge) {
            return false;
        }

        $surge->status = $status;
        $saved = $surge->save();

        SurgePriceDate::query()
            ->where('surge_price_id', $surge->id)
            ->update(['status' => $status ? 1 : 0]);

        $this->flushMemo();

        return $saved;
    }

    /**
     * Detect overlapping windows for the same (zone_id, module_id) against existing surges.
     *
     * @return array<int, string>
     */
    public function conflictingWindows(array $data, ?int $exceptId = null): array
    {
        $clashes = [];
        $zoneId = (int) ($data['zone_id'] ?? 0);
        if ($zoneId <= 0) {
            return [];
        }

        foreach ($this->plannedWindows($data) as $window) {
            $clash = $window['date'] !== null
                ? $this->clashOnDate($zoneId, $window, $exceptId)
                : $this->clashOnWeekday($zoneId, $window, $exceptId);

            if (! $clash) {
                continue;
            }

            $clashes[$clash['name']] ??= $clash['message'];
            if (count($clashes) >= 3) {
                break;
            }
        }

        return array_values($clashes);
    }

    private function lookup(int $zoneId, int $moduleId, Carbon $when): array
    {
        $date = $when->format('Y-m-d');
        $time = $when->format('H:i:s');

        $scheduledIds = DB::table('surge_price_dates')
            ->where('zone_id', $zoneId)
            ->where('module_id', $moduleId)
            ->where('status', 1)
            ->whereDate('applicable_date', $date)
            ->where('start_time', '<=', $time)
            ->where('end_time', '>=', $time)
            ->pluck('surge_price_id');

        if ($scheduledIds->isNotEmpty()) {
            $surge = SurgePrice::query()
                ->where('status', 1)
                ->whereIn('id', $scheduledIds)
                ->first();

            if ($surge) {
                return $this->payload($surge);
            }
        }

        $weekday = $when->format('l');

        $permanent = SurgePrice::query()
            ->where('status', 1)
            ->where('zone_id', $zoneId)
            ->where('duration_type', 'weekly')
            ->where('is_permanent', 1)
            ->where('start_time', '<=', $time)
            ->where('end_time', '>=', $time)
            ->get()
            ->first(function (SurgePrice $surge) use ($moduleId, $weekday): bool {
                $days = array_map('strtolower', (array) ($surge->weekly_days ?? []));
                if (! in_array(strtolower($weekday), $days, true)) {
                    return false;
                }

                return $this->coversModule($surge, $moduleId);
            });

        return $permanent ? $this->payload($permanent) : $this->empty();
    }

    private function coversModule(SurgePrice $surge, int $moduleId): bool
    {
        $ids = $surge->module_ids;
        if (! is_array($ids) || $ids === []) {
            return true;
        }

        foreach ($ids as $id) {
            if ((int) $id === $moduleId) {
                return true;
            }
        }

        return false;
    }

    private function payload(SurgePrice $surge): array
    {
        return [
            'title' => (string) $surge->surge_price_name,
            'customer_note' => (string) ($surge->customer_note ?? ''),
            'customer_note_status' => (int) ($surge->customer_note_status ? 1 : 0),
            'price' => (float) $surge->price,
            'price_type' => (string) ($surge->price_type ?? 'amount'),
        ];
    }

    private function attributes(array $data): array
    {
        $type = $data['duration_type'] ?? 'daily';
        $permanent = $type === 'weekly' && ! empty($data['is_permanent']);

        return [
            'surge_price_name' => $data['surge_price_name'] ?? $data['name'] ?? '',
            'customer_note' => $data['customer_note'] ?? null,
            'customer_note_status' => ! empty($data['customer_note_status']),
            'module_ids' => array_values(array_map('intval', (array) ($data['module_ids'] ?? []))),
            'price' => (float) ($data['price'] ?? 0),
            'price_type' => $data['price_type'] ?? 'amount',
            'duration_type' => $type,
            'is_permanent' => $permanent,
            'weekly_days' => $type === 'weekly' ? array_values((array) ($data['weekly_days'] ?? [])) : null,
            'custom_days' => $type === 'custom' ? array_values((array) ($data['custom_days'] ?? [])) : null,
            'custom_times' => $type === 'custom' ? array_values((array) ($data['custom_times'] ?? [])) : null,
            'start_date' => ($type === 'custom' || $permanent) ? null : ($data['start_date'] ?? null),
            'end_date' => ($type === 'custom' || $permanent) ? null : ($data['end_date'] ?? null),
            'start_time' => $type === 'custom' ? null : $this->normalizeTime($data['start_time'] ?? null),
            'end_time' => $type === 'custom' ? null : $this->normalizeTime($data['end_time'] ?? null),
        ];
    }

    private function normalizeTime(?string $time): ?string
    {
        if ($time === null || trim($time) === '') {
            return null;
        }

        $parsed = strtotime($time);

        return $parsed === false ? $time : date('H:i:s', $parsed);
    }

    private function writeWindows(SurgePrice $surge): void
    {
        $rows = [];
        $now = now();

        $data = [
            'zone_id' => $surge->zone_id,
            'module_ids' => $surge->module_ids ?? [],
            'duration_type' => $surge->duration_type,
            'is_permanent' => $surge->is_permanent,
            'start_date' => $surge->start_date?->format('Y-m-d'),
            'end_date' => $surge->end_date?->format('Y-m-d'),
            'start_time' => $surge->start_time,
            'end_time' => $surge->end_time,
            'weekly_days' => $surge->weekly_days ?? [],
            'custom_days' => $surge->custom_days ?? [],
            'custom_times' => $surge->custom_times ?? [],
        ];

        foreach ($this->plannedWindows($data) as $window) {
            if ($window['date'] === null) {
                continue;
            }

            $rows[] = [
                'surge_price_id' => $surge->id,
                'zone_id' => $surge->zone_id,
                'module_id' => $window['module_id'],
                'status' => $surge->status ? 1 : 0,
                'applicable_date' => $window['date'],
                'start_time' => $window['start'],
                'end_time' => $window['end'],
                'created_at' => $now,
                'updated_at' => $now,
            ];
        }

        foreach (array_chunk($rows, 500) as $chunk) {
            DB::table('surge_price_dates')->insert($chunk);
        }
    }

    /**
     * @return array<int, array{module_id:int,date:?string,weekday:?string,start:string,end:string}>
     */
    private function plannedWindows(array $data): array
    {
        $windows = [];
        $modules = array_values(array_unique(array_map('intval', (array) ($data['module_ids'] ?? []))));
        $type = $data['duration_type'] ?? 'daily';
        $start = $this->normalizeTime($data['start_time'] ?? null);
        $end = $this->normalizeTime($data['end_time'] ?? null);

        foreach ($modules as $moduleId) {
            if ($type === 'custom') {
                $customTimes = (array) ($data['custom_times'] ?? []);
                foreach ((array) ($data['custom_days'] ?? []) as $index => $day) {
                    [$from, $to] = $this->splitRange($customTimes[$index] ?? null);
                    if ($from === null || $to === null) {
                        continue;
                    }
                    $parsedDate = strtotime((string) $day);
                    if ($parsedDate === false) {
                        continue;
                    }
                    $windows[] = [
                        'module_id' => $moduleId,
                        'date' => date('Y-m-d', $parsedDate),
                        'weekday' => date('l', $parsedDate),
                        'start' => $from,
                        'end' => $to,
                    ];
                }
                continue;
            }

            $weekdays = $type === 'weekly' ? (array) ($data['weekly_days'] ?? []) : null;

            if ($type === 'weekly' && ! empty($data['is_permanent'])) {
                if ($start === null || $end === null) {
                    continue;
                }
                foreach ($weekdays ?? [] as $weekday) {
                    $windows[] = [
                        'module_id' => $moduleId,
                        'date' => null,
                        'weekday' => (string) $weekday,
                        'start' => $start,
                        'end' => $end,
                    ];
                }
                continue;
            }

            if (empty($data['start_date']) || empty($data['end_date']) || $start === null || $end === null) {
                continue;
            }

            $cursor = Carbon::parse($data['start_date'])->startOfDay();
            $last = Carbon::parse($data['end_date'])->startOfDay();

            while ($cursor->lte($last)) {
                if ($weekdays === null || in_array($cursor->format('l'), $weekdays, true)) {
                    $windows[] = [
                        'module_id' => $moduleId,
                        'date' => $cursor->format('Y-m-d'),
                        'weekday' => $cursor->format('l'),
                        'start' => $start,
                        'end' => $end,
                    ];
                }
                $cursor->addDay();
            }
        }

        return $windows;
    }

    /**
     * @return array{0:?string,1:?string}
     */
    private function splitRange(mixed $range): array
    {
        if (is_array($range)) {
            $from = $this->normalizeTime($range['start'] ?? $range[0] ?? null);
            $to = $this->normalizeTime($range['end'] ?? $range[1] ?? null);

            return ($from !== null && $to !== null) ? [$from, $to] : [null, null];
        }

        $parts = preg_split('/\s*-\s*/', trim((string) $range), 2);
        if (! is_array($parts) || count($parts) !== 2 || $parts[0] === '' || $parts[1] === '') {
            return [null, null];
        }

        $from = $this->normalizeTime($parts[0]);
        $to = $this->normalizeTime($parts[1]);

        return ($from !== null && $to !== null) ? [$from, $to] : [null, null];
    }

    /**
     * @return array{name:string,message:string}|null
     */
    private function clashOnDate(int $zoneId, array $window, ?int $exceptId): ?array
    {
        $existingName = DB::table('surge_price_dates')
            ->join('surge_prices', 'surge_prices.id', '=', 'surge_price_dates.surge_price_id')
            ->where('surge_price_dates.zone_id', $zoneId)
            ->where('surge_price_dates.module_id', $window['module_id'])
            ->whereDate('surge_price_dates.applicable_date', $window['date'])
            ->when($exceptId, fn ($q) => $q->where('surge_price_dates.surge_price_id', '!=', $exceptId))
            ->where('surge_price_dates.start_time', '<=', $window['end'])
            ->where('surge_price_dates.end_time', '>=', $window['start'])
            ->value('surge_prices.surge_price_name');

        if ($existingName) {
            return [
                'name' => $existingName,
                'message' => "Surge price '{$existingName}' already covers {$window['date']} ({$window['start']} - {$window['end']}).",
            ];
        }

        return $this->permanentClash($zoneId, $window['module_id'], $window['weekday'], $window, $exceptId);
    }

    /**
     * @return array{name:string,message:string}|null
     */
    private function clashOnWeekday(int $zoneId, array $window, ?int $exceptId): ?array
    {
        $permanent = $this->permanentClash($zoneId, $window['module_id'], $window['weekday'], $window, $exceptId);
        if ($permanent) {
            return $permanent;
        }

        $rows = DB::table('surge_price_dates')
            ->join('surge_prices', 'surge_prices.id', '=', 'surge_price_dates.surge_price_id')
            ->where('surge_price_dates.zone_id', $zoneId)
            ->where('surge_price_dates.module_id', $window['module_id'])
            ->when($exceptId, fn ($q) => $q->where('surge_price_dates.surge_price_id', '!=', $exceptId))
            ->where('surge_price_dates.start_time', '<=', $window['end'])
            ->where('surge_price_dates.end_time', '>=', $window['start'])
            ->get(['surge_price_dates.applicable_date', 'surge_prices.surge_price_name']);

        foreach ($rows as $row) {
            if (Carbon::parse($row->applicable_date)->format('l') === $window['weekday']) {
                return [
                    'name' => $row->surge_price_name,
                    'message' => "Surge price '{$row->surge_price_name}' already covers {$row->applicable_date} ({$window['start']} - {$window['end']}).",
                ];
            }
        }

        return null;
    }

    /**
     * @return array{name:string,message:string}|null
     */
    private function permanentClash(int $zoneId, int $moduleId, ?string $weekday, array $window, ?int $exceptId): ?array
    {
        if (! $weekday) {
            return null;
        }

        $surge = SurgePrice::query()
            ->where('zone_id', $zoneId)
            ->where('duration_type', 'weekly')
            ->where('is_permanent', 1)
            ->when($exceptId, fn ($q) => $q->whereKeyNot($exceptId))
            ->where('start_time', '<=', $window['end'])
            ->where('end_time', '>=', $window['start'])
            ->get()
            ->first(function (SurgePrice $row) use ($moduleId, $weekday): bool {
                $days = array_map('strtolower', (array) ($row->weekly_days ?? []));

                return in_array(strtolower($weekday), $days, true) && $this->coversModule($row, $moduleId);
            });

        if (! $surge) {
            return null;
        }

        return [
            'name' => $surge->surge_price_name,
            'message' => "Permanent surge '{$surge->surge_price_name}' already covers {$weekday} ({$window['start']} - {$window['end']}).",
        ];
    }
}
