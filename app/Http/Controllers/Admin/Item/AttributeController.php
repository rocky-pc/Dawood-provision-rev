<?php

namespace App\Http\Controllers\Admin\Item;

use App\Http\Controllers\Controller;
use App\Models\Attribute;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;
use Rap2hpoutre\FastExcel\FastExcel;

class AttributeController extends Controller
{
    public function index(Request $request): Response
    {
        $search = trim((string) $request->query('search', ''));

        $attributes = Attribute::query()
            ->when($search !== '', fn ($q) => $q->where('name', 'like', "%{$search}%"))
            ->orderBy('name')
            ->paginate(20)
            ->withQueryString();

        return Inertia::render('Catalog/Attributes', [
            'attributes' => $attributes,
            'filters' => ['search' => $search],
        ]);
    }

    public function store(Request $request): RedirectResponse|JsonResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:100', 'unique:attributes,name'],
        ]);

        $attribute = Attribute::query()->create(['name' => $data['name']]);

        if ($this->wantsRawJson($request)) {
            return response()->json(['message' => 'Attribute created.', 'attribute' => $attribute], 201);
        }

        return back()->with('success', 'Attribute created.');
    }

    public function update(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $attribute = Attribute::query()->findOrFail($id);

        $data = $request->validate([
            'name' => ['required', 'string', 'max:100', Rule::unique('attributes', 'name')->ignore($attribute->id)],
        ]);

        $attribute->update(['name' => $data['name']]);

        if ($this->wantsRawJson($request)) {
            return response()->json(['message' => 'Attribute updated.', 'attribute' => $attribute->fresh()]);
        }

        return back()->with('success', 'Attribute updated.');
    }

    public function destroy(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $attribute = Attribute::query()->findOrFail($id);
        $attribute->delete();

        if ($this->wantsRawJson($request)) {
            return response()->json(['ok' => true, 'message' => 'Attribute deleted.']);
        }

        return back()->with('success', 'Attribute deleted.');
    }

    public function export(string $type)
    {
        $rows = Attribute::query()->orderBy('id')->get()->map(fn (Attribute $a) => [
            'ID' => $a->id,
            'Name' => $a->name,
        ]);

        $ext = $type === 'csv' ? 'csv' : 'xlsx';

        return (new FastExcel($rows))->download("attributes.{$ext}");
    }

    private function wantsRawJson(Request $request): bool
    {
        return $request->expectsJson() && ! $request->header('X-Inertia');
    }
}
