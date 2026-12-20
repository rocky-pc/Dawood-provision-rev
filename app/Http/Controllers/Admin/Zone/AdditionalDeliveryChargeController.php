<?php

namespace App\Http\Controllers\Admin\Zone;

use App\Http\Controllers\Controller;
use App\Models\AdditionalDeliveryCharge;
use App\Models\DMVehicle;
use App\Models\Module;
use App\Models\Zone;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

class AdditionalDeliveryChargeController extends Controller
{
    public function index(Request $request): Response
    {
        $admin = Auth::guard('admin')->user();
        $zoneId = $request->query('zone_id') ? (int) $request->query('zone_id') : null;
        $scopedZoneId = $admin?->zone_id ? (int) $admin->zone_id : $zoneId;

        $charges = AdditionalDeliveryCharge::query()
            ->when($scopedZoneId, fn ($q, $z) => $q->where('zone_id', $z))
            ->orderByDesc('id')
            ->paginate(20)
            ->withQueryString();

        $zonesById = Zone::query()->get(['id', 'name'])->keyBy('id');
        $modulesById = Module::query()->get(['id', 'module_name', 'module_type'])->keyBy('id');
        $vehiclesById = DMVehicle::query()->get(['id', 'type', 'name'])->keyBy('id');

        $chargeIds = $charges->getCollection()->pluck('id')->all();
        $modPivots = $chargeIds === []
            ? collect()
            : DB::table('additional_delivery_charge_module')
                ->whereIn('additional_delivery_charge_id', $chargeIds)
                ->get()
                ->groupBy('additional_delivery_charge_id');

        $vehPivots = $chargeIds === []
            ? collect()
            : DB::table('additional_delivery_charge_vehicle')
                ->whereIn('additional_delivery_charge_id', $chargeIds)
                ->get()
                ->groupBy('additional_delivery_charge_id');

        $charges->through(function (AdditionalDeliveryCharge $charge) use ($zonesById, $modulesById, $vehiclesById, $modPivots, $vehPivots) {
            $zone = $zonesById->get($charge->zone_id);
            $mods = collect($modPivots->get($charge->id, []))
                ->map(fn ($row) => $modulesById->get((int) $row->module_id))
                ->filter()
                ->values();
            $vehs = collect($vehPivots->get($charge->id, []))
                ->map(fn ($row) => $vehiclesById->get((int) $row->d_m_vehicle_id))
                ->filter()
                ->values();

            $charge->setAttribute('zone', $zone ? ['id' => $zone->id, 'name' => $zone->name] : null);
            $charge->setAttribute('modules', $mods);
            $charge->setAttribute('vehicles', $vehs);

            return $charge;
        });

        return Inertia::render('Logistics/AdditionalCharges', [
            'charges' => $charges,
            'zones' => Zone::query()
                ->when($admin && $admin->zone_id !== null, fn ($q) => $q->whereKey($admin->zone_id))
                ->orderBy('name')
                ->get(['id', 'name']),
            'modules' => $modulesById->values(),
            'vehicles' => $vehiclesById->values(),
        ]);
    }

    public function store(Request $request): RedirectResponse|JsonResponse
    {
        $data = $this->validatePayload($request);
        $moduleIds = array_values(array_unique(array_map('intval', $data['module_ids'])));
        $vehicleIds = array_values(array_unique(array_map('intval', (array) ($data['vehicle_ids'] ?? []))));
        $this->guardUniqueZoneModule((int) $data['zone_id'], $moduleIds);

        $charge = DB::transaction(function () use ($data, $moduleIds, $vehicleIds) {
            $charge = AdditionalDeliveryCharge::query()->create([
                'zone_id' => (int) $data['zone_id'],
                'express_extra_charge' => isset($data['express_extra_charge']) ? (float) $data['express_extra_charge'] : null,
                'express_reduce_delivery_time' => isset($data['express_reduce_delivery_time']) ? (int) $data['express_reduce_delivery_time'] : null,
                'delay_reduce_charge' => isset($data['delay_reduce_charge']) ? (float) $data['delay_reduce_charge'] : null,
                'delay_add_delivery_time' => isset($data['delay_add_delivery_time']) ? (int) $data['delay_add_delivery_time'] : null,
                'status' => array_key_exists('status', $data) ? (bool) $data['status'] : true,
            ]);

            $this->syncPivots($charge->id, $moduleIds, $vehicleIds);

            return $charge;
        });

        if ($this->wantsRawJson($request)) {
            return response()->json(['message' => 'Additional charge created.', 'charge' => $charge], 201);
        }

        return back()->with('success', 'Additional delivery charge created successfully.');
    }

