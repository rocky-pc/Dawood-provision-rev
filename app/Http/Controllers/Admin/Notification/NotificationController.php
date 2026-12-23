<?php

namespace App\Http\Controllers\Admin\Notification;

use App\Http\Controllers\Controller;
use App\Models\Notification;
use App\Models\Zone;
use App\Support\FileStorage;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Inertia\Inertia;
use Inertia\Response;
use Rap2hpoutre\FastExcel\FastExcel;

class NotificationController extends Controller
{
    public function index(Request $request): Response
    {
        $search = trim((string) $request->query('search', ''));
        $target = trim((string) $request->query('target', $request->query('tergat', '')));
        $zoneId = $request->query('zone_id') ? (int) $request->query('zone_id') : null;

        $notifications = Notification::query()
            ->when($target !== '' && $target !== 'all', fn ($q) => $q->where('tergat', $target))
            ->when($zoneId, fn ($q) => $q->where('zone_id', $zoneId))
            ->when($search !== '', fn ($q) => $q->where(function ($sub) use ($search): void {
                $sub->where('title', 'like', "%{$search}%")
                    ->orWhere('description', 'like', "%{$search}%");
            }))
            ->orderByDesc('id')
            ->paginate(20)
            ->withQueryString();

        $zoneIds = $notifications->pluck('zone_id')->filter()->unique()->all();
        $zonesById = empty($zoneIds)
            ? collect()
            : Zone::query()->whereIn('id', $zoneIds)->get(['id', 'name'])->keyBy('id');

        $disk = FileStorage::disk();

        $notifications->through(function (Notification $n) use ($zonesById, $disk) {
            $n->setAttribute('zone', $n->zone_id ? $zonesById->get($n->zone_id) : null);
            $n->setAttribute(
                'image_full_url',
                $n->image ? Storage::disk($disk)->url('notification/'.ltrim($n->image, '/')) : null,
            );

            return $n;
        });

        return Inertia::render('Marketing/Notifications', [
            'notifications' => $notifications,
            'zones' => Zone::query()->where('status', true)->orderBy('name')->get(['id', 'name']),
            'targets' => ['customer', 'deliveryman', 'store'],
            'filters' => [
                'search' => $search,
                'target' => $target,
                'zone_id' => $zoneId,
            ],
        ]);
    }

    public function store(Request $request): RedirectResponse|JsonResponse
    {
        $data = $request->validate([
            'title' => ['required', 'string', 'max:191'],
            'description' => ['required', 'string'],
            'tergat' => ['required_without:target', 'nullable', 'in:customer,deliveryman,store,rider,all'],
            'target' => ['required_without:tergat', 'nullable', 'in:customer,deliveryman,store,rider,all'],
            'zone_id' => ['nullable', 'integer', 'exists:zones,id'],
            'status' => ['nullable', 'boolean'],
            'image' => ['nullable', 'image', 'max:2048'],
        ]);

        $target = (string) ($data['tergat'] ?? $data['target']);
        $image = $request->hasFile('image') ? FileStorage::uploadImage('notification', $request->file('image')) : null;

        $notification = Notification::query()->create([
            'title' => $data['title'],
            'description' => $data['description'],
            'tergat' => $target,
            'zone_id' => $data['zone_id'] ?? null,
            'image' => $image,
            'status' => array_key_exists('status', $data) ? (bool) $data['status'] : true,
        ]);

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'message' => 'Push notification created successfully.',
                'notification' => $notification,
            ], 201);
        }

        return back()->with('success', 'Push notification created successfully.');
    }

    public function update(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $notification = Notification::query()->findOrFail($id);

        $data = $request->validate([
            'title' => ['required', 'string', 'max:191'],
            'description' => ['required', 'string'],
            'tergat' => ['required_without:target', 'nullable', 'in:customer,deliveryman,store,rider,all'],
            'target' => ['required_without:tergat', 'nullable', 'in:customer,deliveryman,store,rider,all'],
            'zone_id' => ['nullable', 'integer', 'exists:zones,id'],
            'status' => ['nullable', 'boolean'],
            'image' => ['nullable', 'image', 'max:2048'],
        ]);

        $target = (string) ($data['tergat'] ?? $data['target']);
        $image = $request->hasFile('image')
            ? FileStorage::uploadImage('notification', $request->file('image'), $notification->image)
            : $notification->image;

        $notification->update([
            'title' => $data['title'],
            'description' => $data['description'],
            'tergat' => $target,
            'zone_id' => array_key_exists('zone_id', $data) ? $data['zone_id'] : $notification->zone_id,
            'image' => $image,
            'status' => array_key_exists('status', $data) ? (bool) $data['status'] : $notification->status,
        ]);

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'message' => 'Push notification updated successfully.',
                'notification' => $notification->fresh(),
            ]);
        }

        return back()->with('success', 'Push notification updated successfully.');
    }

    public function status(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $notification = Notification::query()->findOrFail($id);
        $data = $request->validate(['status' => ['nullable', 'boolean']]);

        $notification->status = array_key_exists('status', $data) ? (bool) $data['status'] : ! $notification->status;
        $notification->save();

        if ($this->wantsRawJson($request)) {
            return response()->json(['ok' => true, 'status' => (bool) $notification->status]);
        }

        return back()->with('success', 'Notification status updated.');
    }

    public function destroy(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $notification = Notification::query()->findOrFail($id);
        $notification->delete();

        if ($this->wantsRawJson($request)) {
            return response()->json(['ok' => true, 'message' => 'Notification deleted.']);
        }

        return back()->with('success', 'Notification deleted.');
    }

    public function export(Request $request, string $type)
    {
        $target = trim((string) $request->query('target', $request->query('tergat', '')));

        $rows = Notification::query()
            ->when($target !== '' && $target !== 'all', fn ($q) => $q->where('tergat', $target))
            ->orderByDesc('id')
            ->get()
            ->map(fn (Notification $n) => [
                'ID' => $n->id,
                'Title' => $n->title,
                'Description' => $n->description,
                'Target' => $n->tergat,
                'Zone ID' => $n->zone_id ?? 'All',
                'Status' => $n->status ? 'Active' : 'Inactive',
                'Created At' => $n->created_at?->toDateTimeString(),
            ]);

        $ext = $type === 'csv' ? 'csv' : 'xlsx';

        return (new FastExcel($rows))->download("notifications.{$ext}");
    }

    private function wantsRawJson(Request $request): bool
    {
        return $request->expectsJson() && ! $request->header('X-Inertia');
    }
}
