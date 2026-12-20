<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class WalletPayment extends Model
{
    use HasFactory;

    protected $table = 'wallet_payments';

    protected $fillable = [
        'user_id',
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
