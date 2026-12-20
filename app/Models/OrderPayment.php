<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class OrderPayment extends Model
{
    use HasFactory;

    protected $table = 'order_payments';

    protected $fillable = [
        'order_id',
        'transaction_ref',
        'amount',
        'payment_status',
        'payment_method',
    ];

    protected function casts(): array
    {
        return [
            'amount' => 'float',
        ];
    }
}
