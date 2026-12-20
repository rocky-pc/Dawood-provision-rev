<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class StoreSchedule extends Model
{
    use HasFactory;

    protected $table = 'store_schedule';

    protected $fillable = [
        'store_id',
        'day',
        'opening_time',
        'closing_time',
    ];

    protected function casts(): array
    {
        return [
            'day' => 'integer',
        ];
    }
}
