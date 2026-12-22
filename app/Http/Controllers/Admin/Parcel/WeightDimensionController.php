<?php

namespace App\Http\Controllers\Admin\Parcel;

use App\Http\Controllers\Controller;
use App\Models\Dimension;
use App\Models\Weight;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class WeightDimensionController extends Controller
{
    public function index(): Response
    {
        return Inertia::render('Parcel/WeightsDimensions', [
            'weights' => Weight::query()->orderBy('from_weight')->get(),
            'dimensions' => Dimension::query()->orderBy('max_length')->get(),
        ]);
    }

    public function storeWeight(Request $request): RedirectResponse|JsonResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'from_weight' => ['required', 'numeric', 'min:0'],
            'to_weight' => ['required', 'numeric', 'gt:from_weight'],
            'status' => ['nullable', 'boolean'],
        ]);

        $weight = Weight::query()->create([
            'name' => trim($data['name']),
            'from_weight' => (float) $data['from_weight'],
            'to_weight' => (float) $data['to_weight'],
            'status' => array_key_exists('status', $data) ? (bool) $data['status'] : true,
        ]);

        if ($this->wantsRawJson($request)) {
            return response()->json(['ok' => true, 'message' => 'Weight tier added.', 'weight' => $weight], 201);
        }

        return back()->with('success', 'Weight tier added.');
    }

    public function destroyWeight(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $weight = Weight::query()->findOrFail($id);
        $weight->delete();

        if ($this->wantsRawJson($request)) {
            return response()->json(['ok' => true, 'message' => 'Weight tier deleted.']);
        }

        return back()->with('success', 'Weight tier deleted.');
    }

    public function storeDimension(Request $request): RedirectResponse|JsonResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'max_length' => ['required', 'numeric', 'gt:0'],
            'max_width' => ['required', 'numeric', 'gt:0'],
            'max_height' => ['required', 'numeric', 'gt:0'],
            'status' => ['nullable', 'boolean'],
        ]);

        $dimension = Dimension::query()->create([
            'name' => trim($data['name']),
            'max_length' => (float) $data['max_length'],
            'max_width' => (float) $data['max_width'],
            'max_height' => (float) $data['max_height'],
            'status' => array_key_exists('status', $data) ? (bool) $data['status'] : true,
        ]);

        if ($this->wantsRawJson($request)) {
            return response()->json(['ok' => true, 'message' => 'Dimension tier added.', 'dimension' => $dimension], 201);
        }

        return back()->with('success', 'Dimension tier added.');
    }

    public function destroyDimension(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $dimension = Dimension::query()->findOrFail($id);
        $dimension->delete();

        if ($this->wantsRawJson($request)) {
            return response()->json(['ok' => true, 'message' => 'Dimension tier deleted.']);
        }

        return back()->with('success', 'Dimension tier deleted.');
    }

    private function wantsRawJson(Request $request): bool
    {
        return $request->expectsJson() && ! $request->header('X-Inertia');
    }
}
