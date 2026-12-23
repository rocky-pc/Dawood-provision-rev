<?php

namespace App\Http\Controllers\Admin\Promotion;

use App\Http\Controllers\Controller;
use App\Models\Admin;
use App\Models\Advertisement;
use App\Models\Module;
use App\Models\Store;
use App\Support\FileStorage;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Inertia\Response;

class AdvertisementController extends Controller
{
    public const STATUSES = ['pending', 'approved', 'running', 'paused', 'denied', 'expired'];

    public function index(Request $request): Response
    {
        $search = trim((string) $request->query('search', ''));
        $status = trim((string) $request->query('status', ''));
        $moduleId = $request->query('module_id') ? (int) $request->query('module_id') : (int) (config('module.current_module_id') ?: 0);

        $advertisements = Advertisement::query()
            ->when($moduleId > 0, fn ($q) => $q->where('module_id', $moduleId))
            ->when($status !== '', fn ($q) => $q->where('status', $status))
            ->when($search !== '', fn ($q) => $q->where('title', 'like', "%{$search}%"))
            ->orderByDesc('id')
            ->paginate(20)
            ->withQueryString();

        return Inertia::render('Marketing/Advertisements', [
            'advertisements' => $advertisements,
            'modules' => Module::query()->where('status', true)->orderBy('id')->get(['id', 'module_name', 'module_type']),
            'stores' => Store::query()->where('status', true)->orderBy('name')->get(['id', 'name', 'module_id']),
            'statuses' => self::STATUSES,
            'filters' => [
                'search' => $search,
                'status' => $status,
                'module_id' => $moduleId ?: null,
            ],
        ]);
    }

