<?php

namespace App\Http\Controllers\Admin\Zone;

use App\Http\Controllers\Controller;
use App\Models\EtaConfiguration;
use App\Models\Module;
use App\Models\Zone;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class EtaConfigurationController extends Controller
{
    public function index(Request $request): Response
    {
        $admin = Auth::guard('admin')->user();
        $zoneId = $request->query('zone_id') ? (int) $request->query('zone_id') : null;
        $scopedZoneId = $admin?->zone_id ? (int) $admin->zone_id : $zoneId;

        $configs = EtaConfiguration::query()
            ->with(['zone:id,name', 'modules:id,module_name,module_type'])
            ->when($scopedZoneId, fn ($q, $z) => $q->where('zone_id', $z))
            ->orderByDesc('id')
            ->paginate(20)
            ->withQueryString();

        return Inertia::render('Logistics/EtaConfigs', [
            'configs' => $configs,
            'zones' => Zone::query()
                ->when($admin && $admin->zone_id !== null, fn ($q) => $q->whereKey($admin->zone_id))
                ->orderBy('name')
                ->get(['id', 'name']),
            'modules' => Module::query()->orderBy('id')->get(['id', 'module_name', 'module_type', 'status']),
        ]);
    }

    public function store(Request $request): RedirectResponse|JsonResponse
    {
        $data = $this->validatePayload($request);

        $config = DB::transaction(function () use ($data) {
            $config = EtaConfiguration::query()->create([
                'name' => $data['name'] ?? null,
                'zone_id' => (int) $data['zone_id'],
                'calculation_method' => $data['calculation_method'],
                'minimum_delivery_time' => (int) $data['minimum_delivery_time'],
                'preparation_buffer' => (int) ($data['preparation_buffer'] ?? 0),
                'transit_buffer' => (int) ($data['transit_buffer'] ?? 0),
                'time_gap' => (int) ($data['time_gap'] ?? EtaConfiguration::DEFAULT_TIME_GAP),
                'parcel_minimum_delivery_time' => isset($data['parcel_minimum_delivery_time']) ? (int) $data['parcel_minimum_delivery_time'] : null,
                'parcel_transit_buffer' => isset($data['parcel_transit_buffer']) ? (int) $data['parcel_transit_buffer'] : null,
                'parcel_time_gap' => isset($data['parcel_time_gap']) ? (int) $data['parcel_time_gap'] : null,
                'status' => array_key_exists('status', $data) ? (bool) $data['status'] : true,
            ]);

            $config->modules()->sync(array_values(array_unique(array_map('intval', $data['module_ids']))));

            return $config->load(['zone:id,name', 'modules:id,module_name']);
        });

        if ($this->wantsRawJson($request)) {
            return response()->json(['message' => 'ETA configuration created.', 'config' => $config], 201);
        }

        return back()->with('success', 'ETA configuration created successfully.');
    }

    public function update(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $config = EtaConfiguration::query()->findOrFail($id);
        $data = $this->validatePayload($request);

        $config = DB::transaction(function () use ($config, $data) {
            $config->update([
                'name' => $data['name'] ?? $config->name,
                'zone_id' => (int) $data['zone_id'],
                'calculation_method' => $data['calculation_method'],
                'minimum_delivery_time' => (int) $data['minimum_delivery_time'],
                'preparation_buffer' => (int) ($data['preparation_buffer'] ?? 0),
                'transit_buffer' => (int) ($data['transit_buffer'] ?? 0),
                'time_gap' => (int) ($data['time_gap'] ?? EtaConfiguration::DEFAULT_TIME_GAP),
                'parcel_minimum_delivery_time' => isset($data['parcel_minimum_delivery_time']) ? (int) $data['parcel_minimum_delivery_time'] : null,
                'parcel_transit_buffer' => isset($data['parcel_transit_buffer']) ? (int) $data['parcel_transit_buffer'] : null,
                'parcel_time_gap' => isset($data['parcel_time_gap']) ? (int) $data['parcel_time_gap'] : null,
                'status' => array_key_exists('status', $data) ? (bool) $data['status'] : $config->status,
            ]);

            $config->modules()->sync(array_values(array_unique(array_map('intval', $data['module_ids']))));

            return $config->load(['zone:id,name', 'modules:id,module_name']);
        });

        if ($this->wantsRawJson($request)) {
            return response()->json(['message' => 'ETA configuration updated.', 'config' => $config]);
        }

        return back()->with('success', 'ETA configuration updated successfully.');
    }

    public function status(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $config = EtaConfiguration::query()->findOrFail($id);
        $config->status = $request->has('status')
            ? $request->boolean('status')
            : ! (bool) $config->status;
        $config->save();

        if ($this->wantsRawJson($request)) {
            return response()->json(['ok' => true, 'status' => (bool) $config->status]);
        }

        return back()->with('success', 'ETA configuration status updated.');
    }

    public function destroy(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $config = EtaConfiguration::query()->findOrFail($id);

        DB::transaction(function () use ($config) {
            $config->modules()->detach();
            $config->delete();
        });

        if ($this->wantsRawJson($request)) {
            return response()->json(['message' => 'ETA configuration deleted.']);
        }

        return back()->with('success', 'ETA configuration deleted.');
    }

    private function validatePayload(Request $request): array
    {
        return $request->validate([
            'name' => ['nullable', 'string', 'max:100'],
            'zone_id' => ['required', 'integer', 'exists:zones,id'],
            'module_ids' => ['required', 'array', 'min:1'],
            'module_ids.*' => ['integer', 'exists:modules,id'],
            'calculation_method' => ['required', Rule::in(EtaConfiguration::METHODS)],
            'minimum_delivery_time' => ['required', 'integer', 'min:0'],
            'preparation_buffer' => ['nullable', 'integer', 'min:0'],
            'transit_buffer' => ['nullable', 'integer', 'min:0'],
            'time_gap' => ['nullable', 'integer', 'min:0'],
            'parcel_minimum_delivery_time' => ['nullable', 'integer', 'min:0'],
            'parcel_transit_buffer' => ['nullable', 'integer', 'min:0'],
            'parcel_time_gap' => ['nullable', 'integer', 'min:0'],
            'status' => ['nullable', 'boolean'],
        ]);
    }

    private function wantsRawJson(Request $request): bool
    {
        return $request->expectsJson() && ! $request->header('X-Inertia');
    }
}
