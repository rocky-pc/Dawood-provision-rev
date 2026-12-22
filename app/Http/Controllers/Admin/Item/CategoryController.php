<?php

namespace App\Http\Controllers\Admin\Item;

use App\Http\Controllers\Controller;
use App\Models\Category;
use App\Models\Module;
use App\Support\FileStorage;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Inertia\Response;
use Rap2hpoutre\FastExcel\FastExcel;

class CategoryController extends Controller
{
    public function index(Request $request): Response
    {
        $search = trim((string) $request->query('search', ''));
        $moduleId = $request->query('module_id') ? (int) $request->query('module_id') : (int) (config('module.current_module_id') ?: 0);
        $position = $request->query('position');
        $parentId = $request->query('parent_id') ? (int) $request->query('parent_id') : null;

        $categories = Category::query()
            ->with(['parent:id,name', 'module:id,module_name'])
            ->withCount(['children', 'items'])
            ->when($moduleId > 0, fn ($q) => $q->where('module_id', $moduleId))
            ->when($position !== null && $position !== '' && in_array((string) $position, ['0', '1'], true), fn ($q) => $q->where('position', (int) $position))
            ->when($parentId, fn ($q) => $q->where('parent_id', $parentId))
            ->when($search !== '', fn ($q) => $q->where('name', 'like', "%{$search}%"))
            ->orderByDesc('priority')
            ->orderByDesc('id')
            ->paginate(20)
            ->withQueryString();

        $parentCategories = Category::query()
            ->when($moduleId > 0, fn ($q) => $q->where('module_id', $moduleId))
            ->where('position', 0)
            ->orderBy('name')
            ->get(['id', 'name', 'module_id']);

        return Inertia::render('Catalog/Categories', [
            'categories' => $categories,
            'parentCategories' => $parentCategories,
            'modules' => Module::query()->where('status', true)->orderBy('id')->get(['id', 'module_name', 'module_type']),
            'filters' => [
                'search' => $search,
                'module_id' => $moduleId ?: null,
                'position' => $position,
                'parent_id' => $parentId,
            ],
        ]);
    }

