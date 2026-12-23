<?php

namespace App\Http\Controllers\Admin\Promotion;

use App\Http\Controllers\Controller;
use App\Models\CashBack;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class CashBackController extends Controller
{
    public function index(Request $request): Response
    {
        $search = trim((string) $request->query('search', ''));

        $cashBacks = CashBack::query()
            ->when($search !== '', fn ($q) => $q->where('title', 'like', "%{$search}%"))
            ->orderByDesc('id')
            ->paginate(20)
            ->withQueryString();

        return Inertia::render('Marketing/CashBack', [
            'cashBacks' => $cashBacks,
            'customers' => User::query()->where('status', true)->orderBy('f_name')->limit(200)->get(['id', 'f_name', 'l_name', 'phone']),
            'filters' => [
                'search' => $search,
            ],
        ]);
    }

    public function store(Request $request): RedirectResponse|JsonResponse
    {
        $data = $request->validate([
            'title' => ['required', 'string', 'max:255'],
            'customer_id' => ['nullable'],
            'cashback_type' => ['required', 'in:percentage,amount'],
            'same_user_limit' => ['nullable', 'integer', 'min:1'],
            'cashback_amount' => ['required', 'numeric', 'gt:0'],
            'min_purchase' => ['required', 'numeric', 'min:0'],
            'max_discount' => ['required_if:cashback_type,percentage', 'nullable', 'numeric', 'min:0'],
            'start_date' => ['required', 'date'],
            'end_date' => ['required', 'date', 'after_or_equal:start_date'],
            'status' => ['nullable', 'boolean'],
            'is_rental' => ['nullable', 'boolean'],
            'is_service' => ['nullable', 'boolean'],
        ]);

        if ($data['cashback_type'] === 'amount' && (float) $data['min_purchase'] > 0 && (float) $data['cashback_amount'] >= (float) $data['min_purchase']) {
            return $this->errorResponse(
                $request,
                'The cashback amount must be less than minimum purchase value.',
                422,
            );
        }

        $cashBack = CashBack::query()->create([
            'title' => $data['title'],
            'customer_id' => $this->encodeCustomerIds($data['customer_id'] ?? null),
            'cashback_type' => $data['cashback_type'],
            'same_user_limit' => (int) ($data['same_user_limit'] ?? 1),
            'total_used' => 0,
            'cashback_amount' => (float) $data['cashback_amount'],
            'min_purchase' => (float) $data['min_purchase'],
            'max_discount' => (float) ($data['max_discount'] ?? 0),
            'start_date' => $data['start_date'],
            'end_date' => $data['end_date'],
            'status' => array_key_exists('status', $data) ? (bool) $data['status'] : true,
            'is_rental' => (bool) ($data['is_rental'] ?? false),
            'is_service' => (bool) ($data['is_service'] ?? false),
        ]);

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'message' => 'CashBack offer created successfully.',
                'cashback' => $cashBack,
            ], 201);
        }

        return back()->with('success', 'CashBack offer created successfully.');
    }

    public function update(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $cashBack = CashBack::query()->findOrFail($id);

        $data = $request->validate([
            'title' => ['required', 'string', 'max:255'],
            'customer_id' => ['nullable'],
            'cashback_type' => ['required', 'in:percentage,amount'],
            'same_user_limit' => ['nullable', 'integer', 'min:1'],
            'cashback_amount' => ['required', 'numeric', 'gt:0'],
            'min_purchase' => ['required', 'numeric', 'min:0'],
            'max_discount' => ['required_if:cashback_type,percentage', 'nullable', 'numeric', 'min:0'],
            'start_date' => ['required', 'date'],
            'end_date' => ['required', 'date', 'after_or_equal:start_date'],
            'status' => ['nullable', 'boolean'],
            'is_rental' => ['nullable', 'boolean'],
            'is_service' => ['nullable', 'boolean'],
        ]);

        if ($data['cashback_type'] === 'amount' && (float) $data['min_purchase'] > 0 && (float) $data['cashback_amount'] >= (float) $data['min_purchase']) {
            return $this->errorResponse(
                $request,
                'The cashback amount must be less than minimum purchase value.',
                422,
            );
        }

        $cashBack->update([
            'title' => $data['title'],
            'customer_id' => array_key_exists('customer_id', $data)
                ? $this->encodeCustomerIds($data['customer_id'])
                : $cashBack->customer_id,
            'cashback_type' => $data['cashback_type'],
            'same_user_limit' => (int) ($data['same_user_limit'] ?? $cashBack->same_user_limit),
            'cashback_amount' => (float) $data['cashback_amount'],
            'min_purchase' => (float) $data['min_purchase'],
            'max_discount' => (float) ($data['max_discount'] ?? 0),
            'start_date' => $data['start_date'],
            'end_date' => $data['end_date'],
            'status' => array_key_exists('status', $data) ? (bool) $data['status'] : $cashBack->status,
            'is_rental' => array_key_exists('is_rental', $data) ? (bool) $data['is_rental'] : $cashBack->is_rental,
            'is_service' => array_key_exists('is_service', $data) ? (bool) $data['is_service'] : $cashBack->is_service,
        ]);

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'message' => 'CashBack offer updated successfully.',
                'cashback' => $cashBack->fresh(),
            ]);
        }

        return back()->with('success', 'CashBack offer updated successfully.');
    }

    public function status(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $cashBack = CashBack::query()->findOrFail($id);
        $data = $request->validate(['status' => ['nullable', 'boolean']]);

        $cashBack->status = array_key_exists('status', $data) ? (bool) $data['status'] : ! $cashBack->status;
        $cashBack->save();

        if ($this->wantsRawJson($request)) {
            return response()->json(['ok' => true, 'status' => (bool) $cashBack->status]);
        }

        return back()->with('success', 'CashBack status updated.');
    }

    public function destroy(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $cashBack = CashBack::query()->findOrFail($id);
        $cashBack->delete();

        if ($this->wantsRawJson($request)) {
            return response()->json(['ok' => true, 'message' => 'CashBack offer deleted.']);
        }

        return back()->with('success', 'CashBack offer deleted.');
    }

    private function encodeCustomerIds(mixed $value): string
    {
        if ($value === null || $value === '' || $value === []) {
            return '["all"]';
        }

        if (is_string($value) && str_starts_with(trim($value), '[')) {
            return $value;
        }

        return json_encode(is_array($value) ? array_map('strval', array_values($value)) : [(string) $value]);
    }

    private function errorResponse(Request $request, string $message, int $status): RedirectResponse|JsonResponse
    {
        if ($this->wantsRawJson($request)) {
            return response()->json(['message' => $message], $status);
        }

        return back()->withErrors(['error' => $message]);
    }

    private function wantsRawJson(Request $request): bool
    {
        return $request->expectsJson() && ! $request->header('X-Inertia');
    }
}
