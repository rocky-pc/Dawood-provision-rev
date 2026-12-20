<?php

namespace App\Http\Controllers\Admin\Zone;

use App\Http\Controllers\Controller;
use App\Models\FreeDelivery;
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

class FreeDeliveryController extends Controller
{
    public function index(Request $request): Response
    {
        $admin = Auth::guard('admin')->user();
        $zoneId = $request->query('zone_id') ? (int) $request->query('zone_id') : null;
        $scopedZoneId = $admin?->zone_id ? (int) $admin->zone_id : $zoneId;

        $rules = FreeDelivery::query()
            ->when($scopedZoneId, fn ($q, $z) => $q->where('zone_id', $z))
            ->orderByDesc('id')
            ->paginate(20)
            ->withQueryString();

        $zonesById = Zone::query()->get(['id', 'name'])->keyBy('id');
        $modulesById = Module::query()->get(['id', 'module_name', 'module_type'])->keyBy('id');

        $ruleIds = $rules->getCollection()->pluck('id')->all();
        $pivots = $ruleIds === []
            ? collect()
            : DB::table('free_delivery_module')
                ->whereIn('free_delivery_id', $ruleIds)
                ->get()
                ->groupBy('free_delivery_id');

        $rules->through(function (FreeDelivery $rule) use ($zonesById, $modulesById, $pivots) {
            $zone = $zonesById->get($rule->zone_id);
            $mods = collect($pivots->get($rule->id, []))
                ->map(fn ($row) => $modulesById->get((int) $row->module_id))
                ->filter()
                ->values();

            $rule->setAttribute('zone', $zone ? ['id' => $zone->id, 'name' => $zone->name] : null);
            $rule->setAttribute('modules', $mods);

            return $rule;
        });

        return Inertia::render('Logistics/FreeDelivery', [
            'rules' => $rules,
            'zones' => Zone::query()
                ->when($admin && $admin->zone_id !== null, fn ($q) => $q->whereKey($admin->zone_id))
                ->orderBy('name')
                ->get(['id', 'name']),
            'modules' => $modulesById->values(),
        ]);
    }

    public function store(Request $request): RedirectResponse|JsonResponse
    {
        $data = $this->validatePayload($request);
        $moduleIds = array_values(array_unique(array_map('intval', $data['module_ids'])));
        $this->guardUniqueZoneModule((int) $data['zone_id'], $moduleIds);

        $rule = DB::transaction(function () use ($data, $moduleIds) {
            $rule = FreeDelivery::query()->create([
                'zone_id' => (int) $data['zone_id'],
                'type' => $data['type'],
                'minimum_order_amount' => $data['type'] === 'specific_criteria'
                    ? (isset($data['minimum_order_amount']) ? (float) $data['minimum_order_amount'] : null)
                    : null,
                'status' => array_key_exists('status', $data) ? (bool) $data['status'] : true,
            ]);

            $this->syncModules($rule->id, $moduleIds);

            return $rule;
        });

        if ($this->wantsRawJson($request)) {
            return response()->json(['message' => 'Free delivery rule created.', 'rule' => $rule], 201);
        }

        return back()->with('success', 'Free delivery rule created successfully.');
    }

    public function update(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $rule = FreeDelivery::query()->findOrFail($id);
        $data = $this->validatePayload($request);
        $moduleIds = array_values(array_unique(array_map('intval', $data['module_ids'])));
        $this->guardUniqueZoneModule((int) $data['zone_id'], $moduleIds, $rule->id);

        DB::transaction(function () use ($rule, $data, $moduleIds) {
            $rule->update([
                'zone_id' => (int) $data['zone_id'],
                'type' => $data['type'],
                'minimum_order_amount' => $data['type'] === 'specific_criteria'
                    ? (isset($data['minimum_order_amount']) ? (float) $data['minimum_order_amount'] : null)
                    : null,
                'status' => array_key_exists('status', $data) ? (bool) $data['status'] : $rule->status,
            ]);

            $this->syncModules($rule->id, $moduleIds);
        });

        if ($this->wantsRawJson($request)) {
            return response()->json(['message' => 'Free delivery rule updated.', 'rule' => $rule->fresh()]);
        }

        return back()->with('success', 'Free delivery rule updated successfully.');
    }

    public function status(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $rule = FreeDelivery::query()->findOrFail($id);
        $rule->status = $request->has('status')
            ? $request->boolean('status')
            : ! (bool) $rule->status;
        $rule->save();

        if ($this->wantsRawJson($request)) {
            return response()->json(['ok' => true, 'status' => (bool) $rule->status]);
        }

        return back()->with('success', 'Free delivery status updated.');
    }

    public function destroy(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $rule = FreeDelivery::query()->findOrFail($id);

        DB::transaction(function () use ($rule) {
            DB::table('free_delivery_module')->where('free_delivery_id', $rule->id)->delete();
            $rule->delete();
        });

        if ($this->wantsRawJson($request)) {
            return response()->json(['message' => 'Free delivery rule deleted.']);
        }

        return back()->with('success', 'Free delivery rule deleted.');
    }

    private function validatePayload(Request $request): array
    {
        return $request->validate([
            'zone_id' => ['required', 'integer', 'exists:zones,id'],
            'module_ids' => ['required', 'array', 'min:1'],
            'module_ids.*' => ['integer', 'exists:modules,id'],
            'type' => ['required', 'in:all_store,specific_criteria'],
            'minimum_order_amount' => ['nullable', 'numeric', 'min:0'],
            'status' => ['nullable', 'boolean'],
        ]);
    }

    private function guardUniqueZoneModule(int $zoneId, array $moduleIds, ?int $exceptId = null): void
    {
        $clash = DB::table('free_delivery_module')
            ->join('free_deliveries', 'free_deliveries.id', '=', 'free_delivery_module.free_delivery_id')
            ->where('free_deliveries.zone_id', $zoneId)
            ->when($exceptId !== null, fn ($q) => $q->where('free_deliveries.id', '!=', $exceptId))
            ->whereIn('free_delivery_module.module_id', $moduleIds)
            ->exists();

        if ($clash) {
            throw ValidationException::withMessages([
                'module_ids' => ['A free delivery rule already exists for one or more selected modules in this zone.'],
            ]);
        }
    }

    private function syncModules(int $freeDeliveryId, array $moduleIds): void
    {
        DB::table('free_delivery_module')->where('free_delivery_id', $freeDeliveryId)->delete();

        $now = now();
        $rows = array_map(fn (int $moduleId) => [
            'free_delivery_id' => $freeDeliveryId,
            'module_id' => $moduleId,
            'created_at' => $now,
            'updated_at' => $now,
        ], $moduleIds);

        if ($rows !== []) {
            DB::table('free_delivery_module')->insert($rows);
        }
    }

    private function wantsRawJson(Request $request): bool
    {
        return $request->expectsJson() && ! $request->header('X-Inertia');
    }
}
