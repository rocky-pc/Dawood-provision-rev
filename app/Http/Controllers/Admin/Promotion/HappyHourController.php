<?php

namespace App\Http\Controllers\Admin\Promotion;

use App\Http\Controllers\Controller;
use App\Models\HappyHour;
use App\Models\HappyHourDate;
use App\Models\HappyHourStore;
use App\Models\Module;
use App\Models\Store;
use App\Support\FileStorage;
use Carbon\Carbon;
use Carbon\CarbonPeriod;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Inertia\Response;

class HappyHourController extends Controller
{
    public function index(Request $request): Response
    {
        $search = trim((string) $request->query('search', ''));
        $moduleId = $request->query('module_id') ? (int) $request->query('module_id') : (int) (config('module.current_module_id') ?: 0);

        $happyHours = HappyHour::query()
            ->when($moduleId > 0, fn ($q) => $q->where('module_id', $moduleId))
            ->when($search !== '', fn ($q) => $q->where('title', 'like', "%{$search}%"))
            ->orderByDesc('id')
            ->paginate(20)
            ->withQueryString();

        $hhIds = $happyHours->pluck('id')->all();
        $enrollments = empty($hhIds)
            ? collect()
            : HappyHourStore::query()->whereIn('happy_hour_id', $hhIds)->get()->groupBy('happy_hour_id');

        $happyHours->through(function (HappyHour $hh) use ($enrollments) {
            $hh->setAttribute('enrollments', $enrollments->get($hh->id, collect())->values());

            return $hh;
        });

        return Inertia::render('Marketing/HappyHour', [
            'happyHours' => $happyHours,
            'modules' => Module::query()->where('status', true)->orderBy('id')->get(['id', 'module_name', 'module_type']),
            'stores' => Store::query()->where('status', true)->orderBy('name')->get(['id', 'name', 'module_id']),
            'filters' => [
                'search' => $search,
                'module_id' => $moduleId ?: null,
            ],
        ]);
    }

