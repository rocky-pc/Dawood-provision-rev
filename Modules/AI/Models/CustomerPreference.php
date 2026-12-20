<?php

namespace Modules\AI\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class CustomerPreference extends Model
{
    use HasFactory;

    protected $table = 'customer_preferences';

    protected $fillable = [
        'user_id',
        'preference_type',
        'reference_id',
        'score',
        'module_id',
    ];

    protected function casts(): array
    {
        return [
            'score' => 'float',
        ];
    }
}
