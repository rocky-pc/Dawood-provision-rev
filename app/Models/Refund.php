<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class Refund extends Model
{
    use HasFactory;

    protected $table = 'refunds';

    protected $fillable = [
        'order_id',
        'user_id',
        'order_status',
        'image',
        'customer_reason',
        'customer_note',
        'admin_note',
        'refund_amount',
        'refund_status',
        'refund_method',
    ];

    protected function casts(): array
    {
        return [
            'refund_amount' => 'float',
        ];
    }
}
