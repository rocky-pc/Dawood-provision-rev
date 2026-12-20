<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class PrescriptionRequest extends Model
{
    use HasFactory;

    protected $table = 'prescription_requests';

    protected $fillable = [
        'user_id',
        'module_id',
        'zone_id',
        'order_type',
        'images',
        'instructions',
        'address',
        'latitude',
        'longitude',
        'status',
        'assigned_store_id',
        'assigned_at',
        'cancelled_at',
    ];

    protected function casts(): array
    {
        return [
            'images' => 'array',
            'address' => 'array',
            'assigned_at' => 'datetime',
            'cancelled_at' => 'datetime',
        ];
    }
}
