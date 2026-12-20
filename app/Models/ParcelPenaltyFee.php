<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class ParcelPenaltyFee extends Model
{
    use HasFactory;

    protected $table = 'parcel_penalty_fees';

    protected $fillable = [
        'transaction_id',
        'delivery_man_id',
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