    public function store(Request $request): RedirectResponse|JsonResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:191'],
            'parent_id' => ['nullable', 'integer', 'min:0'],
            'module_id' => ['nullable', 'integer', 'exists:modules,id'],
            'priority' => ['nullable', 'integer', 'min:0', 'max:100'],
            'status' => ['nullable', 'boolean'],
            'featured' => ['nullable', 'boolean'],
            'image' => ['nullable', 'image', 'max:2048'],
        ]);

        $moduleId = (int) ($data['module_id'] ?? config('module.current_module_id') ?? 1);
        $parentId = (int) ($data['parent_id'] ?? 0);
        $position = 0;

        if ($parentId > 0) {
            $parent = Category::query()->where('module_id', $moduleId)->whereKey($parentId)->first();
            if (! $parent) {
                $message = 'Parent category does not belong to the selected module.';
                if ($this->wantsRawJson($request)) {
                    return response()->json(['message' => $message], 422);
                }

                return back()->with('error', $message);
            }
            $position = 1;
        }

        $image = $request->hasFile('image')
            ? FileStorage::uploadImage('category', $request->file('image'))
            : 'def.png';

        $category = Category::query()->create([
            'name' => $data['name'],
            'parent_id' => $parentId,
            'position' => $position,
            'module_id' => $moduleId,
            'priority' => (int) ($data['priority'] ?? 0),
            'status' => array_key_exists('status', $data) ? (bool) $data['status'] : true,
            'featured' => (bool) ($data['featured'] ?? false),
            'image' => $image,
            'slug' => Str::slug($data['name']) . '-' . Str::lower(Str::random(4)),
        ]);

        if ($this->wantsRawJson($request)) {
            return response()->json(['message' => 'Category created successfully.', 'category' => $category], 201);
        }

        return back()->with('success', 'Category created successfully.');
    }

    public function update(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $category = Category::query()->findOrFail($id);

        $data = $request->validate([
            'name' => ['required', 'string', 'max:191'],
            'parent_id' => ['nullable', 'integer', 'min:0'],
            'module_id' => ['nullable', 'integer', 'exists:modules,id'],
            'priority' => ['nullable', 'integer', 'min:0', 'max:100'],
            'status' => ['nullable', 'boolean'],
            'featured' => ['nullable', 'boolean'],
            'image' => ['nullable', 'image', 'max:2048'],
        ]);

        $moduleId = (int) ($data['module_id'] ?? $category->module_id);
        $parentId = array_key_exists('parent_id', $data) ? (int) ($data['parent_id'] ?? 0) : $category->parent_id;

        if ($parentId === $category->id) {
            $message = 'A category cannot be its own parent.';
            if ($this->wantsRawJson($request)) {
                return response()->json(['message' => $message], 422);
            }

            return back()->with('error', $message);
        }

        $position = $parentId > 0 ? 1 : 0;
        if ($parentId > 0 && ! Category::query()->where('module_id', $moduleId)->whereKey($parentId)->exists()) {
            $message = 'Parent category does not belong to the selected module.';
            if ($this->wantsRawJson($request)) {
                return response()->json(['message' => $message], 422);
            }

            return back()->with('error', $message);
        }

        $image = $request->hasFile('image')
            ? FileStorage::uploadImage('category', $request->file('image'), $category->image !== 'def.png' ? $category->image : null)
            : $category->image;

        $category->update([
            'name' => $data['name'],
            'parent_id' => $parentId,
            'position' => $position,
            'module_id' => $moduleId,
            'priority' => array_key_exists('priority', $data) ? (int) $data['priority'] : $category->priority,
            'status' => array_key_exists('status', $data) ? (bool) $data['status'] : $category->status,
            'featured' => array_key_exists('featured', $data) ? (bool) $data['featured'] : $category->featured,
            'image' => $image,
        ]);

        if ($this->wantsRawJson($request)) {
            return response()->json(['message' => 'Category updated successfully.', 'category' => $category->fresh()]);
        }

        return back()->with('success', 'Category updated successfully.');
    }

    public function status(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $category = Category::query()->findOrFail($id);
        $data = $request->validate(['status' => ['nullable', 'boolean']]);

        $category->status = array_key_exists('status', $data) ? (bool) $data['status'] : ! $category->status;
        $category->save();

        if ($this->wantsRawJson($request)) {
            return response()->json(['ok' => true, 'status' => (bool) $category->status]);
        }

        return back()->with('success', 'Category status updated.');
    }

    public function featured(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $category = Category::query()->findOrFail($id);
        $data = $request->validate(['featured' => ['nullable', 'boolean']]);

        $category->featured = array_key_exists('featured', $data) ? (bool) $data['featured'] : ! $category->featured;
        $category->save();

        if ($this->wantsRawJson($request)) {
            return response()->json(['ok' => true, 'featured' => (bool) $category->featured]);
        }

        return back()->with('success', 'Category featured status updated.');
    }

    public function priority(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $category = Category::query()->findOrFail($id);
        $data = $request->validate(['priority' => ['required', 'integer', 'min:0', 'max:100']]);

        $category->priority = (int) $data['priority'];
        $category->save();

        if ($this->wantsRawJson($request)) {
            return response()->json(['ok' => true, 'priority' => (int) $category->priority]);
        }

        return back()->with('success', 'Category priority updated.');
    }

    public function destroy(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $category = Category::query()->findOrFail($id);

        if ($category->children()->exists() || $category->items()->exists()) {
            $message = 'Cannot delete a category that has sub-categories or items.';
            if ($this->wantsRawJson($request)) {
                return response()->json(['message' => $message], 422);
            }

            return back()->with('error', $message);
        }

        $category->delete();

        if ($this->wantsRawJson($request)) {
            return response()->json(['ok' => true, 'message' => 'Category deleted.']);
        }

        return back()->with('success', 'Category deleted successfully.');
    }

    public function export(Request $request, string $type)
    {
        $moduleId = $request->query('module_id') ? (int) $request->query('module_id') : (int) (config('module.current_module_id') ?: 0);

        $rows = Category::query()
            ->with(['parent:id,name', 'module:id,module_name'])
            ->when($moduleId > 0, fn ($q) => $q->where('module_id', $moduleId))
            ->orderBy('id')
            ->get()
            ->map(fn (Category $c) => [
                'ID' => $c->id,
                'Name' => $c->name,
                'Parent' => $c->parent?->name ?? 'Root',
                'Position' => $c->position,
                'Priority' => $c->priority,
                'Module' => $c->module?->module_name ?? '',
                'Featured' => $c->featured ? 'Yes' : 'No',
                'Status' => $c->status ? 'Active' : 'Inactive',
            ]);

        $ext = $type === 'csv' ? 'csv' : 'xlsx';

        return (new FastExcel($rows))->download("categories.{$ext}");
    }

    public function bulkImport(Request $request): RedirectResponse|JsonResponse
    {
        $request->validate([
            'file' => ['required', 'file', 'mimes:csv,xlsx,xls'],
        ]);

        $rows = (new FastExcel())->import($request->file('file')->getRealPath());
        $defaultModuleId = (int) (config('module.current_module_id') ?: 1);
        $imported = 0;

        DB::transaction(function () use ($rows, $defaultModuleId, &$imported): void {
            foreach ($rows as $row) {
                $name = trim((string) ($row['Name'] ?? $row['name'] ?? ''));
                if ($name === '') {
                    continue;
                }

                $moduleId = (int) ($row['ModuleId'] ?? $row['module_id'] ?? $defaultModuleId);
                $parentId = (int) ($row['ParentId'] ?? $row['parent_id'] ?? 0);
                $position = $parentId > 0 ? 1 : (int) ($row['Position'] ?? $row['position'] ?? 0);

                Category::query()->create([
                    'name' => $name,
                    'parent_id' => $parentId,
                    'position' => $position,
                    'module_id' => $moduleId,
                    'priority' => (int) ($row['Priority'] ?? $row['priority'] ?? 0),
                    'status' => isset($row['Status']) ? in_array(strtolower((string) $row['Status']), ['1', 'active', 'true', 'yes'], true) : true,
                    'featured' => isset($row['Featured']) ? in_array(strtolower((string) $row['Featured']), ['1', 'true', 'yes'], true) : false,
                    'image' => $row['Image'] ?? $row['image'] ?? 'def.png',
                    'slug' => Str::slug($name) . '-' . Str::lower(Str::random(4)),
                ]);
                $imported++;
            }
        });

        if ($this->wantsRawJson($request)) {
            return response()->json(['message' => 'Categories imported.', 'imported' => $imported]);
        }

        return back()->with('success', "Imported {$imported} categories successfully.");
    }

    private function wantsRawJson(Request $request): bool
    {
        return $request->expectsJson() && ! $request->header('X-Inertia');
    }
}
