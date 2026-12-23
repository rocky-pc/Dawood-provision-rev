<?php

namespace Modules\ReelsModule\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\Admin;
use App\Models\Item;
use App\Models\Module;
use App\Models\Store;
use App\Models\Translation;
use App\Support\FileStorage;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Inertia\Response;
use Modules\ReelsModule\Models\Reel;
use Modules\ReelsModule\Models\ReelEngagement;

class ReelController extends Controller
{
    public function index(Request $request): Response
    {
        $search = trim((string) $request->query('search', ''));
        $storeId = $request->query('store_id') ? (int) $request->query('store_id') : null;
        $moduleId = $request->query('module_id') ? (int) $request->query('module_id') : (int) (config('module.current_module_id') ?: 0);

        $reels = Reel::query()
            ->when($moduleId > 0, fn ($q) => $q->where('module_id', $moduleId))
            ->when($storeId, fn ($q) => $q->where('store_id', $storeId))
            ->when($search !== '', fn ($q) => $q->where('description', 'like', "%{$search}%"))
            ->orderByDesc('id')
            ->paginate(20)
            ->withQueryString();

        $storeIds = $reels->pluck('store_id')->filter()->unique()->all();
        $moduleIds = $reels->pluck('module_id')->filter()->unique()->all();
        $itemIds = $reels->where('productable_type', Item::class)->pluck('productable_id')->filter()->unique()->all();

        $storesById = empty($storeIds)
            ? collect()
            : Store::query()->whereIn('id', $storeIds)->get(['id', 'name', 'logo'])->keyBy('id');

        $modulesById = empty($moduleIds)
            ? collect()
            : Module::query()->whereIn('id', $moduleIds)->get(['id', 'module_name', 'module_type'])->keyBy('id');

        $itemsById = empty($itemIds)
            ? collect()
            : Item::query()->whereIn('id', $itemIds)->get(['id', 'name', 'price'])->keyBy('id');

        $disk = FileStorage::disk();

        $reels->through(function (Reel $reel) use ($storesById, $modulesById, $itemsById, $disk) {
            $reel->setAttribute('store', $storesById->get($reel->store_id));
            $reel->setAttribute('module', $modulesById->get($reel->module_id));
            $reel->setAttribute(
                'productable',
                $reel->productable_type === Item::class && $reel->productable_id
                    ? $itemsById->get($reel->productable_id)
                    : null,
            );
            $reel->setAttribute(
                'thumbnail_full_url',
                $reel->thumbnail ? Storage::disk($disk)->url('reel/thumbnail/'.ltrim($reel->thumbnail, '/')) : null,
            );
            $reel->setAttribute(
                'video_full_url',
                $reel->video ? Storage::disk($disk)->url('reel/video/'.ltrim($reel->video, '/')) : null,
            );

            return $reel;
        });

        $statsQuery = Reel::query()->when($moduleId > 0, fn ($q) => $q->where('module_id', $moduleId));
        $overview = [
            'total_reels' => (clone $statsQuery)->count(),
            'total_views' => (int) (clone $statsQuery)->sum('total_views'),
            'total_likes' => (int) (clone $statsQuery)->sum('total_likes'),
            'total_store_visits' => (int) (clone $statsQuery)->sum('total_store_visits'),
            'total_orders' => (int) (clone $statsQuery)->sum('order_count'),
            'total_sale_amount' => (float) (clone $statsQuery)->sum('total_sale_amount'),
        ];

        return Inertia::render('Marketing/Reels', [
            'reels' => $reels,
            'stores' => Store::query()->where('status', true)->orderBy('name')->get(['id', 'name', 'module_id']),
            'modules' => Module::query()->where('status', true)->orderBy('id')->get(['id', 'module_name', 'module_type']),
            'overview' => $overview,
            'filters' => [
                'search' => $search,
                'store_id' => $storeId,
                'module_id' => $moduleId ?: null,
            ],
        ]);
    }

