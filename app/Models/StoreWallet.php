<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class StoreWallet extends Model
{
    use HasFactory;

    protected $table = 'store_wallets';

    protected $fillable = [
        'vendor_id',
        'total_earning',
        'total_withdrawn',
        'pending_withdraw',
        'collected_cash',
    ];

    protected function casts(): array
    {
        return [
            'total_earning' => 'float',
            'total_withdrawn' => 'float',
            'pending_withdraw' => 'float',
            'collected_cash' => 'float',
        ];
    }
}
