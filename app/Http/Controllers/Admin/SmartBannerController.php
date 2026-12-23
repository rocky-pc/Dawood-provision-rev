<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\Category;
use App\Models\Module;
use App\Models\SmartBanner;
use App\Models\Store;
use App\Models\Translation;
use App\Models\Zone;
use App\Support\FileStorage;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Inertia\Inertia;
use Inertia\Response;

class SmartBannerController extends Controller
{
    public function index(Request $request): Response
    {
        $search = trim((string) $request->query('search', ''));
        $zoneId = $request->query('zone_id') ? (int) $request->query('zone_id') : null;

        $matchingIds = null;
        if ($search !== '') {
            $matchingIds = Translation::query()
                ->where('translationable_type', SmartBanner::class)
                ->where('key', 'title')
                ->where('value', 'like', "%{$search}%")
                ->pluck('translationable_id')
                ->all();
        }

        $banners = SmartBanner::query()
            ->when($zoneId, fn ($q) => $q->where('zone_id', $zoneId))
            ->when($search !== '', function ($q) use ($search, $matchingIds): void {
                $q->where(function ($sub) use ($search, $matchingIds): void {
                    $sub->where('position', 'like', "%{$search}%")
                        ->orWhere('redirect_type', 'like', "%{$search}%");
                    if (! empty($matchingIds)) {
                        $sub->orWhereIn('id', $matchingIds);
                    }
                });
            })
            ->orderByDesc('id')
            ->paginate(20)
            ->withQueryString();

        $bannerIds = $banners->pluck('id')->all();
        $zoneIds = $banners->pluck('zone_id')->filter()->unique()->all();
        $moduleIds = $banners->pluck('module_id')->filter()->unique()->all();

        $zonesById = empty($zoneIds)
            ? collect()
            : Zone::query()->whereIn('id', $zoneIds)->get(['id', 'name'])->keyBy('id');

        $modulesById = empty($moduleIds)
            ? collect()
            : Module::query()->whereIn('id', $moduleIds)->get(['id', 'module_name'])->keyBy('id');

        $translationsByBanner = empty($bannerIds)
            ? collect()
            : Translation::query()
                ->where('translationable_type', SmartBanner::class)
                ->whereIn('translationable_id', $bannerIds)
                ->get(['translationable_id', 'locale', 'key', 'value'])
                ->groupBy('translationable_id');

        $disk = FileStorage::disk();

        $banners->through(function (SmartBanner $banner) use ($zonesById, $modulesById, $translationsByBanner, $disk) {
            $bannerTranslations = $translationsByBanner->get($banner->id, collect())->values();
            $defaultTitle = $bannerTranslations->firstWhere('locale', 'default')?->value
                ?? $bannerTranslations->firstWhere('locale', 'en')?->value
                ?? $bannerTranslations->first()?->value
                ?? '';

            $banner->setAttribute('title', $defaultTitle);
            $banner->setAttribute('zone', $banner->zone_id ? $zonesById->get($banner->zone_id) : null);
            $banner->setAttribute('module', $banner->module_id ? $modulesById->get($banner->module_id) : null);
            $banner->setAttribute('translations', $bannerTranslations);
            $banner->setAttribute(
                'image_full_url',
                $banner->image ? Storage::disk($disk)->url('smart-banner/'.ltrim($banner->image, '/')) : null,
            );

            return $banner;
        });

        return Inertia::render('Marketing/SmartBanners', [
            'banners' => $banners,
            'zone' => $zoneId ? Zone::query()->find($zoneId, ['id', 'name']) : null,
            'zones' => Zone::query()->where('status', true)->orderBy('name')->get(['id', 'name']),
            'categories' => Category::query()->where('status', true)->orderBy('name')->get(['id', 'name', 'module_id']),
            'stores' => Store::query()->where('status', true)->orderBy('name')->get(['id', 'name', 'zone_id', 'module_id']),
            'filters' => [
                'search' => $search,
                'zone_id' => $zoneId,
            ],
        ]);
    }

