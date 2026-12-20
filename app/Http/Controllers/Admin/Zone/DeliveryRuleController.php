<?php

namespace App\Http\Controllers\Admin\Zone;

use App\Http\Controllers\Controller;
use App\Models\Area;
use App\Models\DeliveryRule;
use App\Models\DeliveryRuleCharge;
use App\Models\DeliveryRuleDimensionCharge;
use App\Models\DeliveryRuleWeightCharge;
use App\Models\Dimension;
use App\Models\Module;
use App\Models\Weight;
use App\Models\ZipCode;
use App\Models\Zone;
use App\Services\Order\DeliveryChargeService;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

class DeliveryRuleController extends Controller
{
    public function __construct(private readonly DeliveryChargeService $deliveryChargeService)
    {
    }

    public function index(Request $request): Response
    {
        $search = trim((string) $request->query('search', ''));
        $zoneId = $request->query('zone_id') ? (int) $request->query('zone_id') : null;
        $moduleId = $request->query('module_id') ? (int) $request->query('module_id') : null;
        $admin = Auth::guard('admin')->user();
        $scopedZoneId = $admin?->zone_id ? (int) $admin->zone_id : $zoneId;

        $rules = DeliveryRule::query()
            ->with(['zone:id,name', 'modules:id,module_name,module_type', 'charges', 'weightCharges', 'dimensionCharges'])
            ->when($scopedZoneId, fn ($q, $z) => $q->where('zone_id', $z))
            ->when($moduleId, function ($q, $m) {
                $q->where(function ($sub) use ($m) {
                    $sub->whereHas('modules', fn ($mod) => $mod->where('modules.id', (int) $m))
                        ->orWhere('module_id', (int) $m);
                });
            })
            ->when($search !== '', fn ($q) => $q->where('name', 'like', "%{$search}%"))
            ->orderByDesc('id')
            ->paginate(20)
            ->withQueryString();

        return Inertia::render('Logistics/DeliveryRules', [
            'rules' => $rules,
            'zones' => Zone::query()
                ->when($admin && $admin->zone_id !== null, fn ($q) => $q->whereKey($admin->zone_id))
                ->orderBy('name')
                ->get(['id', 'name']),
            'modules' => Module::query()->orderBy('id')->get(['id', 'module_name', 'module_type', 'status']),
            'areas' => Area::query()->where('status', 1)->orderBy('name')->get(['id', 'zone_id', 'name', 'display_name']),
            'zipCodes' => ZipCode::query()->where('status', 1)->orderBy('zip_code')->get(['id', 'zone_id', 'zip_code']),
            'weights' => Weight::query()->where('status', 1)->orderBy('from_weight')->get(['id', 'name', 'from_weight', 'to_weight']),
            'dimensions' => Dimension::query()->where('status', 1)->orderBy('id')->get(['id', 'name', 'max_length', 'max_width', 'max_height']),
            'filters' => [
                'search' => $search,
                'zone_id' => $zoneId,
                'module_id' => $moduleId,
            ],
        ]);
    }

    public function store(Request $request): RedirectResponse|JsonResponse
    {
        $data = $this->validatePayload($request);
        $moduleIds = $this->extractModuleIds($data);

        $rule = DB::transaction(function () use ($data, $moduleIds) {
            $status = array_key_exists('status', $data) ? (bool) $data['status'] : true;

            $rule = DeliveryRule::query()->create([
                'zone_id' => (int) $data['zone_id'],
                'module_id' => $moduleIds[0] ?? null,
                'name' => trim($data['name']),
                'pricing_method' => $data['pricing_method'],
                'minimum_delivery_charge' => (float) $data['minimum_delivery_charge'],
                'per_km_charge' => $data['pricing_method'] === DeliveryRule::METHOD_DISTANCE
                    ? (float) ($data['per_km_charge'] ?? 0)
                    : null,
                'maximum_delivery_charge' => $data['pricing_method'] === DeliveryRule::METHOD_DISTANCE
                    ? (isset($data['maximum_delivery_charge']) ? (float) $data['maximum_delivery_charge'] : null)
                    : null,
                'fixed_charge' => $data['pricing_method'] === DeliveryRule::METHOD_FIXED
                    ? (float) ($data['fixed_charge'] ?? 0)
                    : null,
                'status' => $status,
                'weight_charge_status' => ! empty($data['weight_charge_status']),
                'dimension_charge_status' => ! empty($data['dimension_charge_status']),
            ]);

            $rule->modules()->sync($moduleIds);
            $this->syncCharges($rule, $data);

            if ($status) {
                $this->deactivateSiblings($rule, $moduleIds);
            }

            return $rule->load(['modules:id,module_name', 'charges', 'weightCharges', 'dimensionCharges']);
        });

        if ($this->wantsRawJson($request)) {
            return response()->json(['message' => 'Delivery rule created.', 'rule' => $rule], 201);
        }

        return back()->with('success', 'Delivery rule created successfully.');
    }

