<?php

namespace App\Rules;

use Closure;
use Illuminate\Contracts\Validation\ValidationRule;

class StrongPassword implements ValidationRule
{
    public static function rules(string $presence = 'required', array $extra = []): array
    {
        return array_merge([$presence, 'string', 'min:8', new self()], $extra);
    }

    public function validate(string $attribute, mixed $value, Closure $fail): void
    {
        $str = (string) $value;
        if (strlen($str) < 8) {
            $fail('The :attribute must be at least 8 characters.');
            return;
        }
        if (preg_match('/\s/', $str)) {
            $fail('The :attribute must not contain whitespace.');
            return;
        }
        if (! preg_match('/[A-Z]/', $str) || ! preg_match('/[a-z]/', $str) || ! preg_match('/[0-9]/', $str) || ! preg_match('/[^A-Za-z0-9]/', $str)) {
            $fail('The :attribute must contain uppercase, lowercase, number, and symbol characters.');
        }
    }
}
