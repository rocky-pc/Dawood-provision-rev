<?php

namespace App\Http\Controllers\Admin\Zone;

use App\Http\Controllers\Controller;
use App\Models\BusinessSetting;
use App\Models\Module;
use App\Models\Zone;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;
use Rap2hpoutre\FastExcel\FastExcel;

class ZoneController extends Controller
{
    public function index(Request $request): Response
    {
        $search = trim((string) $request->query('search', ''));
        $admin = Auth::guard('admin')->user();

        $query = Zone::query()
            ->when($admin && $admin->zone_id !== null, fn ($q) => $q->whereKey($admin->zone_id))
            ->when($search !== '', function ($q) use ($search) {
                $q->where(function ($sub) use ($search) {
                    $sub->where('name', 'like', "%{$search}%")
                        ->orWhere('display_name', 'like', "%{$search}%");
                });
            })
            ->with(['modules'])
            ->withCount(['stores', 'deliverymen', 'areas', 'zipCodes'])
            ->orderByDesc('id');

        $this->selectGeoJsonColumn($query);

        $zones = $query->paginate(15)->withQueryString();

        $zones->through(function (Zone $zone) {
            $complete = $zone->completeModuleIds();
            $incomplete = $zone->incompleteModuleIds();
            $gaps = $zone->readinessGaps();
            $geojson = $this->extractGeoJson($zone);

            $zone->setAttribute('geojson', $geojson);
            $zone->setAttribute('coordinates', $geojson);
            $zone->setAttribute('readiness', [
                'ready' => $gaps === [],
                'gaps' => $gaps,
                'complete_module_ids' => $complete,
                'incomplete_module_ids' => $incomplete,
            ]);

            return $zone;
        });

        $existingZonePolygons = Zone::query()
            ->when($admin && $admin->zone_id !== null, fn ($q) => $q->whereKey($admin->zone_id))
            ->tap(fn ($q) => $this->selectGeoJsonColumn($q))
            ->orderBy('id')
            ->get()
            ->map(fn (Zone $z) => [
                'id' => $z->id,
                'name' => $z->name,
                'points' => $this->geoJsonToLatLngPoints($this->extractGeoJson($z)),
            ])
            ->values()
            ->all();

        $defaultLocation = json_decode((string) BusinessSetting::getValue('default_location', ''), true);
        $defaultLat = is_numeric($defaultLocation['lat'] ?? null) ? (float) $defaultLocation['lat'] : 1.3318;
        $defaultLng = is_numeric($defaultLocation['lng'] ?? null) ? (float) $defaultLocation['lng'] : 103.8673;

        return Inertia::render('Logistics/Zones', [
            'zones' => $zones,
            'modules' => Module::query()->orderBy('id')->get(['id', 'module_name', 'module_type', 'status']),
            'filters' => ['search' => $search],
            'mapConfig' => [
                'map_api_key' => trim((string) BusinessSetting::getValue('map_api_key', '')),
                'map_id' => trim((string) BusinessSetting::getValue('map_id', '')),
                'default_lat' => $defaultLat,
                'default_lng' => $defaultLng,
            ],
            'existingZonePolygons' => $existingZonePolygons,
        ]);
    }

