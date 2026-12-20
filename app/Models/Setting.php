<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class Setting extends Model
{
    use HasFactory;

    protected $table = 'addon_settings';

    public $incrementing = false;
    protected $keyType = 'string';

    protected $fillable = [
        'key_name',
        'live_values',
        'test_values',
        'settings_type',
        'mode',
        'is_active',
        'additional_data',
    ];

    protected function casts(): array
    {
        return [
            'is_active' => 'boolean',
        ];
    }
}
