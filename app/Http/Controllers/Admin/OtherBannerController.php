<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\Module;
use App\Models\ModuleWiseBanner;
use App\Models\ModuleWiseWhyChoose;
use App\Models\Translation;
use App\Support\FileStorage;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Inertia\Inertia;
use Inertia\Response;

class OtherBannerController extends Controller
{
    public function index(Request $request): Response
    {
        $moduleId = $request->query('module_id') ? (int) $request->query('module_id') : (int) (config('module.current_module_id') ?: 0);

        $promotionalBanners = ModuleWiseBanner::query()
            ->when($moduleId > 0, fn ($q) => $q->where('module_id', $moduleId))
            ->orderByDesc('id')
            ->get();

        $whyChooseItems = ModuleWiseWhyChoose::query()
            ->when($moduleId > 0, fn ($q) => $q->where('module_id', $moduleId))
            ->orderByDesc('id')
            ->get();

        $moduleIds = $promotionalBanners->pluck('module_id')
            ->merge($whyChooseItems->pluck('module_id'))
            ->filter()
            ->unique()
            ->all();

        $modulesById = empty($moduleIds)
            ? collect()
            : Module::query()->whereIn('id', $moduleIds)->get(['id', 'module_name'])->keyBy('id');

        $whyIds = $whyChooseItems->pluck('id')->all();
        $whyTranslations = empty($whyIds)
            ? collect()
            : Translation::query()
                ->where('translationable_type', ModuleWiseWhyChoose::class)
                ->whereIn('translationable_id', $whyIds)
                ->get(['translationable_id', 'locale', 'key', 'value'])
                ->groupBy('translationable_id');

        $disk = FileStorage::disk();

        $promotionalBanners->each(function (ModuleWiseBanner $banner) use ($modulesById, $disk): void {
            $banner->setAttribute('module', $modulesById->get($banner->module_id));
            $banner->setAttribute(
                'value_full_url',
                $banner->value ? Storage::disk($disk)->url('promotional_banner/'.ltrim($banner->value, '/')) : null,
            );
        });

        $whyChooseItems->each(function (ModuleWiseWhyChoose $item) use ($modulesById, $whyTranslations, $disk): void {
            $item->setAttribute('module', $modulesById->get($item->module_id));
            $item->setAttribute('translations', $whyTranslations->get($item->id, collect())->values());
            $item->setAttribute(
                'image_full_url',
                $item->image ? Storage::disk($disk)->url('why_choose/'.ltrim($item->image, '/')) : null,
            );
        });

        return Inertia::render('Marketing/OtherBanners', [
            'promotionalBanners' => $promotionalBanners,
            'whyChooseItems' => $whyChooseItems,
        ]);
    }