    public function store(Request $request): RedirectResponse|JsonResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:255', 'unique:zones,name'],
            'display_name' => ['nullable', 'string', 'max:255'],
            'coordinates' => ['required'],
            'cash_on_delivery' => ['nullable', 'boolean'],
            'digital_payment' => ['nullable', 'boolean'],
            'offline_payment' => ['nullable', 'boolean'],
            'increased_delivery_fee' => ['nullable', 'numeric', 'min:0'],
            'increased_delivery_fee_status' => ['nullable', 'boolean'],
            'increase_delivery_charge_message' => ['nullable', 'string', 'max:255'],
            'is_default' => ['nullable', 'boolean'],
        ]);

        $geoJson = $this->normalizePolygonGeoJson($data['coordinates']);
        $isDefault = ! empty($data['is_default']);

        $zone = DB::transaction(function () use ($data, $geoJson, $isDefault) {
            if ($isDefault) {
                Zone::query()->update(['is_default' => false]);
            }

            $zone = new Zone();
            $zone->forceFill([
                'name' => $data['name'],
                'display_name' => $data['display_name'] ?? $data['name'],
                'coordinates' => $this->toDbGeometryValue($geoJson),
                // Z3: new zones always start inactive until module + delivery rule + ETA exist
                'status' => false,
                'cash_on_delivery' => array_key_exists('cash_on_delivery', $data) ? (bool) $data['cash_on_delivery'] : true,
                'digital_payment' => array_key_exists('digital_payment', $data) ? (bool) $data['digital_payment'] : true,
                'offline_payment' => (bool) ($data['offline_payment'] ?? false),
                'increased_delivery_fee' => (float) ($data['increased_delivery_fee'] ?? 0),
                'increased_delivery_fee_status' => (bool) ($data['increased_delivery_fee_status'] ?? false),
                'increase_delivery_charge_message' => $data['increase_delivery_charge_message'] ?? null,
                'is_default' => $isDefault,
            ]);
            $zone->save();

            $zone->forceFill([
                'store_wise_topic' => "zone_{$zone->id}_store",
                'customer_wise_topic' => "zone_{$zone->id}_customer",
                'deliveryman_wise_topic' => "zone_{$zone->id}_delivery_man",
                'rider_wise_topic' => "zone_{$zone->id}_rider",
            ])->save();

            return $zone;
        });

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'message' => 'Zone created successfully.',
                'zone' => $this->serializeZoneWithGeoJson($zone->fresh()),
            ], 201);
        }

        return back()->with('success', 'Zone created. Connect a module, Delivery Rule, and ETA Configuration to activate.');
    }

    public function update(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $zone = Zone::query()->findOrFail($id);

        $data = $request->validate([
            'name' => ['required', 'string', 'max:255', Rule::unique('zones', 'name')->ignore($zone->id)],
            'display_name' => ['nullable', 'string', 'max:255'],
            'coordinates' => ['nullable'],
            'cash_on_delivery' => ['nullable', 'boolean'],
            'digital_payment' => ['nullable', 'boolean'],
            'offline_payment' => ['nullable', 'boolean'],
            'increased_delivery_fee' => ['nullable', 'numeric', 'min:0'],
            'increased_delivery_fee_status' => ['nullable', 'boolean'],
            'increase_delivery_charge_message' => ['nullable', 'string', 'max:255'],
            'is_default' => ['nullable', 'boolean'],
        ]);

        $geoJson = array_key_exists('coordinates', $data) && $data['coordinates'] !== null && $data['coordinates'] !== ''
            ? $this->normalizePolygonGeoJson($data['coordinates'])
            : null;

        DB::transaction(function () use ($zone, $data, $geoJson) {
            if (! empty($data['is_default'])) {
                Zone::query()->whereKeyNot($zone->id)->update(['is_default' => false]);
            }

            $updates = [
                'name' => $data['name'],
                'display_name' => $data['display_name'] ?? $data['name'],
            ];

            if ($geoJson !== null) {
                $updates['coordinates'] = $this->toDbGeometryValue($geoJson);
            }

            foreach (['cash_on_delivery', 'digital_payment', 'offline_payment', 'increased_delivery_fee_status', 'is_default'] as $boolField) {
                if (array_key_exists($boolField, $data)) {
                    $updates[$boolField] = (bool) $data[$boolField];
                }
            }
            if (array_key_exists('increased_delivery_fee', $data)) {
                $updates['increased_delivery_fee'] = (float) ($data['increased_delivery_fee'] ?? 0);
            }
            if (array_key_exists('increase_delivery_charge_message', $data)) {
                $updates['increase_delivery_charge_message'] = $data['increase_delivery_charge_message'];
            }

            $zone->forceFill($updates)->save();
        });

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'message' => 'Zone updated successfully.',
                'zone' => $this->serializeZoneWithGeoJson($zone->fresh()),
            ]);
        }

        return back()->with('success', 'Zone updated successfully.');
    }

    public function destroy(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $zone = Zone::query()->findOrFail($id);

        if ($zone->is_default) {
            $msg = 'Default zone cannot be deleted.';
            if ($this->wantsRawJson($request)) {
                return response()->json(['message' => $msg], 422);
            }

            return back()->with('error', $msg);
        }

        DB::transaction(function () use ($zone) {
            $zone->modules()->detach();
            $zone->delete();
        });

        if ($this->wantsRawJson($request)) {
            return response()->json(['message' => 'Zone deleted successfully.']);
        }

        return back()->with('success', 'Zone deleted successfully.');
    }

    public function status(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $zone = Zone::query()->findOrFail($id);
        $targetStatus = $request->has('status')
            ? $request->boolean('status')
            : ! (bool) $zone->status;

        if ($targetStatus && ! $zone->isReadyToActivate()) {
            $message = 'Zone cannot be activated until at least one connected module has DeliveryRule & EtaConfiguration.';
            if ($this->wantsRawJson($request)) {
                return response()->json([
                    'message' => $message,
                    'gaps' => $zone->readinessGaps(),
                ], 422);
            }

            return back()
                ->withErrors(['status' => $message])
                ->with('error', $message);
        }

        $zone->status = $targetStatus;
        $zone->save();

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'ok' => true,
                'status' => (bool) $zone->status,
                'message' => 'Zone status updated.',
            ]);
        }

        return back()->with('success', 'Zone status updated.');
    }

    public function connectModule(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $zone = Zone::query()->findOrFail($id);

        // Support both single-module pivot sync and multi-module modal sync from Zones.tsx
        if (is_array($request->input('module_id'))) {
            $data = $request->validate([
                'module_id' => ['required', 'array', 'min:1'],
                'module_id.*' => ['integer', 'exists:modules,id'],
                'cash_on_delivery' => ['nullable', 'boolean'],
                'digital_payment' => ['nullable', 'boolean'],
                'offline_payment' => ['nullable', 'boolean'],
                'max_cod_status' => ['nullable', 'boolean'],
                'max_cod_order_amount' => ['nullable', 'array'],
            ]);

            $syncPayload = [];
            $maxCodEnabled = ! empty($data['max_cod_status']);
            $codLimits = (array) ($data['max_cod_order_amount'] ?? []);

            foreach ($data['module_id'] as $moduleId) {
                $moduleId = (int) $moduleId;
                $existing = DB::table('module_zone')
                    ->where('zone_id', $zone->id)
                    ->where('module_id', $moduleId)
                    ->first();

                $syncPayload[$moduleId] = [
                    'per_km_shipping_charge' => $existing->per_km_shipping_charge ?? 0,
                    'minimum_shipping_charge' => $existing->minimum_shipping_charge ?? 0,
                    'maximum_shipping_charge' => $existing->maximum_shipping_charge ?? 0,
                    'maximum_cod_order_amount' => $maxCodEnabled
                        ? (float) ($codLimits[$moduleId] ?? $codLimits[(string) $moduleId] ?? 0)
                        : null,
                    'delivery_charge_type' => $existing->delivery_charge_type ?? 'distance',
                    'fixed_shipping_charge' => $existing->fixed_shipping_charge ?? 0,
                    'status' => $existing ? (bool) $existing->status : true,
                ];
            }

            DB::transaction(function () use ($zone, $data, $syncPayload) {
                $zone->modules()->sync($syncPayload);
                $zone->forceFill([
                    'cash_on_delivery' => (bool) ($data['cash_on_delivery'] ?? $zone->cash_on_delivery),
                    'digital_payment' => (bool) ($data['digital_payment'] ?? $zone->digital_payment),
                    'offline_payment' => (bool) ($data['offline_payment'] ?? $zone->offline_payment),
                ])->save();
            });
        } else {
            $data = $request->validate([
                'module_id' => ['required', 'integer', 'exists:modules,id'],
                'per_km_shipping_charge' => ['nullable', 'numeric', 'min:0'],
                'minimum_shipping_charge' => ['nullable', 'numeric', 'min:0'],
                'maximum_shipping_charge' => ['nullable', 'numeric', 'min:0'],
                'maximum_cod_order_amount' => ['nullable', 'numeric', 'min:0'],
                'delivery_charge_type' => ['nullable', 'in:fixed,distance'],
                'fixed_shipping_charge' => ['nullable', 'numeric', 'min:0'],
                'minimum_delivery_time' => ['nullable', 'integer', 'min:0'],
                'minimum_delivery_charge' => ['nullable', 'numeric', 'min:0'],
                'status' => ['nullable', 'boolean'],
                'disconnect' => ['nullable', 'boolean'],
            ]);

            $moduleId = (int) $data['module_id'];

            if (! empty($data['disconnect'])) {
                $zone->modules()->detach($moduleId);
            } else {
                $zone->modules()->syncWithoutDetaching([
                    $moduleId => [
                        'per_km_shipping_charge' => (float) ($data['per_km_shipping_charge'] ?? 0),
                        'minimum_shipping_charge' => (float) ($data['minimum_shipping_charge'] ?? 0),
                        'maximum_shipping_charge' => (float) ($data['maximum_shipping_charge'] ?? 0),
                        'maximum_cod_order_amount' => isset($data['maximum_cod_order_amount'])
                            ? (float) $data['maximum_cod_order_amount']
                            : null,
                        'delivery_charge_type' => $data['delivery_charge_type'] ?? 'distance',
                        'fixed_shipping_charge' => (float) ($data['fixed_shipping_charge'] ?? 0),
                        'minimum_delivery_time' => $data['minimum_delivery_time'] ?? null,
                        'minimum_delivery_charge' => $data['minimum_delivery_charge'] ?? null,
                        'status' => array_key_exists('status', $data) ? (bool) $data['status'] : true,
                    ],
                ]);
            }
        }

        $zone->load('modules');

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'message' => 'Zone module configuration updated.',
                'zone' => $this->serializeZoneWithGeoJson($zone),
                'readiness' => [
                    'ready' => $zone->isReadyToActivate(),
                    'gaps' => $zone->readinessGaps(),
                    'complete_module_ids' => $zone->completeModuleIds(),
                ],
            ]);
        }

        return back()->with('success', 'Zone module configuration updated.');
    }

    public function getCoordinates(int $id): JsonResponse
    {
        $query = Zone::query()->whereKey($id);
        $this->selectGeoJsonColumn($query);
        $zone = $query->firstOrFail();

        $geojson = $this->extractGeoJson($zone);

        return response()->json([
            'id' => $zone->id,
            'name' => $zone->name,
            'coordinates' => $geojson,
            'points' => $this->geoJsonToLatLngPoints($geojson),
        ]);
    }

    public function allCoordinates(?int $id = null): JsonResponse
    {
        $query = Zone::query()
            ->when($id !== null, fn ($q) => $q->whereKeyNot($id))
            ->orderBy('id');

        $this->selectGeoJsonColumn($query);

        $zones = $query->get()->map(function (Zone $zone) {
            $geojson = $this->extractGeoJson($zone);

            return [
                'id' => $zone->id,
                'name' => $zone->name,
                'status' => (bool) $zone->status,
                'coordinates' => $geojson,
                'points' => $this->geoJsonToLatLngPoints($geojson),
            ];
        })->values();

        return response()->json($zones);
    }

    public function checkLocation(Request $request): JsonResponse
    {
        $data = $request->validate([
            'lat' => ['required', 'numeric', 'between:-90,90'],
            'lng' => ['required', 'numeric', 'between:-180,180'],
            'include_inactive' => ['nullable', 'boolean'],
        ]);

        $lat = (float) $data['lat'];
        $lng = (float) $data['lng'];

        $query = Zone::query()
            ->when(empty($data['include_inactive']), fn ($q) => $q->active())
            ->orderBy('id');

        $this->selectGeoJsonColumn($query);

        $matching = [];
        foreach ($query->get() as $zone) {
            $rawGeoJson = $zone->getAttribute('coordinates_geojson');
            if ($rawGeoJson !== null) {
                $zone->setAttribute('coordinates', $rawGeoJson);
            }
            if ($zone->containsPoint($lat, $lng)) {
                $matching[] = [
                    'id' => $zone->id,
                    'name' => $zone->name,
                    'display_name' => $zone->display_name,
                ];
            }
        }

        return response()->json([
            'inside' => $matching !== [],
            'zone_id' => $matching[0]['id'] ?? null,
            'zone_ids' => array_column($matching, 'id'),
            'zones' => $matching,
        ]);
    }

    public function export(string $type)
    {
        $rows = Zone::query()
            ->withCount(['areas', 'zipCodes', 'stores', 'deliverymen'])
            ->orderBy('id')
            ->get()
            ->map(fn (Zone $z) => [
                'ID' => $z->id,
                'Name' => $z->name,
                'Display Name' => $z->display_name ?? '',
                'Status' => $z->status ? 'Active' : 'Inactive',
                'Default' => $z->is_default ? 'Yes' : 'No',
                'Areas' => $z->areas_count,
                'Postal Codes' => $z->zip_codes_count,
                'Stores' => $z->stores_count,
                'Deliverymen' => $z->deliverymen_count,
            ]);

        $ext = $type === 'csv' ? 'csv' : 'xlsx';

        return (new FastExcel($rows))->download("zones.{$ext}");
    }

    private function selectGeoJsonColumn($query): void
    {
        $driver = DB::connection()->getDriverName();
        if (in_array($driver, ['mysql', 'mariadb'], true)) {
            $query->select('zones.*')->selectRaw('ST_AsGeoJSON(zones.coordinates) as coordinates_geojson');
        }
    }

    private function toDbGeometryValue(string $geoJson): mixed
    {
        $driver = DB::connection()->getDriverName();

        return in_array($driver, ['mysql', 'mariadb'], true)
            ? DB::raw("ST_GeomFromGeoJSON('".addslashes($geoJson)."')")
            : $geoJson;
    }

    private function normalizePolygonGeoJson(mixed $input): string
    {
        if (is_string($input)) {
            $decoded = json_decode(trim($input), true);
            if (json_last_error() !== JSON_ERROR_NONE || ! is_array($decoded)) {
                throw ValidationException::withMessages([
                    'coordinates' => ['Invalid GeoJSON polygon coordinates.'],
                ]);
            }
            $input = $decoded;
        }

        if (! is_array($input)) {
            throw ValidationException::withMessages([
                'coordinates' => ['Invalid GeoJSON polygon coordinates.'],
            ]);
        }

        if (($input['type'] ?? null) === 'Feature' && is_array($input['geometry'] ?? null)) {
            $input = $input['geometry'];
        }

        $ring = [];
        if (($input['type'] ?? null) === 'Polygon' && is_array($input['coordinates'][0] ?? null)) {
            $ring = $input['coordinates'][0];
        } elseif (isset($input[0]) && is_array($input[0])) {
            $ring = isset($input[0][0]) && is_array($input[0][0]) ? $input[0] : $input;
        }

        $points = [];
        foreach ($ring as $pt) {
            if (! is_array($pt)) {
                continue;
            }
            if (isset($pt['lat'], $pt['lng']) && is_numeric($pt['lat']) && is_numeric($pt['lng'])) {
                $points[] = [(float) $pt['lng'], (float) $pt['lat']];
            } elseif (isset($pt[0], $pt[1]) && is_numeric($pt[0]) && is_numeric($pt[1])) {
                $points[] = [(float) $pt[0], (float) $pt[1]];
            }
        }

        if (count($points) < 3) {
            throw ValidationException::withMessages([
                'coordinates' => ['Polygon must contain at least 3 coordinate vertices.'],
            ]);
        }

        $first = $points[0];
        $last = $points[count($points) - 1];
        if ($first[0] !== $last[0] || $first[1] !== $last[1]) {
            $points[] = $first;
        }

        return (string) json_encode([
            'type' => 'Polygon',
            'coordinates' => [$points],
        ], JSON_UNESCAPED_SLASHES);
    }

    private function extractGeoJson(Zone $zone): mixed
    {
        $raw = $zone->getAttribute('coordinates_geojson') ?? $zone->getAttribute('coordinates');
        if (is_string($raw)) {
            $decoded = json_decode($raw, true);

            return json_last_error() === JSON_ERROR_NONE ? $decoded : $raw;
        }

        return $raw;
    }

    /**
     * @return array<int, array{lat:float,lng:float}>
     */
    private function geoJsonToLatLngPoints(mixed $geojson): array
    {
        if (! is_array($geojson)) {
            return [];
        }

        $ring = $geojson['coordinates'][0] ?? [];
        if (! is_array($ring)) {
            return [];
        }

        $points = [];
        foreach ($ring as $pt) {
            if (is_array($pt) && isset($pt[0], $pt[1])) {
                $points[] = ['lat' => (float) $pt[1], 'lng' => (float) $pt[0]];
            }
        }

        return $points;
    }

    private function serializeZoneWithGeoJson(?Zone $zone): ?array
    {
        if (! $zone) {
            return null;
        }

        $query = Zone::query()->whereKey($zone->id)->with('modules');
        $this->selectGeoJsonColumn($query);
        $fresh = $query->first() ?? $zone;
        $geojson = $this->extractGeoJson($fresh);

        $arr = $fresh->toArray();
        $arr['coordinates'] = $geojson;
        $arr['geojson'] = $geojson;

        return $arr;
    }

    private function wantsRawJson(Request $request): bool
    {
        return $request->expectsJson() && ! $request->header('X-Inertia');
    }
}
