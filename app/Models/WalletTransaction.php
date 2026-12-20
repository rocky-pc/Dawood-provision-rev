<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class WalletTransaction extends Model
{
    use HasFactory;

    protected $table = 'wallet_transactions';

    protected $fillable = [
        'user_id',
        'transaction_id',
        'credit',
        'debit',
        'admin_bonus',
        'balance',
        'transaction_type',
        'reference',
    ];

    protected function casts(): array
    {
        return [
            'credit' => 'float',
            'debit' => 'float',
            'admin_bonus' => 'float',
            'balance' => 'float',
        ];
    }
}
