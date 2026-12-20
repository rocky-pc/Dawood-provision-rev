<?php

namespace App\Services\Auth;

use App\Models\BusinessSetting;
use Gregwar\Captcha\CaptchaBuilder;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Session;

class RecaptchaService
{
    private const FALLBACK_CACHE_KEY = 'recaptcha_verdict_for_site_key';
    private const FALLBACK_TTL_SECONDS = 43200; // 12 hours

    public function config(): array
    {
        $row = BusinessSetting::query()->where('key', 'recaptcha')->first();
        $decoded = $row ? json_decode((string) $row->value, true) : null;

        return [
            'status' => (int) ($decoded['status'] ?? 0),
            'site_key' => (string) ($decoded['site_key'] ?? ''),
            'secret_key' => (string) ($decoded['secret_key'] ?? ''),
        ];
    }

    public function isGoogleRecaptchaActive(): bool
    {
        $cfg = $this->config();
        if ($cfg['status'] !== 1 || $cfg['site_key'] === '' || $cfg['secret_key'] === '') {
            return false;
        }

        return ! Cache::has(self::FALLBACK_CACHE_KEY);
    }

    public function generateBuiltInCaptcha(): array
    {
        $builder = new CaptchaBuilder();
        $builder->setBackgroundColor(248, 250, 252);
        $builder->setMaxAngle(12);
        $builder->setMaxBehindLines(1);
        $builder->setMaxFrontLines(1);
        $builder->build(180, 48);

        $phrase = $builder->getPhrase();
        Session::put('six_captcha', strtolower($phrase));

        return [
            'image' => $builder->inline(),
            'prefill' => app()->environment('local', 'testing') ? $phrase : null,
        ];
    }

    public function verify(Request $request): bool
    {
        if (! $this->isGoogleRecaptchaActive()) {
            $expected = strtolower((string) Session::get('six_captcha', ''));
            $provided = strtolower(trim((string) $request->input('custome_recaptcha', $request->input('captcha', ''))));
            if ($expected === '' || $provided === '') {
                return false;
            }
            return hash_equals($expected, $provided);
        }

        $token = (string) $request->input('g-recaptcha-response', '');
        if ($token === '') {
            return false;
        }

        $cfg = $this->config();
        try {
            $response = Http::timeout(8)->asForm()->post('https://www.google.com/recaptcha/api/siteverify', [
                'secret' => $cfg['secret_key'],
                'response' => $token,
                'remoteip' => $request->ip(),
            ]);

            if (! $response->successful()) {
                $this->fallBackToBuiltIn();
                return true;
            }

            $body = $response->json();
            $errors = $body['error-codes'] ?? [];
            $configErrors = ['missing-input-secret', 'invalid-input-secret', 'invalid-keys', 'bad-request', 'browser-error'];
            if (! empty(array_intersect($errors, $configErrors))) {
                $this->fallBackToBuiltIn();
                return true;
            }

            return (bool) ($body['success'] ?? false);
        } catch (\Throwable) {
            $this->fallBackToBuiltIn();
            return true;
        }
    }

    public function fallBackToBuiltIn(): void
    {
        Cache::put(self::FALLBACK_CACHE_KEY, true, self::FALLBACK_TTL_SECONDS);
    }
}