    public function update(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $rule = DeliveryRule::query()->findOrFail($id);
        $data = $this->validatePayload($request);
        $moduleIds = $this->extractModuleIds($data);

        $rule = DB::transaction(function () use ($rule, $data, $moduleIds) {
            $status = array_key_exists('status', $data) ? (bool) $data['status'] : (bool) $rule->status;

            $rule->update([
                'zone_id' => (int) $data['zone_id'],
                'module_id' => $moduleIds[0] ?? null,
                'name' => trim($data['name']),
                'pricing_method' => $data['pricing_method'],
                'minimum_delivery_charge' => (float) $data['minimum_delivery_charge'],
                'per_km_charge' => $data['pricing_method'] === DeliveryRule::METHOD_DISTANCE
                    ? (float) ($data['per_km_charge'] ?? 0)
                    : null,
                'maximum_delivery_charge' => $data['pricing_method'] === DeliveryRule::METHOD_DISTANCE
                    ? (isset($data['maximum_delivery_charge']) ? (float) $data['maximum_delivery_charge'] : null)
                    : null,
                'fixed_charge' => $data['pricing_method'] === DeliveryRule::METHOD_FIXED
                    ? (float) ($data['fixed_charge'] ?? 0)
                    : null,
                'status' => $status,
                'weight_charge_status' => ! empty($data['weight_charge_status']),
                'dimension_charge_status' => ! empty($data['dimension_charge_status']),
            ]);

            $rule->modules()->sync($moduleIds);
            $this->syncCharges($rule, $data);

            if ($status) {
                $this->deactivateSiblings($rule, $moduleIds);
            }

            return $rule->load(['modules:id,module_name', 'charges', 'weightCharges', 'dimensionCharges']);
        });

        if ($this->wantsRawJson($request)) {
            return response()->json(['message' => 'Delivery rule updated.', 'rule' => $rule]);
        }

        return back()->with('success', 'Delivery rule updated successfully.');
    }

    public function status(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $rule = DeliveryRule::query()->with('modules:id')->findOrFail($id);
        $target = $request->has('status')
            ? $request->boolean('status')
            : ! (bool) $rule->status;

        DB::transaction(function () use ($rule, $target) {
            $rule->status = $target;
            $rule->save();

            if ($target) {
                $moduleIds = $rule->modules->pluck('id')->all();
                if ($rule->module_id && ! in_array($rule->module_id, $moduleIds, true)) {
                    $moduleIds[] = $rule->module_id;
                }
                $this->deactivateSiblings($rule, $moduleIds);
            }
        });

        if ($this->wantsRawJson($request)) {
            return response()->json(['ok' => true, 'status' => (bool) $rule->status]);
        }

        return back()->with('success', 'Delivery rule status updated.');
    }

    public function destroy(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $rule = DeliveryRule::query()->findOrFail($id);

        DB::transaction(function () use ($rule) {
            $rule->charges()->delete();
            $rule->weightCharges()->delete();
            $rule->dimensionCharges()->delete();
            $rule->modules()->detach();
            $rule->delete();
        });

        if ($this->wantsRawJson($request)) {
            return response()->json(['message' => 'Delivery rule deleted.']);
        }

        return back()->with('success', 'Delivery rule deleted.');
    }

    public function quote(Request $request): JsonResponse
    {
        $data = $request->validate([
            'zone_id' => ['required', 'integer', 'exists:zones,id'],
            'module_id' => ['required', 'integer', 'exists:modules,id'],
            'store_id' => ['nullable', 'integer', 'exists:stores,id'],
            'order_type' => ['nullable', 'in:delivery,parcel,take_away'],
            'distance' => ['nullable', 'numeric', 'min:0'],
            'distance_km' => ['nullable', 'numeric', 'min:0'],
            'area_id' => ['nullable', 'integer'],
            'zip_code_id' => ['nullable', 'integer'],
            'weight_id' => ['nullable', 'integer'],
            'dimension_id' => ['nullable', 'integer'],
            'parcel_category_id' => ['nullable', 'integer'],
            'order_amount' => ['nullable', 'numeric', 'min:0'],
            'delivery_type' => ['nullable', 'in:standard,express,slightly_delay'],
            'coupon_code' => ['nullable', 'string', 'max:100'],
            'schedule_at' => ['nullable', 'date'],
        ]);

        return response()->json($this->deliveryChargeService->quote($data));
    }

