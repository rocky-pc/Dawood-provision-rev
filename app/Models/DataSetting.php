<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class DataSetting extends Model
{
    use HasFactory;

    protected $table = 'data_settings';

    protected $fillable = [
        'key',
        'value',
        'type',
    ];

    public static function getValue(string $key, ?string $type = null, mixed $default = null): mixed
    {
        $query = static::query()->where('key', $key);
        if ($type !== null) {
            $query->where('type', $type);
        }

        $value = $query->value('value');

        return $value ?? $default;
    }

    public static function setValue(string $key, mixed $value, ?string $type = null): self
    {
        $stored = is_array($value) ? json_encode($value) : (string) $value;

        return static::query()->updateOrCreate(
            ['key' => $key, 'type' => $type],
            ['value' => $stored]
        );
    }
}
