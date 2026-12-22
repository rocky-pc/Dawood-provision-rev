<?php

namespace App\Http\Controllers\Admin\Item;

use App\Http\Controllers\Controller;
use App\Models\Unit;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;
use Rap2hpoutre\FastExcel\FastExcel;

class UnitController extends Controller
{
    public function index(Request $request): Response
    {
        $search = trim((string) $request->query('search', ''));

        $units = Unit::query()
            ->when($search !== '', fn ($q) => $q->where('unit', 'like', "%{$search}%"))
            ->orderBy('unit')
            ->paginate(20)
            ->withQueryString();

        return Inertia::render('Catalog/Units', [
            'units' => $units,
            'filters' => ['search' => $search],
        ]);
    }

    public function store(Request $request): RedirectResponse|JsonResponse
    {
        $data = $request->validate([
            'unit' => ['required', 'string', 'max:191', 'unique:units,unit'],
        ]);

        $unit = Unit::query()->create(['unit' => $data['unit']]);

        if ($this->wantsRawJson($request)) {
            return response()->json(['message' => 'Unit created.', 'unit' => $unit], 201);
        }

        return back()->with('success', 'Unit created.');
    }

    public function update(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $unit = Unit::query()->findOrFail($id);

        $data = $request->validate([
            'unit' => ['required', 'string', 'max:191', Rule::unique('units', 'unit')->ignore($unit->id)],
        ]);

        $unit->update(['unit' => $data['unit']]);

        if ($this->wantsRawJson($request)) {
            return response()->json(['message' => 'Unit updated.', 'unit' => $unit->fresh()]);
        }

        return back()->with('success', 'Unit updated.');
    }

    public function destroy(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $unit = Unit::query()->findOrFail($id);
        $unit->delete();

        if ($this->wantsRawJson($request)) {
            return response()->json(['ok' => true, 'message' => 'Unit deleted.']);
        }

        return back()->with('success', 'Unit deleted.');
    }

    public function export(string $type)
    {
        $rows = Unit::query()->orderBy('id')->get()->map(fn (Unit $u) => [
            'ID' => $u->id,
            'Unit' => $u->unit,
        ]);

        $ext = $type === 'csv' ? 'csv' : 'xlsx';

        return (new FastExcel($rows))->download("units.{$ext}");
    }

    private function wantsRawJson(Request $request): bool
    {
        return $request->expectsJson() && ! $request->header('X-Inertia');
    }
}
