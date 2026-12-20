<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class SurgePriceDate extends Model
{
    use HasFactory;

    protected $table = 'surge_price_dates';

    protected $fillable = [
        'surge_price_id',
        'zone_id',
        'module_id',
        'status',
        'applicable_date',
        'start_time',
        'end_time',
    ];

    protected function casts(): array
    {
        return [
            'status' => 'boolean',
            'applicable_date' => 'date',
        ];
    }
}