    public function items(Request $request): JsonResponse
    {
        $storeId = (int) $request->input('store_id', 0);
        $search = trim((string) $request->input('search', ''));

        if ($storeId <= 0) {
            return response()->json(['items' => []]);
        }

        $items = Item::query()
            ->where('store_id', $storeId)
            ->where('status', true)
            ->when($search !== '', fn ($q) => $q->where('name', 'like', "%{$search}%"))
            ->orderBy('name')
            ->limit(100)
            ->get(['id', 'name', 'price'])
            ->map(fn (Item $item) => [
                'id' => $item->id,
                'name' => $item->name,
                'price' => (float) $item->price,
            ])
            ->values();

        return response()->json(['items' => $items]);
    }

    public function store(Request $request): RedirectResponse|JsonResponse
    {
        $data = $request->validate([
            'store_id' => ['required', 'integer', 'exists:stores,id'],
            'module_id' => ['nullable', 'integer', 'exists:modules,id'],
            'description' => ['required', 'string'],
            'is_always_visible' => ['nullable', 'boolean'],
            'start_date' => ['nullable', 'date'],
            'end_date' => ['nullable', 'date', 'after_or_equal:start_date'],
            'status' => ['nullable', 'boolean'],
            'productable_id' => ['nullable', 'integer', 'exists:items,id'],
            'item_id' => ['nullable', 'integer', 'exists:items,id'],
            'order_now_button' => ['nullable', 'boolean'],
            'thumbnail' => ['nullable', 'image', 'max:2048'],
            'video' => ['nullable', 'file', 'max:20480'],
        ]);

        $store = Store::query()->findOrFail((int) $data['store_id']);
        $moduleId = (int) ($data['module_id'] ?? $store->module_id ?? config('module.current_module_id') ?: 1);
        $moduleType = (string) (Module::query()->whereKey($moduleId)->value('module_type') ?? 'grocery');

        $productId = $data['productable_id'] ?? $data['item_id'] ?? null;
        if ($productId) {
            $item = Item::query()->find($productId);
            if (! $item || (int) $item->store_id !== $store->id) {
                return $this->errorResponse($request, 'Linked item must belong to the selected store.', 422);
            }
        }

        $thumbnail = $request->hasFile('thumbnail')
            ? FileStorage::uploadImage('reel/thumbnail', $request->file('thumbnail'))
            : null;
        $video = $request->hasFile('video')
            ? $this->uploadVideo('reel/video', $request->file('video'))
            : null;

        $alwaysVisible = (bool) ($data['is_always_visible'] ?? false);

        $reel = Reel::query()->create([
            'store_id' => $store->id,
            'module_id' => $moduleId,
            'module_type' => $moduleType,
            'description' => $data['description'],
            'thumbnail' => $thumbnail,
            'video' => $video,
            'is_always_visible' => $alwaysVisible,
            'start_date' => $alwaysVisible ? null : ($data['start_date'] ?? null),
            'end_date' => $alwaysVisible ? null : ($data['end_date'] ?? null),
            'status' => array_key_exists('status', $data) ? (bool) $data['status'] : true,
            'created_by_id' => auth('admin')->id() ?: 1,
            'created_by_type' => Admin::class,
            'productable_type' => $productId ? Item::class : null,
            'productable_id' => $productId ? (int) $productId : null,
            'order_now_button' => (bool) ($data['order_now_button'] ?? false),
        ]);

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'message' => 'Reel created successfully.',
                'reel' => $reel,
            ], 201);
        }

        return back()->with('success', 'Reel created successfully.');
    }

    public function update(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $reel = Reel::query()->findOrFail($id);

        $data = $request->validate([
            'store_id' => ['nullable', 'integer', 'exists:stores,id'],
            'module_id' => ['nullable', 'integer', 'exists:modules,id'],
            'description' => ['required', 'string'],
            'is_always_visible' => ['nullable', 'boolean'],
            'start_date' => ['nullable', 'date'],
            'end_date' => ['nullable', 'date', 'after_or_equal:start_date'],
            'status' => ['nullable', 'boolean'],
            'productable_id' => ['nullable', 'integer', 'exists:items,id'],
            'item_id' => ['nullable', 'integer', 'exists:items,id'],
            'order_now_button' => ['nullable', 'boolean'],
            'thumbnail' => ['nullable', 'image', 'max:2048'],
            'video' => ['nullable', 'file', 'max:20480'],
        ]);

        $storeId = (int) ($data['store_id'] ?? $reel->store_id);
        $moduleId = (int) ($data['module_id'] ?? $reel->module_id);
        $moduleType = (string) (Module::query()->whereKey($moduleId)->value('module_type') ?? $reel->module_type);

        $hasProductInput = array_key_exists('productable_id', $data) || array_key_exists('item_id', $data);
        $productId = $hasProductInput ? ($data['productable_id'] ?? $data['item_id'] ?? null) : $reel->productable_id;

        if ($productId) {
            $item = Item::query()->find($productId);
            if (! $item || (int) $item->store_id !== $storeId) {
                return $this->errorResponse($request, 'Linked item must belong to the selected store.', 422);
            }
        }

        $thumbnail = $request->hasFile('thumbnail')
            ? FileStorage::uploadImage('reel/thumbnail', $request->file('thumbnail'), $reel->thumbnail)
            : $reel->thumbnail;
        $video = $request->hasFile('video')
            ? $this->uploadVideo('reel/video', $request->file('video'), $reel->video)
            : $reel->video;

        $alwaysVisible = array_key_exists('is_always_visible', $data)
            ? (bool) $data['is_always_visible']
            : (bool) $reel->is_always_visible;

        $reel->update([
            'store_id' => $storeId,
            'module_id' => $moduleId,
            'module_type' => $moduleType,
            'description' => $data['description'],
            'thumbnail' => $thumbnail,
            'video' => $video,
            'is_always_visible' => $alwaysVisible,
            'start_date' => $alwaysVisible ? null : ($data['start_date'] ?? $reel->start_date),
            'end_date' => $alwaysVisible ? null : ($data['end_date'] ?? $reel->end_date),
            'status' => array_key_exists('status', $data) ? (bool) $data['status'] : $reel->status,
            'productable_type' => $productId ? Item::class : null,
            'productable_id' => $productId ? (int) $productId : null,
            'order_now_button' => array_key_exists('order_now_button', $data)
                ? (bool) $data['order_now_button']
                : $reel->order_now_button,
        ]);

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'message' => 'Reel updated successfully.',
                'reel' => $reel->fresh(),
            ]);
        }

        return back()->with('success', 'Reel updated successfully.');
    }

    public function status(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $reel = Reel::query()->findOrFail($id);
        $data = $request->validate(['status' => ['nullable', 'boolean']]);

        $reel->status = array_key_exists('status', $data) ? (bool) $data['status'] : ! $reel->status;
        $reel->save();

        if ($this->wantsRawJson($request)) {
            return response()->json(['ok' => true, 'status' => (bool) $reel->status]);
        }

        return back()->with('success', 'Reel status updated.');
    }

    public function destroy(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $reel = Reel::query()->findOrFail($id);

        DB::transaction(function () use ($reel): void {
            ReelEngagement::query()->where('reel_id', $reel->id)->delete();
            Translation::query()
                ->where('translationable_type', Reel::class)
                ->where('translationable_id', $reel->id)
                ->delete();
            $reel->delete();
        });

        if ($this->wantsRawJson($request)) {
            return response()->json(['ok' => true, 'message' => 'Reel deleted.']);
        }

        return back()->with('success', 'Reel deleted.');
    }

    private function uploadVideo(string $directory, UploadedFile $file, ?string $oldPath = null): string
    {
        FileStorage::validateFile($file, FileStorage::VIDEO_EXTENSIONS, FileStorage::MAX_MEDIA_BYTES);

        $disk = FileStorage::disk();
        if ($oldPath) {
            Storage::disk($disk)->delete(trim($directory, '/').'/'.ltrim($oldPath, '/'));
        }

        $filename = Str::uuid()->toString().'.'.strtolower($file->getClientOriginalExtension());
        Storage::disk($disk)->putFileAs(trim($directory, '/'), $file, $filename);

        return $filename;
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
