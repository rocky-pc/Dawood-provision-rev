<?php

namespace App\Http\Controllers\Admin\Item;

use App\Http\Controllers\Controller;
use App\Models\Brand;
use App\Models\Module;
use App\Support\FileStorage;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Inertia\Response;

class BrandController extends Controller
{
    public function index(Request $request): Response
    {
        $search = trim((string) $request->query('search', ''));
        $moduleId = $request->query('module_id') ? (int) $request->query('module_id') : null;

        $brands = Brand::query()
            ->when($moduleId, fn ($q) => $q->where('module_id', $moduleId))
            ->when($search !== '', fn ($q) => $q->where('name', 'like', "%{$search}%"))
            ->orderByDesc('id')
            ->paginate(20)
            ->withQueryString();

        $modulesMap = Module::query()->pluck('module_name', 'id');
        $brands->through(function (Brand $brand) use ($modulesMap) {
            $brand->setAttribute('module_name', $modulesMap->get($brand->module_id));

            return $brand;
        });

        return Inertia::render('Catalog/Brands', [
            'brands' => $brands,
            'modules' => Module::query()->whereIn('module_type', ['ecommerce', 'grocery'])->where('status', true)->orderBy('id')->get(['id', 'module_name', 'module_type']),
            'filters' => [
                'search' => $search,
                'module_id' => $moduleId,
            ],
        ]);
    }

    public function store(Request $request): RedirectResponse|JsonResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'module_id' => ['nullable', 'integer', 'exists:modules,id'],
            'status' => ['nullable', 'boolean'],
            'image' => ['nullable', 'image', 'max:2048'],
        ]);

        $image = $request->hasFile('image') ? FileStorage::uploadImage('brand', $request->file('image')) : null;

        $brand = Brand::query()->create([
            'name' => $data['name'],
            'slug' => Str::slug($data['name']) . '-' . Str::lower(Str::random(4)),
            'module_id' => $data['module_id'] ?? config('module.current_module_id'),
            'status' => array_key_exists('status', $data) ? (bool) $data['status'] : true,
            'image' => $image,
        ]);

        if ($this->wantsRawJson($request)) {
            return response()->json(['message' => 'Brand created.', 'brand' => $brand], 201);
        }

        return back()->with('success', 'Brand created.');
    }

    public function update(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $brand = Brand::query()->findOrFail($id);

        $data = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'module_id' => ['nullable', 'integer', 'exists:modules,id'],
            'status' => ['nullable', 'boolean'],
            'image' => ['nullable', 'image', 'max:2048'],
        ]);

        $image = $request->hasFile('image')
            ? FileStorage::uploadImage('brand', $request->file('image'), $brand->image)
            : $brand->image;

        $brand->update([
            'name' => $data['name'],
            'module_id' => array_key_exists('module_id', $data) ? $data['module_id'] : $brand->module_id,
            'status' => array_key_exists('status', $data) ? (bool) $data['status'] : $brand->status,
            'image' => $image,
        ]);

        if ($this->wantsRawJson($request)) {
            return response()->json(['message' => 'Brand updated.', 'brand' => $brand->fresh()]);
        }

        return back()->with('success', 'Brand updated.');
    }

    public function status(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $brand = Brand::query()->findOrFail($id);
        $data = $request->validate(['status' => ['nullable', 'boolean']]);

        $brand->status = array_key_exists('status', $data) ? (bool) $data['status'] : ! $brand->status;
        $brand->save();

        if ($this->wantsRawJson($request)) {
            return response()->json(['ok' => true, 'status' => (bool) $brand->status]);
        }

        return back()->with('success', 'Brand status updated.');
    }

    public function destroy(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $brand = Brand::query()->findOrFail($id);
        $brand->delete();

        if ($this->wantsRawJson($request)) {
            return response()->json(['ok' => true, 'message' => 'Brand deleted.']);
        }

        return back()->with('success', 'Brand deleted.');
    }

    private function wantsRawJson(Request $request): bool
    {
        return $request->expectsJson() && ! $request->header('X-Inertia');
    }
}
