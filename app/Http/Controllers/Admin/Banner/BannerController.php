<?php

namespace App\Http\Controllers\Admin\Banner;

use App\Http\Controllers\Controller;
use App\Models\Banner;
use App\Models\Item;
use App\Models\Module;
use App\Models\Store;
use App\Models\Translation;
use App\Models\Zone;
use App\Support\FileStorage;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Inertia\Inertia;
use Inertia\Response;

class BannerController extends Controller
{
    public function index(Request $request): Response
    {
        $search = trim((string) $request->query('search', ''));
        $zoneId = $request->query('zone_id') ? (int) $request->query('zone_id') : null;
        $type = trim((string) $request->query('type', ''));
        $moduleId = $request->query('module_id') ? (int) $request->query('module_id') : (int) (config('module.current_module_id') ?: 0);

        $banners = Banner::query()
            ->when($moduleId > 0, fn ($q) => $q->where('module_id', $moduleId))
            ->when($zoneId, fn ($q) => $q->where('zone_id', $zoneId))
            ->when($type !== '', fn ($q) => $q->where('type', $type))
            ->when($search !== '', fn ($q) => $q->where('title', 'like', "%{$search}%"))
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
                ->where('translationable_type', Banner::class)
                ->whereIn('translationable_id', $bannerIds)
                ->get(['translationable_id', 'locale', 'key', 'value'])
                ->groupBy('translationable_id');

        $disk = FileStorage::disk();

        $banners->through(function (Banner $banner) use ($zonesById, $modulesById, $translationsByBanner, $disk) {
            $banner->setAttribute('zone', $banner->zone_id ? $zonesById->get($banner->zone_id) : null);
            $banner->setAttribute('module', $banner->module_id ? $modulesById->get($banner->module_id) : null);
            $banner->setAttribute('translations', $translationsByBanner->get($banner->id, collect())->values());
            $banner->setAttribute(
                'image_full_url',
                $banner->image ? Storage::disk($disk)->url('banner/'.ltrim($banner->image, '/')) : null,
            );

            return $banner;
        });

        return Inertia::render('Marketing/Banners', [
            'banners' => $banners,
            'zones' => Zone::query()->where('status', true)->orderBy('name')->get(['id', 'name']),
            'stores' => Store::query()->where('status', true)->orderBy('name')->get(['id', 'name', 'zone_id', 'module_id']),
            'items' => Item::query()->where('status', true)->orderBy('name')->get(['id', 'name', 'store_id', 'module_id']),
            'filters' => [
                'search' => $search,
                'zone_id' => $zoneId,
                'type' => $type,
            ],
        ]);
    }

