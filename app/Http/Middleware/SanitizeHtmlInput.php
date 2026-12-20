<?php

namespace App\Http\Middleware;

use Closure;
use HTMLPurifier;
use HTMLPurifier_Config;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class SanitizeHtmlInput
{
    private const SKIP_KEYS = [
        'password',
        'current_password',
        'password_confirmation',
        'confirm_password',
        '_token',
    ];

    private const RICH_FIELD_PATTERN = '/description|desc|body|content|policy|terms|conditions|about|answer|template|page/i';

    private ?HTMLPurifier $purifier = null;

    public function handle(Request $request, Closure $next): Response
    {
        if ($request->isMethod('GET') || $request->isMethod('HEAD')) {
            return $next($request);
        }

        $input = $request->all();
        if (! empty($input)) {
            $request->merge($this->sanitizeArray($input));
        }

        return $next($request);
    }

    private function sanitizeArray(array $data): array
    {
        $sanitized = [];
        foreach ($data as $key => $value) {
            if (in_array((string) $key, self::SKIP_KEYS, true)) {
                $sanitized[$key] = $value;
                continue;
            }
            if (is_array($value)) {
                $sanitized[$key] = $this->sanitizeArray($value);
                continue;
            }
            if (is_string($value)) {
                $sanitized[$key] = preg_match(self::RICH_FIELD_PATTERN, (string) $key)
                    ? $this->purifyHtml($value)
                    : strip_tags($value);
                continue;
            }
            $sanitized[$key] = $value;
        }

        return $sanitized;
    }

    private function purifyHtml(string $html): string
    {
        if ($this->purifier === null) {
            $config = HTMLPurifier_Config::createDefault();
            $cachePath = storage_path('framework/cache/htmlpurifier');
            if (! is_dir($cachePath)) {
                @mkdir($cachePath, 0775, true);
            }
            $config->set('Cache.SerializerPath', $cachePath);
            $config->set('HTML.Allowed', 'p,br,strong,b,em,i,u,ul,ol,li,a[href|title|target],h1,h2,h3,h4,blockquote,table,thead,tbody,tr,th,td,span[style],img[src|alt|width|height]');
            $this->purifier = new HTMLPurifier($config);
        }

        return $this->purifier->purify($html);
    }
}
