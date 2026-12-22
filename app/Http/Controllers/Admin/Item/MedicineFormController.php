<?php

namespace App\Http\Controllers\Admin\Item;

use App\Http\Controllers\Controller;
use App\Models\MedicineForm;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class MedicineFormController extends Controller
{
    public function index(Request $request): Response
    {
        $search = trim((string) $request->query('search', ''));

        $forms = MedicineForm::query()
            ->when($search !== '', fn ($q) => $q->where('name', 'like', "%{$search}%"))
            ->orderByDesc('id')
            ->paginate(20)
            ->withQueryString();

        return Inertia::render('Pharmacy/MedicineForms', [
            'forms' => $forms,
            'filters' => ['search' => $search],
        ]);
    }

    public function store(Request $request): RedirectResponse|JsonResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:100', 'unique:medicine_forms,name'],
            'status' => ['nullable', 'boolean'],
        ]);

        $form = MedicineForm::query()->create([
            'name' => $data['name'],
            'status' => array_key_exists('status', $data) ? (bool) $data['status'] : true,
        ]);

        if ($this->wantsRawJson($request)) {
            return response()->json(['message' => 'Medicine form created.', 'form' => $form], 201);
        }

        return back()->with('success', 'Medicine form created.');
    }

    public function update(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $form = MedicineForm::query()->findOrFail($id);

        $data = $request->validate([
            'name' => ['required', 'string', 'max:100', Rule::unique('medicine_forms', 'name')->ignore($form->id)],
            'status' => ['nullable', 'boolean'],
        ]);

        $form->update([
            'name' => $data['name'],
            'status' => array_key_exists('status', $data) ? (bool) $data['status'] : $form->status,
        ]);

        if ($this->wantsRawJson($request)) {
            return response()->json(['message' => 'Medicine form updated.', 'form' => $form->fresh()]);
        }

        return back()->with('success', 'Medicine form updated.');
    }

    public function status(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $form = MedicineForm::query()->findOrFail($id);
        $data = $request->validate(['status' => ['nullable', 'boolean']]);

        $form->status = array_key_exists('status', $data) ? (bool) $data['status'] : ! $form->status;
        $form->save();

        if ($this->wantsRawJson($request)) {
            return response()->json(['ok' => true, 'status' => (bool) $form->status]);
        }

        return back()->with('success', 'Medicine form status updated.');
    }

    public function destroy(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $form = MedicineForm::query()->findOrFail($id);
        $form->delete();

        if ($this->wantsRawJson($request)) {
            return response()->json(['ok' => true, 'message' => 'Medicine form deleted.']);
        }

        return back()->with('success', 'Medicine form deleted.');
    }

    private function wantsRawJson(Request $request): bool
    {
        return $request->expectsJson() && ! $request->header('X-Inertia');
    }
}
