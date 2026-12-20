<?php

namespace App\Http\Controllers\Admin\Zone;

use App\Http\Controllers\Controller;
use App\Models\DMVehicle;
use App\Support\FileStorage;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class VehicleCategoryController extends Controller
{
    public function index(): Response
    {
        $vehicles = DMVehicle::query()
            ->orderBy('priority')
            ->orderByDesc('id')
            ->paginate(20)
            ->withQueryString();

        return Inertia::render('Logistics/Vehicles', [
            'vehicles' => $vehicles,
        ]);
    }

    public function store(Request $request): RedirectResponse|JsonResponse
    {
        $data = $this->validatePayload($request);
        $image = $request->hasFile('image')
            ? FileStorage::uploadImage('vehicle', $request->file('image'))
            : null;

        $vehicle = DMVehicle::query()->create([
            'type' => trim($data['type']),
            'name' => isset($data['name']) && trim($data['name']) !== '' ? trim($data['name']) : trim($data['type']),
            'starting_coverage_area' => (float) $data['starting_coverage_area'],
            'maximum_coverage_area' => (float) $data['maximum_coverage_area'],
            'extra_charges' => (float) ($data['extra_charges'] ?? 0),
            'max_weight' => isset($data['max_weight']) ? (float) $data['max_weight'] : null,
            'priority' => isset($data['priority']) ? (int) $data['priority'] : null,
            'is_delivery' => array_key_exists('is_delivery', $data) ? (bool) $data['is_delivery'] : true,
            'is_ride' => (bool) ($data['is_ride'] ?? false),
            'description' => $data['description'] ?? null,
            'image' => $image,
            'status' => array_key_exists('status', $data) ? (bool) $data['status'] : true,
        ]);

        if ($this->wantsRawJson($request)) {
            return response()->json(['message' => 'Vehicle category created.', 'vehicle' => $vehicle], 201);
        }

        return back()->with('success', 'Vehicle category created successfully.');
    }

    public function update(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $vehicle = DMVehicle::query()->findOrFail($id);
        $data = $this->validatePayload($request);

        $image = $request->hasFile('image')
            ? FileStorage::uploadImage('vehicle', $request->file('image'), $vehicle->image)
            : $vehicle->image;

        $vehicle->update([
            'type' => trim($data['type']),
            'name' => isset($data['name']) && trim($data['name']) !== '' ? trim($data['name']) : trim($data['type']),
            'starting_coverage_area' => (float) $data['starting_coverage_area'],
            'maximum_coverage_area' => (float) $data['maximum_coverage_area'],
            'extra_charges' => (float) ($data['extra_charges'] ?? 0),
            'max_weight' => isset($data['max_weight']) ? (float) $data['max_weight'] : null,
            'priority' => isset($data['priority']) ? (int) $data['priority'] : $vehicle->priority,
            'is_delivery' => array_key_exists('is_delivery', $data) ? (bool) $data['is_delivery'] : $vehicle->is_delivery,
            'is_ride' => array_key_exists('is_ride', $data) ? (bool) $data['is_ride'] : $vehicle->is_ride,
            'description' => $data['description'] ?? $vehicle->description,
            'image' => $image,
            'status' => array_key_exists('status', $data) ? (bool) $data['status'] : $vehicle->status,
        ]);

        if ($this->wantsRawJson($request)) {
            return response()->json(['message' => 'Vehicle category updated.', 'vehicle' => $vehicle]);
        }

        return back()->with('success', 'Vehicle category updated successfully.');
    }

    public function status(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $vehicle = DMVehicle::query()->findOrFail($id);
        $vehicle->status = $request->has('status')
            ? $request->boolean('status')
            : ! (bool) $vehicle->status;
        $vehicle->save();

        if ($this->wantsRawJson($request)) {
            return response()->json(['ok' => true, 'status' => (bool) $vehicle->status]);
        }

        return back()->with('success', 'Vehicle category status updated.');
    }

    public function destroy(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $vehicle = DMVehicle::query()->findOrFail($id);
        $vehicle->delete();

        if ($this->wantsRawJson($request)) {
            return response()->json(['message' => 'Vehicle category deleted.']);
        }

        return back()->with('success', 'Vehicle category deleted.');
    }

    private function validatePayload(Request $request): array
    {
        return $request->validate([
            'type' => ['required', 'string', 'max:255'],
            'name' => ['nullable', 'string', 'max:255'],
            'starting_coverage_area' => ['required', 'numeric', 'min:0'],
            'maximum_coverage_area' => ['required', 'numeric', 'gte:starting_coverage_area'],
            'extra_charges' => ['nullable', 'numeric', 'min:0'],
            'max_weight' => ['nullable', 'numeric', 'min:0'],
            'priority' => ['nullable', 'integer', 'min:0', 'max:255'],
            'is_delivery' => ['nullable', 'boolean'],
            'is_ride' => ['nullable', 'boolean'],
            'description' => ['nullable', 'string'],
            'image' => ['nullable', 'image', 'max:2048'],
            'status' => ['nullable', 'boolean'],
        ]);
    }

    private function wantsRawJson(Request $request): bool
    {
        return $request->expectsJson() && ! $request->header('X-Inertia');
    }
}
