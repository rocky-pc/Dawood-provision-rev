<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class LoyaltyPointTransaction extends Model
{
    use HasFactory;

    protected $table = 'loyalty_point_transactions';

    protected $fillable = [
        'user_id',
        'transaction_id',
        'credit',
        'debit',
        'balance',
        'reference',
        'transaction_type',
    ];

    protected function casts(): array
    {
        return [
            'credit' => 'float',
            'debit' => 'float',
            'balance' => 'float',
        ];
    }
}
