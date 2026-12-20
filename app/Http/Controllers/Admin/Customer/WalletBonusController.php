<?php

namespace App\Http\Controllers\Admin\Customer;

use App\Http\Controllers\Controller;
use App\Models\WalletBonus;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class WalletBonusController extends Controller
{
    public function index(Request $request): Response
    {
        $search = trim((string) $request->query('search', ''));

        $bonuses = WalletBonus::query()
            ->when($search !== '', fn ($q) => $q->where('title', 'like', "%{$search}%"))
            ->orderByDesc('id')
            ->paginate(20)
            ->withQueryString();

        return Inertia::render('Customers/WalletBonus', [
            'bonuses' => $bonuses,
            'filters' => ['search' => $search],
        ]);
    }

    public function store(Request $request): RedirectResponse|JsonResponse
    {
        $data = $request->validate([
            'title' => ['required', 'string', 'max:255'],
            'description' => ['nullable', 'string'],
            'bonus_type' => ['required', 'in:percentage,amount'],
            'bonus_amount' => ['required', 'numeric', 'gt:0'],
            'minimum_add_amount' => ['required', 'numeric', 'min:0'],
            'maximum_bonus_amount' => ['required_if:bonus_type,percentage', 'nullable', 'numeric', 'min:0'],
            'start_date' => ['required', 'date'],
            'end_date' => ['required', 'date', 'after_or_equal:start_date'],
            'status' => ['nullable', 'boolean'],
        ]);

        $bonus = WalletBonus::query()->create([
            'title' => $data['title'],
            'description' => $data['description'] ?? null,
            'bonus_type' => $data['bonus_type'],
            'bonus_amount' => (float) $data['bonus_amount'],
            'minimum_add_amount' => (float) $data['minimum_add_amount'],
            'maximum_bonus_amount' => (float) ($data['maximum_bonus_amount'] ?? 0),
            'start_date' => $data['start_date'],
            'end_date' => $data['end_date'],
            'status' => array_key_exists('status', $data) ? (bool) $data['status'] : true,
        ]);

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'message' => 'Wallet bonus created.',
                'bonus' => $bonus,
            ], 201);
        }

        return back()->with('success', 'Wallet bonus created.');
    }

    public function update(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $bonus = WalletBonus::query()->findOrFail($id);

        $data = $request->validate([
            'title' => ['required', 'string', 'max:255'],
            'description' => ['nullable', 'string'],
            'bonus_type' => ['required', 'in:percentage,amount'],
            'bonus_amount' => ['required', 'numeric', 'gt:0'],
            'minimum_add_amount' => ['required', 'numeric', 'min:0'],
            'maximum_bonus_amount' => ['required_if:bonus_type,percentage', 'nullable', 'numeric', 'min:0'],
            'start_date' => ['required', 'date'],
            'end_date' => ['required', 'date', 'after_or_equal:start_date'],
            'status' => ['nullable', 'boolean'],
        ]);

        $bonus->update([
            'title' => $data['title'],
            'description' => $data['description'] ?? null,
            'bonus_type' => $data['bonus_type'],
            'bonus_amount' => (float) $data['bonus_amount'],
            'minimum_add_amount' => (float) $data['minimum_add_amount'],
            'maximum_bonus_amount' => (float) ($data['maximum_bonus_amount'] ?? 0),
            'start_date' => $data['start_date'],
            'end_date' => $data['end_date'],
            'status' => array_key_exists('status', $data) ? (bool) $data['status'] : $bonus->status,
        ]);

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'message' => 'Wallet bonus updated.',
                'bonus' => $bonus->fresh(),
            ]);
        }

        return back()->with('success', 'Wallet bonus updated.');
    }

    public function status(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $bonus = WalletBonus::query()->findOrFail($id);

        $data = $request->validate([
            'status' => ['nullable', 'boolean'],
        ]);

        $bonus->status = array_key_exists('status', $data) ? (bool) $data['status'] : ! $bonus->status;
        $bonus->save();

        if ($this->wantsRawJson($request)) {
            return response()->json(['ok' => true, 'status' => (bool) $bonus->status]);
        }

        return back()->with('success', 'Wallet bonus status updated.');
    }

    public function destroy(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $bonus = WalletBonus::query()->findOrFail($id);
        $bonus->delete();

        if ($this->wantsRawJson($request)) {
            return response()->json(['message' => 'Wallet bonus deleted.']);
        }

        return back()->with('success', 'Wallet bonus deleted.');
    }

    private function wantsRawJson(Request $request): bool
    {
        return $request->expectsJson() && ! $request->header('X-Inertia');
    }
}