    public function store(Request $request, int $zoneId): RedirectResponse|JsonResponse
    {
        $zone = Zone::query()->findOrFail($zoneId);

        $data = $request->validate([
            'title' => ['nullable', 'string', 'max:255'],
            'module_id' => ['nullable', 'integer', 'exists:modules,id'],
            'position' => ['required', 'in:top,bottom'],
            'redirect_type' => ['required', 'in:category,store,store_page,module_home,offer_page'],
            'redirect_target_id' => ['nullable', 'integer', 'min:1'],
            'active_days' => ['nullable'],
            'start_date' => ['required', 'date'],
            'end_date' => ['required', 'date', 'after_or_equal:start_date'],
            'start_time' => ['nullable', 'string'],
            'end_time' => ['nullable', 'string'],
            'status' => ['nullable', 'boolean'],
            'image' => ['nullable', 'image', 'max:2048'],
            'lang' => ['nullable', 'array'],
            'title_translations' => ['nullable', 'array'],
        ]);

        $moduleId = (int) ($data['module_id'] ?? config('module.current_module_id') ?: 1);
        $activeDays = $this->normalizeActiveDays($data['active_days'] ?? null);
        $redirectType = $this->normalizeRedirectType($data['redirect_type']);
        $startTime = $this->normalizeTime($data['start_time'] ?? null, '00:00:00');
        $endTime = $this->normalizeTime($data['end_time'] ?? null, '23:59:59');
        $status = array_key_exists('status', $data) ? (bool) $data['status'] : true;

        if ($status && ($conflict = $this->findOverlap($zone->id, $data['position'], $activeDays, $data['start_date'], $data['end_date'], $startTime, $endTime))) {
            return $this->errorResponse($request, $conflict, 409);
        }

        $image = $request->hasFile('image') ? FileStorage::uploadImage('smart-banner', $request->file('image')) : null;

        $banner = DB::transaction(function () use ($zone, $moduleId, $activeDays, $data, $redirectType, $startTime, $endTime, $status, $image) {
            $banner = SmartBanner::query()->create([
                'zone_id' => $zone->id,
                'module_id' => $moduleId,
                'active_days' => $activeDays,
                'start_date' => $data['start_date'],
                'end_date' => $data['end_date'],
                'start_time' => $startTime,
                'end_time' => $endTime,
                'position' => $data['position'],
                'redirect_type' => $redirectType,
                'redirect_target_id' => $data['redirect_target_id'] ?? null,
                'image' => $image,
                'status' => $status,
                'created_by' => 'admin',
            ]);

            $this->syncTranslations($banner->id, $data['title'] ?? null, $data['lang'] ?? [], $data['title_translations'] ?? []);

            return $banner;
        });

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'message' => 'Smart banner created successfully.',
                'smart_banner' => $banner,
            ], 201);
        }

        return back()->with('success', 'Smart banner created successfully.');
    }

    public function update(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $banner = SmartBanner::query()->findOrFail($id);

        $data = $request->validate([
            'title' => ['nullable', 'string', 'max:255'],
            'zone_id' => ['nullable', 'integer', 'exists:zones,id'],
            'module_id' => ['nullable', 'integer', 'exists:modules,id'],
            'position' => ['required', 'in:top,bottom'],
            'redirect_type' => ['required', 'in:category,store,store_page,module_home,offer_page'],
            'redirect_target_id' => ['nullable', 'integer', 'min:1'],
            'active_days' => ['nullable'],
            'start_date' => ['required', 'date'],
            'end_date' => ['required', 'date', 'after_or_equal:start_date'],
            'start_time' => ['nullable', 'string'],
            'end_time' => ['nullable', 'string'],
            'status' => ['nullable', 'boolean'],
            'image' => ['nullable', 'image', 'max:2048'],
            'lang' => ['nullable', 'array'],
            'title_translations' => ['nullable', 'array'],
        ]);

        $zoneId = (int) ($data['zone_id'] ?? $banner->zone_id);
        $moduleId = (int) ($data['module_id'] ?? $banner->module_id);
        $activeDays = array_key_exists('active_days', $data)
            ? $this->normalizeActiveDays($data['active_days'])
            : $banner->active_days;
        $redirectType = $this->normalizeRedirectType($data['redirect_type']);
        $startTime = $this->normalizeTime($data['start_time'] ?? $banner->start_time, '00:00:00');
        $endTime = $this->normalizeTime($data['end_time'] ?? $banner->end_time, '23:59:59');
        $status = array_key_exists('status', $data) ? (bool) $data['status'] : (bool) $banner->status;

        if ($status && ($conflict = $this->findOverlap($zoneId, $data['position'], $activeDays, $data['start_date'], $data['end_date'], $startTime, $endTime, $banner->id))) {
            return $this->errorResponse($request, $conflict, 409);
        }

        $image = $request->hasFile('image')
            ? FileStorage::uploadImage('smart-banner', $request->file('image'), $banner->image)
            : $banner->image;

        DB::transaction(function () use ($banner, $zoneId, $moduleId, $activeDays, $data, $redirectType, $startTime, $endTime, $status, $image): void {
            $banner->update([
                'zone_id' => $zoneId,
                'module_id' => $moduleId,
                'active_days' => $activeDays,
                'start_date' => $data['start_date'],
                'end_date' => $data['end_date'],
                'start_time' => $startTime,
                'end_time' => $endTime,
                'position' => $data['position'],
                'redirect_type' => $redirectType,
                'redirect_target_id' => array_key_exists('redirect_target_id', $data)
                    ? $data['redirect_target_id']
                    : $banner->redirect_target_id,
                'image' => $image,
                'status' => $status,
            ]);

            $this->syncTranslations($banner->id, $data['title'] ?? null, $data['lang'] ?? [], $data['title_translations'] ?? []);
        });

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'message' => 'Smart banner updated successfully.',
                'smart_banner' => $banner->fresh(),
            ]);
        }

        return back()->with('success', 'Smart banner updated successfully.');
    }

    public function status(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $banner = SmartBanner::query()->findOrFail($id);
        $data = $request->validate(['status' => ['nullable', 'boolean']]);

        $banner->status = array_key_exists('status', $data) ? (bool) $data['status'] : ! $banner->status;
        $banner->save();

        if ($this->wantsRawJson($request)) {
            return response()->json(['ok' => true, 'status' => (bool) $banner->status]);
        }

        return back()->with('success', 'Smart banner status updated.');
    }

    public function destroy(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $banner = SmartBanner::query()->findOrFail($id);

        DB::transaction(function () use ($banner): void {
            Translation::query()
                ->where('translationable_type', SmartBanner::class)
                ->where('translationable_id', $banner->id)
                ->delete();

            $banner->delete();
        });

        if ($this->wantsRawJson($request)) {
            return response()->json(['ok' => true, 'message' => 'Smart banner deleted.']);
        }

        return back()->with('success', 'Smart banner deleted.');
    }

    private function normalizeActiveDays(mixed $raw): string
    {
        if (is_string($raw) && in_array($raw, ['everyday', 'custom_date'], true)) {
            return $raw;
        }

        if (is_array($raw)) {
            return count(array_filter($raw)) >= 7 ? 'everyday' : 'custom_date';
        }

        return 'custom_date';
    }

    private function normalizeRedirectType(string $type): string
    {
        return $type === 'store' ? 'store_page' : $type;
    }

    private function normalizeTime(?string $value, string $fallback): string
    {
        if (! $value) {
            return $fallback;
        }

        return Carbon::parse($value)->format('H:i:s');
    }

    private function findOverlap(
        int $zoneId,
        string $position,
        string $activeDays,
        string $startDate,
        string $endDate,
        string $startTime,
        string $endTime,
        ?int $ignoreId = null,
    ): ?string {
        $existing = SmartBanner::query()
            ->where('zone_id', $zoneId)
            ->where('position', $position)
            ->where('status', true)
            ->when($ignoreId !== null, fn ($q) => $q->where('id', '!=', $ignoreId))
            ->get();

        $sDate = Carbon::parse($startDate)->toDateString();
        $eDate = Carbon::parse($endDate)->toDateString();

        foreach ($existing as $other) {
            $datesOverlap = $activeDays === 'everyday' || $other->active_days === 'everyday';

            if (! $datesOverlap && $other->start_date && $other->end_date) {
                $oStartDate = Carbon::parse($other->start_date)->toDateString();
                $oEndDate = Carbon::parse($other->end_date)->toDateString();
                $datesOverlap = $sDate <= $oEndDate && $eDate >= $oStartDate;
            }

            if (! $datesOverlap) {
                continue;
            }

            $oStartTime = $other->start_time ? Carbon::parse($other->start_time)->format('H:i:s') : '00:00:00';
            $oEndTime = $other->end_time ? Carbon::parse($other->end_time)->format('H:i:s') : '23:59:59';

            if ($startTime < $oEndTime && $endTime > $oStartTime) {
                return 'This smart banner overlaps with another active banner in the same zone and position.';
            }
        }

        return null;
    }

    private function syncTranslations(int $bannerId, ?string $defaultTitle, array $langs, array $values): void
    {
        $cleanDefault = trim((string) $defaultTitle);
        if ($cleanDefault !== '') {
            Translation::query()->updateOrCreate(
                [
                    'translationable_type' => SmartBanner::class,
                    'translationable_id' => $bannerId,
                    'locale' => 'default',
                    'key' => 'title',
                ],
                ['value' => $cleanDefault]
            );
        }

        foreach ($langs as $idx => $locale) {
            $locale = trim((string) $locale);
            $val = trim((string) ($values[$idx] ?? ''));
            if ($locale === '' || $val === '') {
                continue;
            }

            Translation::query()->updateOrCreate(
                [
                    'translationable_type' => SmartBanner::class,
                    'translationable_id' => $bannerId,
                    'locale' => $locale,
                    'key' => 'title',
                ],
                ['value' => $val]
            );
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
