<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\OrderCancelReason;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class OrderCancelReasonController extends Controller
{
    public function index(Request $request): Response
    {
        $userType = $request->query('user_type');
        $search = trim((string) $request->query('search', ''));

        $reasons = OrderCancelReason::query()
            ->when($userType && $userType !== 'all', fn ($q) => $q->where('user_type', $userType))
            ->when($search !== '', fn ($q) => $q->where('reason', 'like', "%{$search}%"))
            ->orderByDesc('id')
            ->paginate(25)
            ->withQueryString();

        return Inertia::render('Orders/CancelReasons', [
            'reasons' => $reasons,
            'filters' => [
                'user_type' => $userType ?? 'all',
                'search' => $search,
            ],
        ]);
    }

    public function store(Request $request): RedirectResponse|JsonResponse
    {
        $data = $request->validate([
            'reason' => ['required', 'string', 'max:255'],
            'user_type' => ['required', 'string', 'in:admin,customer,store,deliveryman'],
            'status' => ['nullable', 'boolean'],
        ]);

        $reason = OrderCancelReason::query()->create([
            'reason' => trim($data['reason']),
            'user_type' => $data['user_type'],
            'status' => array_key_exists('status', $data) ? (bool) $data['status'] : true,
        ]);

        if ($this->wantsRawJson($request)) {
            return response()->json(['ok' => true, 'message' => 'Cancellation reason added.', 'reason' => $reason], 201);
        }

        return back()->with('success', 'Cancellation reason added.');
    }

    public function update(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $reason = OrderCancelReason::query()->findOrFail($id);

        $data = $request->validate([
            'reason' => ['required', 'string', 'max:255'],
            'user_type' => ['required', 'string', 'in:admin,customer,store,deliveryman'],
            'status' => ['nullable', 'boolean'],
        ]);

        $reason->update([
            'reason' => trim($data['reason']),
            'user_type' => $data['user_type'],
            'status' => array_key_exists('status', $data) ? (bool) $data['status'] : $reason->status,
        ]);

        if ($this->wantsRawJson($request)) {
            return response()->json(['ok' => true, 'message' => 'Cancellation reason updated.', 'reason' => $reason]);
        }

        return back()->with('success', 'Cancellation reason updated.');
    }

    public function status(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $reason = OrderCancelReason::query()->findOrFail($id);
        $reason->status = $request->has('status')
            ? $request->boolean('status')
            : ! (bool) $reason->status;
        $reason->save();

        if ($this->wantsRawJson($request)) {
            return response()->json(['ok' => true, 'status' => (bool) $reason->status]);
        }

        return back()->with('success', 'Cancellation reason status updated.');
    }

    public function destroy(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $reason = OrderCancelReason::query()->findOrFail($id);
        $reason->delete();

        if ($this->wantsRawJson($request)) {
            return response()->json(['ok' => true, 'message' => 'Cancellation reason deleted.']);
        }

        return back()->with('success', 'Cancellation reason deleted.');
    }

    private function wantsRawJson(Request $request): bool
    {
        return $request->expectsJson() && ! $request->header('X-Inertia');
    }
}
