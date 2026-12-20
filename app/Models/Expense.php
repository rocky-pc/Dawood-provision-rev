<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class Expense extends Model
{
    use HasFactory;

    protected $table = 'expenses';

    protected $fillable = [
        'type',
        'amount',
        'order_id',
        'description',
        'created_by',
        'store_id',
        'delivery_man_id',
        'user_id',
        'trip_id',
        'ride_id',
        'service_booking_id',
    ];

    protected function casts(): array
    {
        return [
            'amount' => 'float',
        ];
    }
}
