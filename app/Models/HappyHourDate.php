<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class HappyHourDate extends Model
{
    use HasFactory;

    protected $table = 'happy_hour_dates';

    protected $fillable = [
        'happy_hour_id',
        'module_id',
        'applicable_date',
        'start_time',
        'end_time',
        'status',
    ];

    protected function casts(): array
    {
        return [
            'applicable_date' => 'date',
            'status' => 'boolean',
        ];
    }
}
