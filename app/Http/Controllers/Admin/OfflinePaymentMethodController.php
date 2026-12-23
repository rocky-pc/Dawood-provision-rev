<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\BusinessSetting;
use App\Models\OfflinePaymentMethod;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class OfflinePaymentMethodController extends Controller
{
    public function index(Request $request): Response
    {
        $status = $request->query('status', 'all');
        $search = trim((string) $request->query('search', ''));

        $methods = OfflinePaymentMethod::query()
            ->when($status !== 'all' && $status !== '', fn ($q) => $q->where('status', (int) $status))
            ->when($search !== '', fn ($q) => $q->where('method_name', 'like', "%{$search}%"))
            ->orderByDesc('id')
            ->get()
            ->map(function (OfflinePaymentMethod $method): array {
                return [
                    'id' => $method->id,
                    'method_name' => $method->method_name,
                    'method_fields' => json_decode((string) $method->method_fields, true) ?: [],
                    'method_informations' => json_decode((string) $method->method_informations, true) ?: [],
                    'status' => (int) $method->status,
                    'created_at' => $method->created_at?->toDateTimeString(),
                ];
            });

        return Inertia::render('Settings/OfflinePayment', [
            'methods' => $methods,
            'offlinePaymentStatus' => (int) BusinessSetting::getValue('offline_payment_status', 0),
            'filters' => [
                'status' => $status,
                'search' => $search,
            ],
        ]);
    }

    public function store(Request $request): RedirectResponse|JsonResponse
    {
        $data = $request->validate([
            'method_name' => ['required', 'string', 'max:255'],
            'method_fields' => ['required'],
            'method_informations' => ['required'],
            'status' => ['nullable', 'integer', 'in:0,1'],
        ]);

        $method = OfflinePaymentMethod::query()->create([
            'method_name' => trim($data['method_name']),
            'method_fields' => $this->encodePayload($data['method_fields']),
            'method_informations' => $this->encodePayload($data['method_informations']),
            'status' => $data['status'] ?? 1,
        ]);

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'ok' => true,
                'message' => 'Offline payment method created.',
                'method' => $method,
            ], 201);
        }

        return back()->with('success', 'Offline payment method created.');
    }

    public function update(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $method = OfflinePaymentMethod::query()->findOrFail($id);

        $data = $request->validate([
            'method_name' => ['required', 'string', 'max:255'],
            'method_fields' => ['required'],
            'method_informations' => ['required'],
            'status' => ['nullable', 'integer', 'in:0,1'],
        ]);

        $method->method_name = trim($data['method_name']);
        $method->method_fields = $this->encodePayload($data['method_fields']);
        $method->method_informations = $this->encodePayload($data['method_informations']);
        if (array_key_exists('status', $data)) {
            $method->status = (int) $data['status'];
        }
        $method->save();

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'ok' => true,
                'message' => 'Offline payment method updated.',
                'method' => $method,
            ]);
        }

        return back()->with('success', 'Offline payment method updated.');
    }

    public function status(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $method = OfflinePaymentMethod::query()->findOrFail($id);
        $method->status = (int) $method->status === 1 ? 0 : 1;
        $method->save();

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'ok' => true,
                'status' => (int) $method->status,
                'method' => $method,
            ]);
        }

        return back()->with('success', 'Offline payment method status updated.');
    }

    public function destroy(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $method = OfflinePaymentMethod::query()->findOrFail($id);
        $method->delete();

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'ok' => true,
                'message' => 'Offline payment method deleted.',
            ]);
        }

        return back()->with('success', 'Offline payment method deleted.');
    }

    private function encodePayload(mixed $payload): string
    {
        if (is_string($payload)) {
            $decoded = json_decode($payload, true);

            return is_array($decoded) ? json_encode($decoded) : json_encode([$payload]);
        }

        return json_encode(is_array($payload) ? $payload : []);
    }

    private function wantsRawJson(Request $request): bool
    {
        return $request->expectsJson() && ! $request->header('X-Inertia');
    }
}