    public function store(Request $request): RedirectResponse|JsonResponse
    {
        $data = $request->validate([
            'module_id' => ['nullable', 'integer', 'exists:modules,id'],
            'key' => ['required', 'string', 'max:255'],
            'type' => ['nullable', 'string', 'max:255'],
            'status' => ['nullable', 'boolean'],
            'image' => ['nullable', 'image', 'max:2048'],
        ]);

        $moduleId = (int) ($data['module_id'] ?? config('module.current_module_id') ?: 1);
        $moduleType = Module::query()->whereKey($moduleId)->value('module_type');
        $image = $request->hasFile('image') ? FileStorage::uploadImage('promotional_banner', $request->file('image')) : null;

        if ($moduleType === 'parcel') {
            $banner = ModuleWiseBanner::query()->create([
                'module_id' => $moduleId,
                'key' => $data['key'],
                'value' => $image,
                'type' => $data['type'] ?? 'promotional_banner',
                'status' => array_key_exists('status', $data) ? (bool) $data['status'] : true,
            ]);
        } else {
            $existing = ModuleWiseBanner::query()
                ->where('module_id', $moduleId)
                ->where('key', $data['key'])
                ->first();

            if ($existing) {
                $existing->update([
                    'value' => $image ?? $existing->value,
                    'type' => $data['type'] ?? $existing->type ?? 'promotional_banner',
                    'status' => array_key_exists('status', $data) ? (bool) $data['status'] : $existing->status,
                ]);
                $banner = $existing->fresh();
            } else {
                $banner = ModuleWiseBanner::query()->create([
                    'module_id' => $moduleId,
                    'key' => $data['key'],
                    'value' => $image,
                    'type' => $data['type'] ?? 'promotional_banner',
                    'status' => array_key_exists('status', $data) ? (bool) $data['status'] : true,
                ]);
            }
        }

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'message' => 'Promotional banner saved successfully.',
                'banner' => $banner,
            ], 201);
        }

        return back()->with('success', 'Promotional banner saved successfully.');
    }

    public function updateStatus(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $banner = ModuleWiseBanner::query()->findOrFail($id);
        $data = $request->validate(['status' => ['nullable', 'boolean']]);

        $banner->status = array_key_exists('status', $data) ? (bool) $data['status'] : ! $banner->status;
        $banner->save();

        if ($this->wantsRawJson($request)) {
            return response()->json(['ok' => true, 'status' => (bool) $banner->status]);
        }

        return back()->with('success', 'Promotional banner status updated.');
    }

    public function destroy(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $banner = ModuleWiseBanner::query()->findOrFail($id);
        $banner->delete();

        if ($this->wantsRawJson($request)) {
            return response()->json(['ok' => true, 'message' => 'Promotional banner deleted.']);
        }

        return back()->with('success', 'Promotional banner deleted.');
    }

    public function whyChooseStore(Request $request): RedirectResponse|JsonResponse
    {
        $data = $request->validate([
            'module_id' => ['nullable', 'integer', 'exists:modules,id'],
            'title' => ['required', 'string', 'max:100'],
            'short_description' => ['nullable', 'string', 'max:100'],
            'status' => ['nullable', 'boolean'],
            'image' => ['nullable', 'image', 'max:2048'],
            'lang' => ['nullable', 'array'],
            'title_translations' => ['nullable', 'array'],
            'short_description_translations' => ['nullable', 'array'],
        ]);

        $moduleId = (int) ($data['module_id'] ?? config('module.current_module_id') ?: 1);
        $image = $request->hasFile('image') ? FileStorage::uploadImage('why_choose', $request->file('image')) : null;

        $item = DB::transaction(function () use ($data, $moduleId, $image) {
            $item = ModuleWiseWhyChoose::query()->create([
                'module_id' => $moduleId,
                'title' => $data['title'],
                'short_description' => $data['short_description'] ?? null,
                'image' => $image,
                'status' => array_key_exists('status', $data) ? (bool) $data['status'] : true,
            ]);

            $this->syncWhyTranslations(
                $item->id,
                $data['lang'] ?? [],
                $data['title_translations'] ?? [],
                $data['short_description_translations'] ?? [],
            );

            return $item;
        });

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'message' => 'Why Choose Us item created successfully.',
                'item' => $item,
            ], 201);
        }

        return back()->with('success', 'Why Choose Us item created successfully.');
    }

    public function whyChooseUpdate(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $item = ModuleWiseWhyChoose::query()->findOrFail($id);

        $data = $request->validate([
            'module_id' => ['nullable', 'integer', 'exists:modules,id'],
            'title' => ['required', 'string', 'max:100'],
            'short_description' => ['nullable', 'string', 'max:100'],
            'status' => ['nullable', 'boolean'],
            'image' => ['nullable', 'image', 'max:2048'],
            'lang' => ['nullable', 'array'],
            'title_translations' => ['nullable', 'array'],
            'short_description_translations' => ['nullable', 'array'],
        ]);

        $image = $request->hasFile('image')
            ? FileStorage::uploadImage('why_choose', $request->file('image'), $item->image)
            : $item->image;

        DB::transaction(function () use ($item, $data, $image): void {
            $item->update([
                'module_id' => (int) ($data['module_id'] ?? $item->module_id),
                'title' => $data['title'],
                'short_description' => array_key_exists('short_description', $data)
                    ? $data['short_description']
                    : $item->short_description,
                'image' => $image,
                'status' => array_key_exists('status', $data) ? (bool) $data['status'] : $item->status,
            ]);

            if (! empty($data['lang'])) {
                $this->syncWhyTranslations(
                    $item->id,
                    $data['lang'],
                    $data['title_translations'] ?? [],
                    $data['short_description_translations'] ?? [],
                );
            }
        });

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'message' => 'Why Choose Us item updated successfully.',
                'item' => $item->fresh(),
            ]);
        }

        return back()->with('success', 'Why Choose Us item updated successfully.');
    }

    public function whyChooseUpdateStatus(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $item = ModuleWiseWhyChoose::query()->findOrFail($id);
        $data = $request->validate(['status' => ['nullable', 'boolean']]);

        $item->status = array_key_exists('status', $data) ? (bool) $data['status'] : ! $item->status;
        $item->save();

        if ($this->wantsRawJson($request)) {
            return response()->json(['ok' => true, 'status' => (bool) $item->status]);
        }

        return back()->with('success', 'Why Choose Us status updated.');
    }

    public function whyChooseDestroy(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $item = ModuleWiseWhyChoose::query()->findOrFail($id);

        DB::transaction(function () use ($item): void {
            Translation::query()
                ->where('translationable_type', ModuleWiseWhyChoose::class)
                ->where('translationable_id', $item->id)
                ->delete();

            $item->delete();
        });

        if ($this->wantsRawJson($request)) {
            return response()->json(['ok' => true, 'message' => 'Why Choose Us item deleted.']);
        }

        return back()->with('success', 'Why Choose Us item deleted.');
    }

    private function syncWhyTranslations(int $itemId, array $langs, array $titles, array $descriptions): void
    {
        foreach ($langs as $idx => $locale) {
            $locale = trim((string) $locale);
            if ($locale === '' || $locale === 'default') {
                continue;
            }

            $title = trim((string) ($titles[$idx] ?? ''));
            if ($title !== '') {
                Translation::query()->updateOrCreate(
                    [
                        'translationable_type' => ModuleWiseWhyChoose::class,
                        'translationable_id' => $itemId,
                        'locale' => $locale,
                        'key' => 'title',
                    ],
                    ['value' => $title]
                );
            }

            $desc = trim((string) ($descriptions[$idx] ?? ''));
            if ($desc !== '') {
                Translation::query()->updateOrCreate(
                    [
                        'translationable_type' => ModuleWiseWhyChoose::class,
                        'translationable_id' => $itemId,
                        'locale' => $locale,
                        'key' => 'short_description',
                    ],
                    ['value' => $desc]
                );
            }
        }
    }

    private function wantsRawJson(Request $request): bool
    {
        return $request->expectsJson() && ! $request->header('X-Inertia');
    }
}
