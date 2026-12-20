<?php

namespace App\Http\Controllers\Admin\Zone;

use App\Http\Controllers\Controller;
use App\Models\Module;
use App\Models\SurgePrice;
use App\Models\Zone;
use App\Services\Zone\SurgePriceService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

class SurgePriceController extends Controller
{
    public function __construct(private readonly SurgePriceService $surgePriceService)
    {
    }

    public function index(Request $request): Response
    {
        $admin = Auth::guard('admin')->user();
        $zoneId = $request->query('zone_id') ? (int) $request->query('zone_id') : null;
        $scopedZoneId = $admin?->zone_id ? (int) $admin->zone_id : $zoneId;

        $surges = SurgePrice::query()
            ->when($scopedZoneId, fn ($q, $z) => $q->where('zone_id', $z))
            ->orderByDesc('id')
            ->paginate(20)
            ->withQueryString();

        $zonesById = Zone::query()->get(['id', 'name'])->keyBy('id');
        $modulesById = Module::query()->get(['id', 'module_name', 'module_type'])->keyBy('id');

        $surges->through(function (SurgePrice $surge) use ($zonesById, $modulesById) {
            $zone = $zonesById->get($surge->zone_id);
            $mods = collect((array) ($surge->module_ids ?? []))
                ->map(fn ($id) => $modulesById->get((int) $id))
                ->filter()
                ->values();

            $surge->setAttribute('zone', $zone ? ['id' => $zone->id, 'name' => $zone->name] : null);
            $surge->setAttribute('modules', $mods);

            return $surge;
        });

        return Inertia::render('Logistics/SurgePrices', [
            'surges' => $surges,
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
        $clashes = $this->surgePriceService->conflictingWindows($data);

        if ($clashes !== []) {
            throw ValidationException::withMessages([
                'duration_type' => $clashes,
            ]);
        }

        $surge = $this->surgePriceService->create($data);

        if ($this->wantsRawJson($request)) {
            return response()->json(['message' => 'Surge price created.', 'surge' => $surge], 201);
        }

        return back()->with('success', 'Surge price created successfully.');
    }

    public function update(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $existing = SurgePrice::query()->findOrFail($id);
        $data = $this->validatePayload($request);
        $clashes = $this->surgePriceService->conflictingWindows($data, $existing->id);

        if ($clashes !== []) {
            throw ValidationException::withMessages([
                'duration_type' => $clashes,
            ]);
        }

        $surge = $this->surgePriceService->update($existing->id, $data);

        if ($this->wantsRawJson($request)) {
            return response()->json(['message' => 'Surge price updated.', 'surge' => $surge]);
        }

        return back()->with('success', 'Surge price updated successfully.');
    }

    public function status(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $surge = SurgePrice::query()->findOrFail($id);
        $target = $request->has('status')
            ? $request->boolean('status')
            : ! (bool) $surge->status;

        $this->surgePriceService->updateStatus($surge->id, $target);

        if ($this->wantsRawJson($request)) {
            return response()->json(['ok' => true, 'status' => $target]);
        }

        return back()->with('success', 'Surge price status updated.');
    }

    public function destroy(Request $request, int $id): RedirectResponse|JsonResponse
    {
        SurgePrice::query()->findOrFail($id);
        $this->surgePriceService->delete($id);

        if ($this->wantsRawJson($request)) {
            return response()->json(['message' => 'Surge price deleted.']);
        }

        return back()->with('success', 'Surge price deleted.');
    }

    private function validatePayload(Request $request): array
    {
        $data = $request->validate([
            'surge_price_name' => ['required_without:name', 'nullable', 'string', 'max:255'],
            'name' => ['required_without:surge_price_name', 'nullable', 'string', 'max:255'],
            'customer_note' => ['nullable', 'string'],
            'customer_note_status' => ['nullable', 'boolean'],
            'zone_id' => ['required', 'integer', 'exists:zones,id'],
            'module_ids' => ['required', 'array', 'min:1'],
            'module_ids.*' => ['integer', 'exists:modules,id'],
            'price' => ['required', 'numeric', 'min:0'],
            'price_type' => ['required', 'in:amount,percent'],
            'duration_type' => ['required', 'in:daily,weekly,custom'],
            'is_permanent' => ['nullable', 'boolean'],
            'weekly_days' => ['nullable', 'array'],
            'weekly_days.*' => ['string'],
            'custom_days' => ['nullable', 'array'],
            'custom_times' => ['nullable', 'array'],
            'start_date' => ['nullable', 'date'],
            'end_date' => ['nullable', 'date', 'after_or_equal:start_date'],
            'start_time' => ['nullable', 'string'],
            'end_time' => ['nullable', 'string'],
            'status' => ['nullable', 'boolean'],
        ]);

        if (empty($data['surge_price_name']) && ! empty($data['name'])) {
            $data['surge_price_name'] = $data['name'];
        }

        return $data;
    }

    private function wantsRawJson(Request $request): bool
    {
        return $request->expectsJson() && ! $request->header('X-Inertia');
    }
}