    private function validatePayload(Request $request): array
    {
        $data = $request->validate([
            'zone_id' => ['required', 'integer', 'exists:zones,id'],
            'module_id' => ['nullable', 'integer', 'exists:modules,id'],
            'module_ids' => ['nullable', 'array'],
            'module_ids.*' => ['integer', 'exists:modules,id'],
            'name' => ['required', 'string', 'max:255'],
            'pricing_method' => ['required', Rule::in(DeliveryRule::PRICING_METHODS)],
            'minimum_delivery_charge' => ['required', 'numeric', 'min:0'],
            'per_km_charge' => ['nullable', 'numeric', 'min:0'],
            'maximum_delivery_charge' => ['nullable', 'numeric', 'min:0'],
            'fixed_charge' => ['nullable', 'numeric', 'min:0'],
            'status' => ['nullable', 'boolean'],
            'weight_charge_status' => ['nullable', 'boolean'],
            'dimension_charge_status' => ['nullable', 'boolean'],
            'charges' => ['nullable', 'array'],
            'weight_charges' => ['nullable', 'array'],
            'dimension_charges' => ['nullable', 'array'],
        ]);

        if ($this->extractModuleIds($data) === []) {
            throw ValidationException::withMessages([
                'module_ids' => ['Select at least one business module for this delivery rule.'],
            ]);
        }

        if (
            $data['pricing_method'] === DeliveryRule::METHOD_DISTANCE
            && isset($data['maximum_delivery_charge'])
            && (float) $data['maximum_delivery_charge'] > 0
            && (float) $data['maximum_delivery_charge'] < (float) $data['minimum_delivery_charge']
        ) {
            throw ValidationException::withMessages([
                'maximum_delivery_charge' => ['Maximum delivery charge must be greater than or equal to minimum delivery charge.'],
            ]);
        }

        return $data;
    }

    /**
     * @return array<int, int>
     */
    private function extractModuleIds(array $data): array
    {
        $ids = array_map('intval', (array) ($data['module_ids'] ?? []));
        if (! empty($data['module_id'])) {
            $ids[] = (int) $data['module_id'];
        }

        return array_values(array_unique(array_filter($ids)));
    }

    private function syncCharges(DeliveryRule $rule, array $data): void
    {
        $rule->charges()->delete();
        if (in_array($rule->pricing_method, DeliveryRule::COVERAGE_METHODS, true)) {
            foreach ((array) ($data['charges'] ?? []) as $row) {
                if (! is_array($row)) {
                    continue;
                }
                $areaId = $rule->pricing_method === DeliveryRule::METHOD_AREA ? ($row['area_id'] ?? null) : null;
                $zipId = $rule->pricing_method === DeliveryRule::METHOD_ZIP ? ($row['zip_code_id'] ?? null) : null;
                if (! $areaId && ! $zipId) {
                    continue;
                }
                DeliveryRuleCharge::query()->create([
                    'delivery_rule_id' => $rule->id,
                    'area_id' => $areaId ? (int) $areaId : null,
                    'zip_code_id' => $zipId ? (int) $zipId : null,
                    'charge' => max(0.0, (float) ($row['charge'] ?? 0)),
                ]);
            }
        }

        $rule->weightCharges()->delete();
        if ($rule->weight_charge_status) {
            foreach ((array) ($data['weight_charges'] ?? []) as $key => $row) {
                $weightId = is_array($row) ? ($row['weight_id'] ?? $key) : $key;
                $charge = is_array($row) ? ($row['charge'] ?? 0) : $row;
                if (! is_numeric($weightId) || (int) $weightId <= 0) {
                    continue;
                }
                DeliveryRuleWeightCharge::query()->create([
                    'delivery_rule_id' => $rule->id,
                    'weight_id' => (int) $weightId,
                    'charge' => max(0.0, (float) $charge),
                ]);
            }
        }

        $rule->dimensionCharges()->delete();
        if ($rule->dimension_charge_status) {
            foreach ((array) ($data['dimension_charges'] ?? []) as $key => $row) {
                $dimensionId = is_array($row) ? ($row['dimension_id'] ?? $key) : $key;
                $charge = is_array($row) ? ($row['charge'] ?? 0) : $row;
                if (! is_numeric($dimensionId) || (int) $dimensionId <= 0) {
                    continue;
                }
                DeliveryRuleDimensionCharge::query()->create([
                    'delivery_rule_id' => $rule->id,
                    'dimension_id' => (int) $dimensionId,
                    'charge' => max(0.0, (float) $charge),
                ]);
            }
        }
    }

    private function deactivateSiblings(DeliveryRule $rule, array $moduleIds): void
    {
        if ($moduleIds === []) {
            return;
        }

        DeliveryRule::query()
            ->where('zone_id', $rule->zone_id)
            ->whereKeyNot($rule->id)
            ->where('status', 1)
            ->where(function (Builder $q) use ($moduleIds) {
                $q->whereHas('modules', fn (Builder $m) => $m->whereIn('modules.id', $moduleIds))
                    ->orWhereIn('module_id', $moduleIds);
            })
            ->update(['status' => false]);
    }

    private function wantsRawJson(Request $request): bool
    {
        return $request->expectsJson() && ! $request->header('X-Inertia');
    }
}
