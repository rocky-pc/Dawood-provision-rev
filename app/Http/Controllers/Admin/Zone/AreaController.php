<?php

namespace App\Http\Controllers\Admin\Zone;

use App\Http\Controllers\Controller;
use App\Models\Area;
use App\Models\Zone;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;
use Rap2hpoutre\FastExcel\FastExcel;

class AreaController extends Controller
{
    public function index(Request $request): Response
    {
        $search = trim((string) $request->query('search', ''));
        $zoneId = $request->query('zone_id') ? (int) $request->query('zone_id') : null;
        $admin = Auth::guard('admin')->user();
        $scopedZoneId = $admin?->zone_id ? (int) $admin->zone_id : $zoneId;

        $areas = Area::query()
            ->with('zone:id,name')
            ->when($scopedZoneId, fn ($q, $z) => $q->where('zone_id', $z))
            ->when($search !== '', function ($q) use ($search) {
                $q->where(function ($sub) use ($search) {
                    $sub->where('name', 'like', "%{$search}%")
                        ->orWhere('display_name', 'like', "%{$search}%");
                });
            })
            ->orderBy('name')
            ->paginate(20)
            ->withQueryString();

        $zones = Zone::query()
            ->when($admin && $admin->zone_id !== null, fn ($q) => $q->whereKey($admin->zone_id))
            ->orderBy('name')
            ->get(['id', 'name']);

        return Inertia::render('Logistics/Areas', [
            'areas' => $areas,
            'zones' => $zones,
            'filters' => [
                'search' => $search,
                'zone_id' => $zoneId,
            ],
        ]);
    }

    public function store(Request $request): RedirectResponse|JsonResponse
    {
        $data = $request->validate([
            'zone_id' => ['required', 'integer', 'exists:zones,id'],
            'name' => [
                'required',
                'string',
                'max:255',
                Rule::unique('areas', 'name')->where('zone_id', $request->input('zone_id')),
            ],
            'display_name' => ['nullable', 'string', 'max:255'],
            'status' => ['nullable', 'boolean'],
        ]);

        $area = Area::query()->create([
            'zone_id' => (int) $data['zone_id'],
            'name' => trim($data['name']),
            'display_name' => isset($data['display_name']) && trim($data['display_name']) !== ''
                ? trim($data['display_name'])
                : trim($data['name']),
            'status' => array_key_exists('status', $data) ? (bool) $data['status'] : true,
        ]);

        if ($this->wantsRawJson($request)) {
            return response()->json(['message' => 'Area created.', 'area' => $area], 201);
        }

        return back()->with('success', 'Area created successfully.');
    }

    public function update(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $area = Area::query()->findOrFail($id);

        $data = $request->validate([
            'zone_id' => ['required', 'integer', 'exists:zones,id'],
            'name' => [
                'required',
                'string',
                'max:255',
                Rule::unique('areas', 'name')->where('zone_id', $request->input('zone_id'))->ignore($area->id),
            ],
            'display_name' => ['nullable', 'string', 'max:255'],
            'status' => ['nullable', 'boolean'],
        ]);

        $area->update([
            'zone_id' => (int) $data['zone_id'],
            'name' => trim($data['name']),
            'display_name' => isset($data['display_name']) && trim($data['display_name']) !== ''
                ? trim($data['display_name'])
                : trim($data['name']),
            'status' => array_key_exists('status', $data) ? (bool) $data['status'] : $area->status,
        ]);

        if ($this->wantsRawJson($request)) {
            return response()->json(['message' => 'Area updated.', 'area' => $area]);
        }

        return back()->with('success', 'Area updated successfully.');
    }

    public function status(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $area = Area::query()->findOrFail($id);
        $area->status = $request->has('status')
            ? $request->boolean('status')
            : ! (bool) $area->status;
        $area->save();

        if ($this->wantsRawJson($request)) {
            return response()->json(['ok' => true, 'status' => (bool) $area->status]);
        }

        return back()->with('success', 'Area status updated.');
    }

    public function destroy(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $area = Area::query()->findOrFail($id);
        $area->delete();

        if ($this->wantsRawJson($request)) {
            return response()->json(['message' => 'Area deleted.']);
        }

        return back()->with('success', 'Area deleted.');
    }

    public function export(Request $request, string $type)
    {
        $zoneId = $request->query('zone_id');
        $search = trim((string) $request->query('search', ''));

        $rows = Area::query()
            ->with('zone:id,name')
            ->when($zoneId && $zoneId !== 'all', fn ($q) => $q->where('zone_id', (int) $zoneId))
            ->when($search !== '', fn ($q) => $q->where('name', 'like', "%{$search}%"))
            ->orderBy('name')
            ->get()
            ->map(fn (Area $a) => [
                'ID' => $a->id,
                'Area' => $a->name,
                'Display Name' => $a->display_name ?? $a->name,
                'Zone' => $a->zone?->name ?? '',
                'Status' => $a->status ? 'Active' : 'Inactive',
            ]);

        $ext = $type === 'csv' ? 'csv' : 'xlsx';

        return (new FastExcel($rows))->download("areas.{$ext}");
    }

    private function wantsRawJson(Request $request): bool
    {
        return $request->expectsJson() && ! $request->header('X-Inertia');
    }
}
