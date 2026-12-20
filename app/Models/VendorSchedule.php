<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class VendorSchedule extends Model
{
    use HasFactory;

    protected $table = 'vendor_schedules';

    protected $fillable = [
        'vendor_id',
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
