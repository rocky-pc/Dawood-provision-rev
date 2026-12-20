<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class AnalyticScript extends Model
{
    use HasFactory;

    protected $table = 'analytic_scripts';

    protected $fillable = [
        'name',
        'type',
        'script_id',
        'script',
        'is_active',
    ];

    protected function casts(): array
    {
        return [
            'is_active' => 'boolean',
        ];
    }
}
