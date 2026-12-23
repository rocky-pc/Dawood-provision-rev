<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\BusinessSetting;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class LanguageController extends Controller
{
    public function index(Request $request): Response
    {
        $languages = $this->getLanguages();
        $selectedCode = (string) $request->query('lang', $languages[0]['code'] ?? 'en');
        $translations = $this->getTranslations($selectedCode);

        return Inertia::render('Settings/SystemConfig', [
            'activeTab' => 'language',
            'languages' => $languages,
            'selectedLanguage' => $selectedCode,
            'translations' => $translations,
            'summary' => [
                'total' => count($languages),
                'active' => count(array_filter($languages, fn ($l) => ! empty($l['status']))),
            ],
        ]);
    }

    public function add(Request $request): RedirectResponse|JsonResponse
    {
        $data = $request->validate([
            'code' => ['required', 'string', 'max:15', 'regex:/^[a-zA-Z_-]+$/'],
            'label' => ['nullable', 'string', 'max:100'],
            'direction' => ['required', 'string', 'in:ltr,rtl'],
        ]);

        $code = strtolower(trim($data['code']));
        $languages = $this->getLanguages();

        foreach ($languages as $lang) {
            if (($lang['code'] ?? '') === $code) {
                $msg = "Language '{$code}' already exists.";
                if ($this->wantsRawJson($request)) {
                    return response()->json(['ok' => false, 'message' => $msg], 422);
                }

                return back()->with('error', $msg);
            }
        }

        $nextId = empty($languages) ? 1 : (max(array_column($languages, 'id')) + 1);
        $languages[] = [
            'id' => $nextId,
            'code' => $code,
            'label' => trim((string) ($data['label'] ?? strtoupper($code))),
            'direction' => $data['direction'],
            'status' => 1,
            'default' => false,
        ];

        BusinessSetting::setValue('system_language', $languages);

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'ok' => true,
                'message' => 'Language added successfully.',
                'languages' => $languages,
            ], 201);
        }

        return back()->with('success', 'Language added successfully.');
    }

    public function status(Request $request): RedirectResponse|JsonResponse
    {
        $data = $request->validate([
            'code' => ['required', 'string', 'max:15'],
            'default' => ['nullable', 'boolean'],
        ]);

        $code = strtolower(trim($data['code']));
        $languages = $this->getLanguages();
        $foundIndex = null;

        foreach ($languages as $idx => $lang) {
            if (($lang['code'] ?? '') === $code) {
                $foundIndex = $idx;
                break;
            }
        }

        if ($foundIndex === null) {
            return response()->json(['ok' => false, 'message' => 'Language not found.'], 404);
        }

        if (! empty($data['default'])) {
            foreach ($languages as $idx => $lang) {
                $languages[$idx]['default'] = ($idx === $foundIndex);
                if ($idx === $foundIndex) {
                    $languages[$idx]['status'] = 1;
                }
            }
        } else {
            if (! empty($languages[$foundIndex]['default'])) {
                $msg = 'Default language cannot be disabled.';
                if ($this->wantsRawJson($request)) {
                    return response()->json(['ok' => false, 'message' => $msg], 422);
                }

                return back()->with('error', $msg);
            }
            $languages[$foundIndex]['status'] = ! empty($languages[$foundIndex]['status']) ? 0 : 1;
        }

        BusinessSetting::setValue('system_language', $languages);

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'ok' => true,
                'message' => 'Language status updated.',
                'language' => $languages[$foundIndex],
            ]);
        }

        return back()->with('success', 'Language status updated.');
    }

    public function translate(Request $request): RedirectResponse|JsonResponse
    {
        $data = $request->validate([
            'lang' => ['required', 'string', 'max:15', 'regex:/^[a-zA-Z_-]+$/'],
            'key' => ['required_without:translations', 'nullable', 'string', 'max:255'],
            'value' => ['required_with:key', 'nullable', 'string', 'max:2000'],
            'translations' => ['nullable', 'array'],
        ]);

        $code = strtolower(trim($data['lang']));
        $exists = collect($this->getLanguages())->contains(fn ($l) => ($l['code'] ?? '') === $code);
        if (! $exists) {
            return response()->json(['ok' => false, 'message' => 'Invalid language code.'], 422);
        }

        $dict = $this->getTranslations($code);

        if (! empty($data['key'])) {
            $dict[$data['key']] = (string) ($data['value'] ?? '');
        }

        if (! empty($data['translations']) && is_array($data['translations'])) {
            foreach ($data['translations'] as $k => $v) {
                if (is_string($k) && $k !== '') {
                    $dict[$k] = (string) ($v ?? '');
                }
            }
        }

        BusinessSetting::setValue("lang_translations_{$code}", $dict);

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'ok' => true,
                'message' => 'Translations saved successfully.',
                'lang' => $code,
                'count' => count($dict),
            ]);
        }

        return back()->with('success', 'Translations saved successfully.');
    }

    private function getLanguages(): array
    {
        $raw = BusinessSetting::getValue('system_language');
        $decoded = is_string($raw) ? json_decode($raw, true) : null;

        if (is_array($decoded) && ! empty($decoded)) {
            return array_values($decoded);
        }

        return [
            [
                'id' => 1,
                'code' => 'en',
                'label' => 'English',
                'direction' => 'ltr',
                'status' => 1,
                'default' => true,
            ],
        ];
    }

    private function getTranslations(string $code): array
    {
        $raw = BusinessSetting::getValue("lang_translations_{$code}");
        $decoded = is_string($raw) ? json_decode($raw, true) : null;

        return is_array($decoded) ? $decoded : [];
    }

    private function wantsRawJson(Request $request): bool
    {
        return $request->expectsJson() && ! $request->header('X-Inertia');
    }
}
