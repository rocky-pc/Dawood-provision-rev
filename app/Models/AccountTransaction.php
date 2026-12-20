<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class AccountTransaction extends Model
{
    use HasFactory;

    protected $table = 'account_transactions';

    protected $fillable = [
        'from_type',
        'from_id',
        'current_balance',
        'amount',
        'method',
        'ref',
        'type',
        'created_by',
    ];

    protected function casts(): array
    {
        return [
            'current_balance' => 'float',
            'amount' => 'float',
        ];
    }
}
