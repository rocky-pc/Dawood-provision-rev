<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\WithdrawalMethod;
use App\Services\Payment\WithdrawalMethodService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class WithdrawalMethodController extends Controller
{
    public function __construct(private readonly WithdrawalMethodService $methodService)
    {
    }

    public function list(Request $request): Response
    {
        $search = trim((string) $request->query('search', ''));

        return Inertia::render('Finance/WithdrawalMethods', [
            'withdrawalMethods' => $this->methodService->list($search),
            'summary' => $this->methodService->summary(),
            'filters' => [
                'search' => $search,
            ],
        ]);
    }

    public function store(Request $request): RedirectResponse|JsonResponse
    {
        $data = $request->validate([
            'method_name' => ['required', 'string', 'max:255'],
            'is_default' => ['nullable', 'boolean'],
            'is_active' => ['nullable', 'boolean'],
            'fields' => ['nullable', 'array'],
            'fields.*.input_type' => ['nullable', 'string', 'max:50'],
            'fields.*.input_name' => ['nullable', 'string', 'max:100'],
            'fields.*.placeholder' => ['nullable', 'string', 'max:255'],
            'fields.*.is_required' => ['nullable', 'boolean'],
            'field_name' => ['nullable', 'array'],
            'field_name.*' => ['string', 'max:100'],
            'field_type' => ['nullable', 'array'],
            'placeholder_text' => ['nullable', 'array'],
            'is_required' => ['nullable', 'array'],
            'method_fields' => ['nullable'],
        ]);

        $method = $this->methodService->create($data);

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'ok' => true,
                'message' => 'Withdrawal method saved successfully.',
                'withdrawal_method' => $method,
            ], 201);
        }

        return back()->with('success', 'Withdrawal method saved successfully.');
    }

    public function update(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $method = WithdrawalMethod::query()->findOrFail($id);

        $data = $request->validate([
            'method_name' => ['required', 'string', 'max:255'],
            'is_default' => ['nullable', 'boolean'],
            'is_active' => ['nullable', 'boolean'],
            'fields' => ['nullable', 'array'],
            'fields.*.input_type' => ['nullable', 'string', 'max:50'],
            'fields.*.input_name' => ['nullable', 'string', 'max:100'],
            'fields.*.placeholder' => ['nullable', 'string', 'max:255'],
            'fields.*.is_required' => ['nullable', 'boolean'],
            'field_name' => ['nullable', 'array'],
            'field_name.*' => ['string', 'max:100'],
            'field_type' => ['nullable', 'array'],
            'placeholder_text' => ['nullable', 'array'],
            'is_required' => ['nullable', 'array'],
            'method_fields' => ['nullable'],
        ]);

        $updated = $this->methodService->update($method, $data);

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'ok' => true,
                'message' => 'Withdrawal method updated successfully.',
                'withdrawal_method' => $updated,
            ]);
        }

        return back()->with('success', 'Withdrawal method updated successfully.');
    }

    public function status(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $method = WithdrawalMethod::query()->findOrFail($id);
        $updated = $this->methodService->toggleStatus($method);

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'ok' => true,
                'id' => $updated->id,
                'is_active' => (int) $updated->is_active,
                'message' => 'Withdrawal method status updated.',
            ]);
        }

        return back()->with('success', 'Withdrawal method status updated.');
    }

    public function setDefault(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $method = WithdrawalMethod::query()->findOrFail($id);
        $updated = $this->methodService->makeDefault($method);

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'ok' => true,
                'id' => $updated->id,
                'is_default' => (int) $updated->is_default,
                'message' => 'Default withdrawal method updated.',
            ]);
        }

        return back()->with('success', 'Default withdrawal method updated.');
    }

    public function destroy(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $method = WithdrawalMethod::query()->findOrFail($id);
        $this->methodService->delete($method);

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'ok' => true,
                'message' => 'Withdrawal method deleted.',
            ]);
        }

        return back()->with('success', 'Withdrawal method deleted.');
    }

    private function wantsRawJson(Request $request): bool
    {
        return $request->expectsJson() && ! $request->header('X-Inertia');
    }
}
