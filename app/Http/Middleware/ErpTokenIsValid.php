<?php

namespace App\Http\Middleware;

use App\Models\ErpApiToken;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class ErpTokenIsValid
{
    public function handle(Request $request, Closure $next): Response
    {
        $bearer = (string) $request->bearerToken();
        $secret = (string) $request->header('X-API-Secret', '');

        if ($bearer === '' || $secret === '') {
            return response()->json([
                'identical_code' => 'unauthorized_401',
                'message' => 'Missing ERP API credentials.',
                'content' => null,
                'errors' => [['code' => 'auth-001', 'message' => 'Unauthorized']],
            ], 401);
        }

        $token = ErpApiToken::query()
            ->where('api_key', $bearer)
            ->where('is_active', 1)
            ->first();

        if (! $token || ! hash_equals((string) $token->api_secret, hash('sha256', $secret))) {
            return response()->json([
                'identical_code' => 'unauthorized_401',
                'message' => 'Invalid ERP API credentials.',
                'content' => null,
                'errors' => [['code' => 'auth-001', 'message' => 'Unauthorized']],
            ], 401);
        }

        $token->forceFill(['last_used_at' => now()])->save();
        $request->attributes->set('erp_token', $token);

        return $next($request);
    }
}