    public function store(Request $request): RedirectResponse|JsonResponse
    {
        $data = $request->validate([
            'title' => ['required', 'string', 'max:255'],
            'zone_id' => ['required', 'integer', 'exists:zones,id'],
            'module_id' => ['nullable', 'integer', 'exists:modules,id'],
            'banner_type' => ['nullable', 'in:store_wise,item_wise,default'],
            'type' => ['nullable', 'in:store_wise,item_wise,default'],
            'store_id' => ['nullable', 'integer', 'exists:stores,id'],
            'item_id' => ['nullable', 'integer', 'exists:items,id'],
            'default_link' => ['nullable', 'string', 'max:255'],
            'data' => ['nullable', 'string', 'max:255'],
            'time_period' => ['nullable', 'in:always,limited'],
            'start_date' => ['required_if:time_period,limited', 'nullable', 'date'],
            'end_date' => ['required_if:time_period,limited', 'nullable', 'date', 'after_or_equal:start_date'],
            'featured' => ['nullable', 'boolean'],
            'status' => ['nullable', 'boolean'],
            'image' => ['nullable', 'image', 'max:2048'],
            'lang' => ['nullable', 'array'],
            'title_translations' => ['nullable', 'array'],
        ]);

        $type = $data['banner_type'] ?? $data['type'] ?? 'store_wise';
        $resolvedData = $this->resolveTargetData($type, $data);

        if ($type === 'store_wise' && $resolvedData === '') {
            return $this->errorResponse($request, 'Store is required for store-wise banner.', 422);
        }
        if ($type === 'item_wise' && $resolvedData === '') {
            return $this->errorResponse($request, 'Item is required for item-wise banner.', 422);
        }

        $timePeriod = $data['time_period'] ?? 'always';
        $moduleId = (int) ($data['module_id'] ?? config('module.current_module_id') ?: 1);
        $image = $request->hasFile('image') ? FileStorage::uploadImage('banner', $request->file('image')) : null;

        $banner = DB::transaction(function () use ($data, $type, $resolvedData, $timePeriod, $moduleId, $image) {
            $banner = Banner::query()->create([
                'title' => $data['title'],
                'type' => $type,
                'time_period' => $timePeriod,
                'start_date' => $timePeriod === 'limited' ? ($data['start_date'] ?? null) : null,
                'end_date' => $timePeriod === 'limited' ? ($data['end_date'] ?? null) : null,
                'total_redirection' => 0,
                'image' => $image,
                'status' => array_key_exists('status', $data) ? (bool) $data['status'] : true,
                'data' => $resolvedData,
                'zone_id' => (int) $data['zone_id'],
                'module_id' => $moduleId,
                'featured' => (bool) ($data['featured'] ?? false),
                'default_link' => $type === 'default' ? ($data['default_link'] ?? null) : null,
                'created_by' => 'admin',
            ]);

            $this->syncTitleTranslations($banner->id, $data['lang'] ?? [], $data['title_translations'] ?? []);

            return $banner;
        });

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'message' => 'Banner created successfully.',
                'banner' => $banner,
            ], 201);
        }

        return back()->with('success', 'Banner created successfully.');
    }

    public function update(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $banner = Banner::query()->findOrFail($id);

        $data = $request->validate([
            'title' => ['required', 'string', 'max:255'],
            'zone_id' => ['required', 'integer', 'exists:zones,id'],
            'module_id' => ['nullable', 'integer', 'exists:modules,id'],
            'banner_type' => ['nullable', 'in:store_wise,item_wise,default'],
            'type' => ['nullable', 'in:store_wise,item_wise,default'],
            'store_id' => ['nullable', 'integer', 'exists:stores,id'],
            'item_id' => ['nullable', 'integer', 'exists:items,id'],
            'default_link' => ['nullable', 'string', 'max:255'],
            'data' => ['nullable', 'string', 'max:255'],
            'time_period' => ['nullable', 'in:always,limited'],
            'start_date' => ['required_if:time_period,limited', 'nullable', 'date'],
            'end_date' => ['required_if:time_period,limited', 'nullable', 'date', 'after_or_equal:start_date'],
            'featured' => ['nullable', 'boolean'],
            'status' => ['nullable', 'boolean'],
            'image' => ['nullable', 'image', 'max:2048'],
            'lang' => ['nullable', 'array'],
            'title_translations' => ['nullable', 'array'],
        ]);

        $type = $data['banner_type'] ?? $data['type'] ?? $banner->type;
        $resolvedData = $this->resolveTargetData($type, $data, (string) $banner->data);

        if ($type === 'store_wise' && $resolvedData === '') {
            return $this->errorResponse($request, 'Store is required for store-wise banner.', 422);
        }
        if ($type === 'item_wise' && $resolvedData === '') {
            return $this->errorResponse($request, 'Item is required for item-wise banner.', 422);
        }

        $timePeriod = $data['time_period'] ?? ($banner->time_period ?: 'always');
        $image = $request->hasFile('image')
            ? FileStorage::uploadImage('banner', $request->file('image'), $banner->image)
            : $banner->image;

        DB::transaction(function () use ($banner, $data, $type, $resolvedData, $timePeriod, $image): void {
            $banner->update([
                'title' => $data['title'],
                'type' => $type,
                'time_period' => $timePeriod,
                'start_date' => $timePeriod === 'limited' ? ($data['start_date'] ?? $banner->start_date) : null,
                'end_date' => $timePeriod === 'limited' ? ($data['end_date'] ?? $banner->end_date) : null,
                'image' => $image,
                'status' => array_key_exists('status', $data) ? (bool) $data['status'] : $banner->status,
                'data' => $resolvedData,
                'zone_id' => (int) $data['zone_id'],
                'module_id' => (int) ($data['module_id'] ?? $banner->module_id),
                'featured' => array_key_exists('featured', $data) ? (bool) $data['featured'] : $banner->featured,
                'default_link' => $type === 'default' ? ($data['default_link'] ?? $banner->default_link) : null,
            ]);

            if (! empty($data['lang']) && ! empty($data['title_translations'])) {
                $this->syncTitleTranslations($banner->id, $data['lang'], $data['title_translations']);
            }
        });

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'message' => 'Banner updated successfully.',
                'banner' => $banner->fresh(),
            ]);
        }

        return back()->with('success', 'Banner updated successfully.');
    }

    public function featured(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $banner = Banner::query()->findOrFail($id);
        $data = $request->validate(['featured' => ['nullable', 'boolean']]);

        $banner->featured = array_key_exists('featured', $data) ? (bool) $data['featured'] : ! $banner->featured;
        $banner->save();

        if ($this->wantsRawJson($request)) {
            return response()->json(['ok' => true, 'featured' => (bool) $banner->featured]);
        }

        return back()->with('success', 'Banner featured status updated.');
    }

    public function status(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $banner = Banner::query()->findOrFail($id);
        $data = $request->validate(['status' => ['nullable', 'boolean']]);

        $banner->status = array_key_exists('status', $data) ? (bool) $data['status'] : ! $banner->status;
        $banner->save();

        if ($this->wantsRawJson($request)) {
            return response()->json(['ok' => true, 'status' => (bool) $banner->status]);
        }

        return back()->with('success', 'Banner status updated.');
    }

    public function destroy(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $banner = Banner::query()->findOrFail($id);

        DB::transaction(function () use ($banner): void {
            Translation::query()
                ->where('translationable_type', Banner::class)
                ->where('translationable_id', $banner->id)
                ->delete();

            $banner->delete();
        });

        if ($this->wantsRawJson($request)) {
            return response()->json(['ok' => true, 'message' => 'Banner deleted.']);
        }

        return back()->with('success', 'Banner deleted.');
    }

    private function resolveTargetData(string $type, array $data, string $fallback = ''): string
    {
        return match ($type) {
            'store_wise' => (string) ($data['store_id'] ?? $data['data'] ?? $fallback),
            'item_wise' => (string) ($data['item_id'] ?? $data['data'] ?? $fallback),
            default => (string) ($data['default_link'] ?? $data['data'] ?? ''),
        };
    }

    private function syncTitleTranslations(int $bannerId, array $langs, array $values): void
    {
        foreach ($langs as $idx => $locale) {
            $locale = trim((string) $locale);
            $val = trim((string) ($values[$idx] ?? ''));
            if ($locale === '' || $locale === 'default' || $val === '') {
                continue;
            }

            Translation::query()->updateOrCreate(
                [
                    'translationable_type' => Banner::class,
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