    public function update(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $charge = AdditionalDeliveryCharge::query()->findOrFail($id);
        $data = $this->validatePayload($request);
        $moduleIds = array_values(array_unique(array_map('intval', $data['module_ids'])));
        $vehicleIds = array_values(array_unique(array_map('intval', (array) ($data['vehicle_ids'] ?? []))));
        $this->guardUniqueZoneModule((int) $data['zone_id'], $moduleIds, $charge->id);

        DB::transaction(function () use ($charge, $data, $moduleIds, $vehicleIds) {
            $charge->update([
                'zone_id' => (int) $data['zone_id'],
                'express_extra_charge' => isset($data['express_extra_charge']) ? (float) $data['express_extra_charge'] : null,
                'express_reduce_delivery_time' => isset($data['express_reduce_delivery_time']) ? (int) $data['express_reduce_delivery_time'] : null,
                'delay_reduce_charge' => isset($data['delay_reduce_charge']) ? (float) $data['delay_reduce_charge'] : null,
                'delay_add_delivery_time' => isset($data['delay_add_delivery_time']) ? (int) $data['delay_add_delivery_time'] : null,
                'status' => array_key_exists('status', $data) ? (bool) $data['status'] : $charge->status,
            ]);

            $this->syncPivots($charge->id, $moduleIds, $vehicleIds);
        });

        if ($this->wantsRawJson($request)) {
            return response()->json(['message' => 'Additional charge updated.', 'charge' => $charge->fresh()]);
        }

        return back()->with('success', 'Additional delivery charge updated successfully.');
    }

    public function status(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $charge = AdditionalDeliveryCharge::query()->findOrFail($id);
        $charge->status = $request->has('status')
            ? $request->boolean('status')
            : ! (bool) $charge->status;
        $charge->save();

        if ($this->wantsRawJson($request)) {
            return response()->json(['ok' => true, 'status' => (bool) $charge->status]);
        }

        return back()->with('success', 'Additional delivery charge status updated.');
    }

    public function destroy(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $charge = AdditionalDeliveryCharge::query()->findOrFail($id);

        DB::transaction(function () use ($charge) {
            DB::table('additional_delivery_charge_module')->where('additional_delivery_charge_id', $charge->id)->delete();
            DB::table('additional_delivery_charge_vehicle')->where('additional_delivery_charge_id', $charge->id)->delete();
            $charge->delete();
        });

        if ($this->wantsRawJson($request)) {
            return response()->json(['message' => 'Additional charge deleted.']);
        }

        return back()->with('success', 'Additional delivery charge deleted.');
    }

    private function validatePayload(Request $request): array
    {
        return $request->validate([
            'zone_id' => ['required', 'integer', 'exists:zones,id'],
            'module_ids' => ['required', 'array', 'min:1'],
            'module_ids.*' => ['integer', 'exists:modules,id'],
            'vehicle_ids' => ['nullable', 'array'],
            'vehicle_ids.*' => ['integer', 'exists:d_m_vehicles,id'],
            'express_extra_charge' => ['nullable', 'numeric', 'min:0'],
            'express_reduce_delivery_time' => ['nullable', 'integer', 'min:0'],
            'delay_reduce_charge' => ['nullable', 'numeric', 'min:0'],
            'delay_add_delivery_time' => ['nullable', 'integer', 'min:0'],
            'status' => ['nullable', 'boolean'],
        ]);
    }

    private function guardUniqueZoneModule(int $zoneId, array $moduleIds, ?int $exceptId = null): void
    {
        $clash = DB::table('additional_delivery_charge_module')
            ->join('additional_delivery_charges', 'additional_delivery_charges.id', '=', 'additional_delivery_charge_module.additional_delivery_charge_id')
            ->where('additional_delivery_charges.zone_id', $zoneId)
            ->when($exceptId !== null, fn ($q) => $q->where('additional_delivery_charges.id', '!=', $exceptId))
            ->whereIn('additional_delivery_charge_module.module_id', $moduleIds)
            ->exists();

        if ($clash) {
            throw ValidationException::withMessages([
                'module_ids' => ['An additional delivery charge already exists for one or more selected modules in this zone.'],
            ]);
        }
    }

    private function syncPivots(int $chargeId, array $moduleIds, array $vehicleIds): void
    {
        $now = now();

        DB::table('additional_delivery_charge_module')->where('additional_delivery_charge_id', $chargeId)->delete();
        if ($moduleIds !== []) {
            DB::table('additional_delivery_charge_module')->insert(
                array_map(fn (int $moduleId) => [
                    'additional_delivery_charge_id' => $chargeId,
                    'module_id' => $moduleId,
                    'created_at' => $now,
                    'updated_at' => $now,
                ], $moduleIds)
            );
        }

        DB::table('additional_delivery_charge_vehicle')->where('additional_delivery_charge_id', $chargeId)->delete();
        if ($vehicleIds !== []) {
            DB::table('additional_delivery_charge_vehicle')->insert(
                array_map(fn (int $vehicleId) => [
                    'additional_delivery_charge_id' => $chargeId,
                    'd_m_vehicle_id' => $vehicleId,
                    'created_at' => $now,
                    'updated_at' => $now,
                ], $vehicleIds)
            );
        }
    }

    private function wantsRawJson(Request $request): bool
    {
        return $request->expectsJson() && ! $request->header('X-Inertia');
    }
}