    public function store(Request $request): RedirectResponse|JsonResponse
    {
        $data = $request->validate([
            'store_id' => ['required', 'integer', 'exists:stores,id'],
            'module_id' => ['nullable', 'integer', 'exists:modules,id'],
            'add_type' => ['nullable', 'in:video_promotion,store_promotion'],
            'title' => ['required', 'string', 'max:255'],
            'description' => ['nullable', 'string'],
            'start_date' => ['required', 'date'],
            'end_date' => ['required', 'date', 'after_or_equal:start_date'],
            'priority' => ['nullable', 'integer', 'min:1'],
            'is_rating_active' => ['nullable', 'boolean'],
            'is_review_active' => ['nullable', 'boolean'],
            'is_paid' => ['nullable', 'boolean'],
            'status' => ['nullable', 'in:pending,approved,running,paused,denied,expired'],
            'cover_image' => ['nullable', 'image', 'max:2048'],
            'profile_image' => ['nullable', 'image', 'max:2048'],
            'video_attachment' => ['nullable', 'file', 'max:20480'],
        ]);

        $store = Store::query()->findOrFail((int) $data['store_id']);
        $moduleId = (int) ($data['module_id'] ?? $store->module_id ?? config('module.current_module_id') ?: 1);
        $moduleType = Module::query()->whereKey($moduleId)->value('module_type');

        $coverImage = $request->hasFile('cover_image') ? FileStorage::uploadImage('advertisement', $request->file('cover_image')) : null;
        $profileImage = $request->hasFile('profile_image') ? FileStorage::uploadImage('advertisement', $request->file('profile_image')) : null;
        $video = $request->hasFile('video_attachment') ? $this->uploadVideo('advertisement', $request->file('video_attachment')) : null;

        $nextPriority = (int) (Advertisement::query()->max('priority') ?? 0) + 1;

        $advertisement = Advertisement::query()->create([
            'store_id' => $store->id,
            'module_id' => $moduleId,
            'module_type' => $moduleType,
            'add_type' => $data['add_type'] ?? 'store_promotion',
            'title' => $data['title'],
            'description' => $data['description'] ?? null,
            'start_date' => $data['start_date'],
            'end_date' => $data['end_date'],
            'cover_image' => $coverImage,
            'profile_image' => $profileImage,
            'video_attachment' => $video,
            'priority' => $data['priority'] ?? $nextPriority,
            'is_rating_active' => (bool) ($data['is_rating_active'] ?? false),
            'is_review_active' => (bool) ($data['is_review_active'] ?? false),
            'is_paid' => (bool) ($data['is_paid'] ?? false),
            'is_updated' => false,
            'created_by_id' => auth('admin')->id() ?: 1,
            'created_by_type' => Admin::class,
            'status' => $data['status'] ?? 'approved',
        ]);

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'message' => 'Advertisement created successfully.',
                'advertisement' => $advertisement,
            ], 201);
        }

        return back()->with('success', 'Advertisement created successfully.');
    }

    public function update(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $advertisement = Advertisement::query()->findOrFail($id);

        $data = $request->validate([
            'store_id' => ['nullable', 'integer', 'exists:stores,id'],
            'module_id' => ['nullable', 'integer', 'exists:modules,id'],
            'add_type' => ['nullable', 'in:video_promotion,store_promotion'],
            'title' => ['required', 'string', 'max:255'],
            'description' => ['nullable', 'string'],
            'start_date' => ['required', 'date'],
            'end_date' => ['required', 'date', 'after_or_equal:start_date'],
            'priority' => ['nullable', 'integer', 'min:1'],
            'is_rating_active' => ['nullable', 'boolean'],
            'is_review_active' => ['nullable', 'boolean'],
            'is_paid' => ['nullable', 'boolean'],
            'status' => ['nullable', 'in:pending,approved,running,paused,denied,expired'],
            'cover_image' => ['nullable', 'image', 'max:2048'],
            'profile_image' => ['nullable', 'image', 'max:2048'],
            'video_attachment' => ['nullable', 'file', 'max:20480'],
        ]);

        $coverImage = $request->hasFile('cover_image')
            ? FileStorage::uploadImage('advertisement', $request->file('cover_image'), $advertisement->cover_image)
            : $advertisement->cover_image;
        $profileImage = $request->hasFile('profile_image')
            ? FileStorage::uploadImage('advertisement', $request->file('profile_image'), $advertisement->profile_image)
            : $advertisement->profile_image;
        $video = $request->hasFile('video_attachment')
            ? $this->uploadVideo('advertisement', $request->file('video_attachment'), $advertisement->video_attachment)
            : $advertisement->video_attachment;

        $moduleId = (int) ($data['module_id'] ?? $advertisement->module_id);
        $moduleType = Module::query()->whereKey($moduleId)->value('module_type') ?? $advertisement->module_type;

        $advertisement->update([
            'store_id' => $data['store_id'] ?? $advertisement->store_id,
            'module_id' => $moduleId,
            'module_type' => $moduleType,
            'add_type' => $data['add_type'] ?? $advertisement->add_type,
            'title' => $data['title'],
            'description' => $data['description'] ?? $advertisement->description,
            'start_date' => $data['start_date'],
            'end_date' => $data['end_date'],
            'priority' => $data['priority'] ?? $advertisement->priority,
            'is_rating_active' => array_key_exists('is_rating_active', $data) ? (bool) $data['is_rating_active'] : $advertisement->is_rating_active,
            'is_review_active' => array_key_exists('is_review_active', $data) ? (bool) $data['is_review_active'] : $advertisement->is_review_active,
            'is_paid' => array_key_exists('is_paid', $data) ? (bool) $data['is_paid'] : $advertisement->is_paid,
            'is_updated' => true,
            'status' => $data['status'] ?? $advertisement->status,
            'cover_image' => $coverImage,
            'profile_image' => $profileImage,
            'video_attachment' => $video,
        ]);

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'message' => 'Advertisement updated successfully.',
                'advertisement' => $advertisement->fresh(),
            ]);
        }

        return back()->with('success', 'Advertisement updated successfully.');
    }

    public function status(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $advertisement = Advertisement::query()->findOrFail($id);

        $data = $request->validate([
            'status' => ['required', 'in:pending,approved,running,paused,denied,expired'],
            'pause_note' => ['nullable', 'string'],
            'cancellation_note' => ['nullable', 'string'],
        ]);

        $advertisement->status = $data['status'];
        if (array_key_exists('pause_note', $data)) {
            $advertisement->pause_note = $data['pause_note'];
        }
        if (array_key_exists('cancellation_note', $data)) {
            $advertisement->cancellation_note = $data['cancellation_note'];
        }
        $advertisement->save();

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'ok' => true,
                'status' => $advertisement->status,
                'advertisement' => $advertisement,
            ]);
        }

        return back()->with('success', 'Advertisement status updated.');
    }

    public function paidStatus(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $advertisement = Advertisement::query()->findOrFail($id);
        $data = $request->validate(['is_paid' => ['nullable', 'boolean']]);

        $advertisement->is_paid = array_key_exists('is_paid', $data)
            ? (bool) $data['is_paid']
            : ! $advertisement->is_paid;
        $advertisement->save();

        if ($this->wantsRawJson($request)) {
            return response()->json(['ok' => true, 'is_paid' => (bool) $advertisement->is_paid]);
        }

        return back()->with('success', 'Advertisement payment status updated.');
    }

    public function destroy(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $advertisement = Advertisement::query()->findOrFail($id);
        $advertisement->delete();

        if ($this->wantsRawJson($request)) {
            return response()->json(['ok' => true, 'message' => 'Advertisement deleted.']);
        }

        return back()->with('success', 'Advertisement deleted.');
    }

    private function uploadVideo(string $directory, \Illuminate\Http\UploadedFile $file, ?string $oldPath = null): string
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

    private function wantsRawJson(Request $request): bool
    {
        return $request->expectsJson() && ! $request->header('X-Inertia');
    }
}