    public function store(Request $request): RedirectResponse|JsonResponse
    {
        $data = $request->validate([
            'title' => ['required', 'string', 'max:255'],
            'short_description' => ['nullable', 'string', 'max:255'],
            'module_id' => ['nullable', 'integer', 'exists:modules,id'],
            'discount' => ['required', 'numeric', 'gt:0', 'lte:100'],
            'min_order_amount' => ['nullable', 'numeric', 'min:0'],
            'is_permanent' => ['nullable', 'boolean'],
            'duration_type' => ['nullable', 'in:daily,weekly,custom'],
            'weekly_days' => ['nullable', 'array'],
            'custom_days' => ['nullable', 'array'],
            'custom_times' => ['nullable', 'array'],
            'start_date' => ['nullable', 'date'],
            'end_date' => ['nullable', 'date', 'after_or_equal:start_date'],
            'start_time' => ['nullable', 'string'],
            'end_time' => ['nullable', 'string'],
            'status' => ['nullable', 'boolean'],
            'cover_image' => ['nullable', 'image', 'max:2048'],
            'icon' => ['nullable', 'image', 'max:2048'],
        ]);

        $moduleId = (int) ($data['module_id'] ?? config('module.current_module_id') ?: 1);
        $isPermanent = (bool) ($data['is_permanent'] ?? false);
        $durationType = $data['duration_type'] ?? 'daily';
        $coverImage = $request->hasFile('cover_image') ? FileStorage::uploadImage('happy_hour', $request->file('cover_image')) : null;
        $icon = $request->hasFile('icon') ? FileStorage::uploadImage('happy_hour', $request->file('icon')) : null;

        $expanded = $this->expandDates($data, $isPermanent, $durationType);
        if ($conflict = $this->findOverlapConflict($moduleId, $expanded)) {
            return $this->errorResponse($request, $conflict, 409);
        }

        $happyHour = DB::transaction(function () use ($data, $moduleId, $isPermanent, $durationType, $coverImage, $icon, $expanded) {
            $hh = HappyHour::query()->create([
                'module_id' => $moduleId,
                'title' => $data['title'],
                'short_description' => $data['short_description'] ?? null,
                'discount' => (float) $data['discount'],
                'min_order_amount' => $data['min_order_amount'] ?? 0,
                'is_permanent' => $isPermanent,
                'duration_type' => $durationType,
                'weekly_days' => $data['weekly_days'] ?? null,
                'custom_days' => $data['custom_days'] ?? null,
                'custom_times' => $data['custom_times'] ?? null,
                'start_date' => $data['start_date'] ?? null,
                'end_date' => $data['end_date'] ?? null,
                'start_time' => $data['start_time'] ?? null,
                'end_time' => $data['end_time'] ?? null,
                'cover_image' => $coverImage,
                'icon' => $icon,
                'slug' => Str::slug($data['title']).'-'.Str::lower(Str::random(4)),
                'status' => array_key_exists('status', $data) ? (bool) $data['status'] : true,
                'admin_id' => auth('admin')->id() ?: 1,
            ]);

            $this->syncExpandedDates($hh, $expanded);

            return $hh;
        });

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'message' => 'Happy hour created successfully.',
                'happy_hour' => $happyHour,
            ], 201);
        }

        return back()->with('success', 'Happy hour created successfully.');
    }

    public function update(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $happyHour = HappyHour::query()->findOrFail($id);

        $data = $request->validate([
            'title' => ['required', 'string', 'max:255'],
            'short_description' => ['nullable', 'string', 'max:255'],
            'module_id' => ['nullable', 'integer', 'exists:modules,id'],
            'discount' => ['required', 'numeric', 'gt:0', 'lte:100'],
            'min_order_amount' => ['nullable', 'numeric', 'min:0'],
            'is_permanent' => ['nullable', 'boolean'],
            'duration_type' => ['nullable', 'in:daily,weekly,custom'],
            'weekly_days' => ['nullable', 'array'],
            'custom_days' => ['nullable', 'array'],
            'custom_times' => ['nullable', 'array'],
            'start_date' => ['nullable', 'date'],
            'end_date' => ['nullable', 'date', 'after_or_equal:start_date'],
            'start_time' => ['nullable', 'string'],
            'end_time' => ['nullable', 'string'],
            'status' => ['nullable', 'boolean'],
            'cover_image' => ['nullable', 'image', 'max:2048'],
            'icon' => ['nullable', 'image', 'max:2048'],
        ]);

        $moduleId = (int) ($data['module_id'] ?? $happyHour->module_id);
        $isPermanent = array_key_exists('is_permanent', $data) ? (bool) $data['is_permanent'] : $happyHour->is_permanent;
        $durationType = $data['duration_type'] ?? $happyHour->duration_type;

        $expanded = $this->expandDates($data, $isPermanent, $durationType);
        if ($conflict = $this->findOverlapConflict($moduleId, $expanded, $happyHour->id)) {
            return $this->errorResponse($request, $conflict, 409);
        }

        $coverImage = $request->hasFile('cover_image')
            ? FileStorage::uploadImage('happy_hour', $request->file('cover_image'), $happyHour->cover_image)
            : $happyHour->cover_image;
        $icon = $request->hasFile('icon')
            ? FileStorage::uploadImage('happy_hour', $request->file('icon'), $happyHour->icon)
            : $happyHour->icon;

        DB::transaction(function () use ($happyHour, $data, $moduleId, $isPermanent, $durationType, $coverImage, $icon, $expanded): void {
            $happyHour->update([
                'module_id' => $moduleId,
                'title' => $data['title'],
                'short_description' => $data['short_description'] ?? $happyHour->short_description,
                'discount' => (float) $data['discount'],
                'min_order_amount' => array_key_exists('min_order_amount', $data) ? $data['min_order_amount'] : $happyHour->min_order_amount,
                'is_permanent' => $isPermanent,
                'duration_type' => $durationType,
                'weekly_days' => array_key_exists('weekly_days', $data) ? $data['weekly_days'] : $happyHour->weekly_days,
                'custom_days' => array_key_exists('custom_days', $data) ? $data['custom_days'] : $happyHour->custom_days,
                'custom_times' => array_key_exists('custom_times', $data) ? $data['custom_times'] : $happyHour->custom_times,
                'start_date' => $data['start_date'] ?? $happyHour->start_date,
                'end_date' => $data['end_date'] ?? $happyHour->end_date,
                'start_time' => $data['start_time'] ?? $happyHour->start_time,
                'end_time' => $data['end_time'] ?? $happyHour->end_time,
                'cover_image' => $coverImage,
                'icon' => $icon,
                'status' => array_key_exists('status', $data) ? (bool) $data['status'] : $happyHour->status,
            ]);

            $this->syncExpandedDates($happyHour, $expanded);
        });

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'message' => 'Happy hour updated successfully.',
                'happy_hour' => $happyHour->fresh(),
            ]);
        }

        return back()->with('success', 'Happy hour updated successfully.');
    }

    public function status(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $happyHour = HappyHour::query()->findOrFail($id);
        $data = $request->validate(['status' => ['nullable', 'boolean']]);

        $happyHour->status = array_key_exists('status', $data) ? (bool) $data['status'] : ! $happyHour->status;
        $happyHour->save();

        HappyHourDate::query()->where('happy_hour_id', $happyHour->id)->update(['status' => $happyHour->status]);

        if ($this->wantsRawJson($request)) {
            return response()->json(['ok' => true, 'status' => (bool) $happyHour->status]);
        }

        return back()->with('success', 'Happy hour status updated.');
    }

    public function destroy(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $happyHour = HappyHour::query()->findOrFail($id);

        DB::transaction(function () use ($happyHour): void {
            HappyHourDate::query()->where('happy_hour_id', $happyHour->id)->delete();
            HappyHourStore::query()->where('happy_hour_id', $happyHour->id)->delete();
            $happyHour->delete();
        });

        if ($this->wantsRawJson($request)) {
            return response()->json(['ok' => true, 'message' => 'Happy hour deleted.']);
        }

        return back()->with('success', 'Happy hour deleted.');
    }

    public function enrollStore(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $happyHour = HappyHour::query()->findOrFail($id);

        $data = $request->validate([
            'store_id' => ['required', 'integer', 'exists:stores,id'],
            'status' => ['nullable', 'in:pending,approved,rejected'],
            'rejection_reason' => ['nullable', 'string', 'max:255'],
        ]);

        $status = $data['status'] ?? 'approved';

        $enrollment = HappyHourStore::query()->updateOrCreate(
            [
                'happy_hour_id' => $happyHour->id,
                'store_id' => (int) $data['store_id'],
            ],
            [
                'status' => $status,
                'rejection_reason' => $data['rejection_reason'] ?? null,
                'requested_by' => 'admin',
                'rejected_by' => $status === 'rejected' ? 'admin' : null,
                'checked' => true,
                'joined_at' => $status === 'approved' ? now() : null,
            ]
        );

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'ok' => true,
                'message' => 'Store enrollment saved.',
                'enrollment' => $enrollment,
            ], 201);
        }

        return back()->with('success', 'Store enrolled in happy hour.');
    }

    /**
     * @return array<int, array{date: string, start_time: string, end_time: string}>
     */
    private function expandDates(array $data, bool $isPermanent, string $durationType): array
    {
        if ($isPermanent) {
            return [];
        }

        $defaultStart = ! empty($data['start_time']) ? Carbon::parse($data['start_time'])->format('H:i:s') : '00:00:00';
        $defaultEnd = ! empty($data['end_time']) ? Carbon::parse($data['end_time'])->format('H:i:s') : '23:59:59';

        $rows = [];

        if ($durationType === 'custom' && ! empty($data['custom_days'])) {
            $customTimes = $data['custom_times'] ?? [];
            foreach ($data['custom_days'] as $idx => $day) {
                $timeEntry = $customTimes[$idx] ?? [];
                $rows[] = [
                    'date' => Carbon::parse($day)->toDateString(),
                    'start_time' => ! empty($timeEntry['start_time']) ? Carbon::parse($timeEntry['start_time'])->format('H:i:s') : $defaultStart,
                    'end_time' => ! empty($timeEntry['end_time']) ? Carbon::parse($timeEntry['end_time'])->format('H:i:s') : $defaultEnd,
                ];
            }

            return $rows;
        }

        if (! empty($data['start_date']) && ! empty($data['end_date'])) {
            $weeklyDays = array_map('strtolower', $data['weekly_days'] ?? []);
            $period = CarbonPeriod::create(Carbon::parse($data['start_date']), Carbon::parse($data['end_date']));

            foreach ($period as $date) {
                if ($durationType === 'weekly' && $weeklyDays !== []) {
                    if (! in_array(strtolower($date->format('l')), $weeklyDays, true)) {
                        continue;
                    }
                }

                $rows[] = [
                    'date' => $date->toDateString(),
                    'start_time' => $defaultStart,
                    'end_time' => $defaultEnd,
                ];
            }
        }

        return $rows;
    }

    private function findOverlapConflict(int $moduleId, array $expandedDates, ?int $ignoreId = null): ?string
    {
        if ($expandedDates === []) {
            return null;
        }

        $dates = array_values(array_unique(array_column($expandedDates, 'date')));

        $existing = HappyHourDate::query()
            ->where('module_id', $moduleId)
            ->where('status', true)
            ->when($ignoreId !== null, fn ($q) => $q->where('happy_hour_id', '!=', $ignoreId))
            ->whereIn(DB::raw('DATE(applicable_date)'), $dates)
            ->get()
            ->groupBy(fn (HappyHourDate $d) => $d->applicable_date?->toDateString());

        foreach ($expandedDates as $row) {
            foreach ($existing->get($row['date'], collect()) as $other) {
                $oStart = Carbon::parse($other->start_time)->format('H:i:s');
                $oEnd = Carbon::parse($other->end_time)->format('H:i:s');

                if ($row['start_time'] < $oEnd && $row['end_time'] > $oStart) {
                    return "Happy hour window overlaps with an existing happy hour on {$row['date']}.";
                }
            }
        }

        return null;
    }

    private function syncExpandedDates(HappyHour $happyHour, array $expandedDates): void
    {
        HappyHourDate::query()->where('happy_hour_id', $happyHour->id)->delete();

        foreach ($expandedDates as $row) {
            HappyHourDate::query()->create([
                'happy_hour_id' => $happyHour->id,
                'module_id' => $happyHour->module_id,
                'applicable_date' => $row['date'],
                'start_time' => $row['start_time'],
                'end_time' => $row['end_time'],
                'status' => (bool) $happyHour->status,
            ]);
        }
    }

    private function errorResponse(Request $request, string $message, int $status): RedirectResponse|JsonResponse
    {
        if ($this->wantsRawJson($request)) {
            return response()->json(['message' => $message], $status);
        }

        return back()->withErrors(['error' => $message]);
    }

    private function wantsRawJson(Request $request): bool
    {
        return $request->expectsJson() && ! $request->header('X-Inertia');
    }
}
