<?php

namespace App\Http\Controllers\Admin\Erp;

use App\Http\Controllers\Controller;
use App\Models\ErpApiToken;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Inertia\Response;

class ErpIntegrationController extends Controller
{
    public function index(Request $request): Response
    {
        $search = trim((string) $request->query('search', ''));

        $tokens = ErpApiToken::query()
            ->when($search !== '', fn ($q) => $q->where('name', 'like', "%{$search}%"))
            ->orderByDesc('id')
            ->get()
            ->map(fn (ErpApiToken $t) => [
                'id' => $t->id,
                'name' => $t->name,
                'api_key' => $t->api_key,
                'webhook_url' => $t->webhook_url,
                'is_active' => (bool) $t->is_active,
                'last_used_at' => $t->last_used_at?->toDateTimeString(),
                'webhook_last_dispatched_at' => $t->webhook_last_dispatched_at?->toDateTimeString(),
                'created_at' => $t->created_at?->toDateTimeString(),
            ]);

        return Inertia::render('Settings/ErpIntegration', [
            'tokens' => $tokens,
            'newCredentials' => $request->session()->get('new_credentials'),
            'filters' => [
                'search' => $search,
            ],
        ]);
    }

    public function store(Request $request): RedirectResponse|JsonResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:100'],
            'webhook_url' => ['nullable', 'url', 'max:500'],
        ]);

        $apiKey = 'dp_erp_'.Str::random(32);
        $plainSecret = Str::random(48);

        $token = ErpApiToken::query()->create([
            'name' => trim($data['name']),
            'api_key' => $apiKey,
            'api_secret' => hash('sha256', $plainSecret),
            'webhook_url' => $data['webhook_url'] ?? null,
            'is_active' => true,
        ]);

        $credentials = [
            'id' => $token->id,
            'name' => $token->name,
            'api_key' => $apiKey,
            'api_secret' => $plainSecret,
            'webhook_url' => $token->webhook_url,
        ];

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'ok' => true,
                'message' => 'ERP API token generated. Copy the secret now; it will not be shown again.',
                'token' => $token,
                'credentials' => $credentials,
            ], 201);
        }

        return back()
            ->with('new_credentials', $credentials)
            ->with('success', 'ERP API token generated successfully.');
    }

    public function updateWebhook(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $token = ErpApiToken::query()->findOrFail($id);

        $data = $request->validate([
            'webhook_url' => ['nullable', 'url', 'max:500'],
            'dispatch_test' => ['nullable', 'boolean'],
        ]);

        $token->webhook_url = $data['webhook_url'] ?? null;
        $token->save();

        $dispatchResult = null;
        if (! empty($data['dispatch_test']) && ! empty($token->webhook_url)) {
            $dispatchResult = $this->dispatchWebhookPing($token);
        }

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'ok' => true,
                'message' => 'ERP webhook updated successfully.',
                'token' => $token->fresh(),
                'webhook_dispatch' => $dispatchResult,
            ]);
        }

        return back()->with('success', 'ERP webhook updated successfully.');
    }

    public function revoke(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $token = ErpApiToken::query()->findOrFail($id);
        $token->is_active = false;
        $token->save();

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'ok' => true,
                'message' => 'ERP API token revoked.',
                'token' => $token,
            ]);
        }

        return back()->with('success', 'ERP API token revoked.');
    }

    public function destroy(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $token = ErpApiToken::query()->findOrFail($id);
        $token->delete();

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'ok' => true,
                'message' => 'ERP API token deleted.',
            ]);
        }

        return back()->with('success', 'ERP API token deleted.');
    }

    private function dispatchWebhookPing(ErpApiToken $token): array
    {
        $body = json_encode([
            'product' => 'dawood-provision',
            'event' => 'erp.ping',
            'data' => ['token_id' => $token->id, 'timestamp' => now()->toIso8601String()],
        ], JSON_UNESCAPED_SLASHES);

        $signature = 'sha256='.hash_hmac('sha256', (string) $body, (string) $token->api_secret);

        try {
            $response = Http::withHeaders([
                'X-Webhook-Key' => $token->api_key,
                'X-Webhook-Signature' => $signature,
                'X-Webhook-Event' => 'erp.ping',
                'Content-Type' => 'application/json',
                'Accept' => 'application/json',
            ])
                ->timeout(5)
                ->connectTimeout(3)
                ->withBody((string) $body, 'application/json')
                ->post(rtrim((string) $token->webhook_url, '/'));

            $token->forceFill(['webhook_last_dispatched_at' => now()])->save();

            return [
                'ok' => $response->successful(),
                'status' => $response->status(),
            ];
        } catch (\Throwable $e) {
            return [
                'ok' => false,
                'status' => 0,
                'error' => $e->getMessage(),
            ];
        }
    }

    private function wantsRawJson(Request $request): bool
    {
        return $request->expectsJson() && ! $request->header('X-Inertia');
    }
}
