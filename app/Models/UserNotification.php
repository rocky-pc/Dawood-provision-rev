<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class UserNotification extends Model
{
    use HasFactory;

    protected $table = 'user_notifications';

    protected $fillable = [
        'data',
        'status',
        'user_id',
        'vendor_id',
        'delivery_man_id',
        'order_type',
        'serviceman_id',
        'store_id',
    ];

    protected function casts(): array
    {
        return [
            'status' => 'boolean',
        ];
    }
}
