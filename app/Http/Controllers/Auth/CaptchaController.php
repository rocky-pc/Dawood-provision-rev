<?php

namespace App\Http\Controllers\Auth;

use App\Http\Controllers\Controller;
use App\Services\Auth\RecaptchaService;
use Illuminate\Http\JsonResponse;

class CaptchaController extends Controller
{
    public function __construct(private readonly RecaptchaService $recaptchaService)
    {
    }

    public function reload(): JsonResponse
    {
        return response()->json($this->recaptchaService->generateBuiltInCaptcha());
    }

    public function preflight(): JsonResponse
    {
        return response()->json([
            'google_active' => $this->recaptchaService->isGoogleRecaptchaActive(),
        ]);
    }
}
