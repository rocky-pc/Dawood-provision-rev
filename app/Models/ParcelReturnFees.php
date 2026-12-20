<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class ParcelReturnFees extends Model
{
    use HasFactory;

    protected $table = 'parcel_return_fees';

    protected $fillable = [
        'transaction_id',
        'delivery_man_id',
        'user_id',
        'order_id',
        'amount',
    ];

    protected function casts(): array
    {
        return [
            'amount' => 'float',
        ];
    }
}
