<?php

namespace App\Http\Controllers\Admin\Item;

use App\Http\Controllers\Controller;
use App\Models\CommonCondition;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class CommonConditionController extends Controller
{
    public function index(Request $request): Response
    {
        $search = trim((string) $request->query('search', ''));

        $conditions = CommonCondition::query()
            ->when($search !== '', fn ($q) => $q->where('name', 'like', "%{$search}%"))
            ->orderByDesc('id')
            ->paginate(20)
            ->withQueryString();

        return Inertia::render('Pharmacy/CommonConditions', [
            'conditions' => $conditions,
            'filters' => ['search' => $search],
        ]);
    }

    public function store(Request $request): RedirectResponse|JsonResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:255', 'unique:common_conditions,name'],
            'status' => ['nullable', 'boolean'],
        ]);

        $condition = CommonCondition::query()->create([
            'name' => $data['name'],
            'slug' => Str::slug($data['name']) . '-' . Str::lower(Str::random(4)),
            'status' => array_key_exists('status', $data) ? (bool) $data['status'] : true,
        ]);

        if ($this->wantsRawJson($request)) {
            return response()->json(['message' => 'Common condition created.', 'condition' => $condition], 201);
        }

        return back()->with('success', 'Common condition created.');
    }

    public function update(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $condition = CommonCondition::query()->findOrFail($id);

        $data = $request->validate([
            'name' => ['required', 'string', 'max:255', Rule::unique('common_conditions', 'name')->ignore($condition->id)],
            'status' => ['nullable', 'boolean'],
        ]);

        $condition->update([
            'name' => $data['name'],
            'status' => array_key_exists('status', $data) ? (bool) $data['status'] : $condition->status,
        ]);

        if ($this->wantsRawJson($request)) {
            return response()->json(['message' => 'Common condition updated.', 'condition' => $condition->fresh()]);
        }

        return back()->with('success', 'Common condition updated.');
    }

    public function status(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $condition = CommonCondition::query()->findOrFail($id);
        $data = $request->validate(['status' => ['nullable', 'boolean']]);

        $condition->status = array_key_exists('status', $data) ? (bool) $data['status'] : ! $condition->status;
        $condition->save();

        if ($this->wantsRawJson($request)) {
            return response()->json(['ok' => true, 'status' => (bool) $condition->status]);
        }

        return back()->with('success', 'Common condition status updated.');
    }

    public function destroy(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $condition = CommonCondition::query()->findOrFail($id);
        $condition->delete();

        if ($this->wantsRawJson($request)) {
            return response()->json(['ok' => true, 'message' => 'Common condition deleted.']);
        }

        return back()->with('success', 'Common condition deleted.');
    }

    private function wantsRawJson(Request $request): bool
    {
        return $request->expectsJson() && ! $request->header('X-Inertia');
    }
}
