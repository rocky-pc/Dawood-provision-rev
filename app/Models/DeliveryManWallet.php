<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class DeliveryManWallet extends Model
{
    use HasFactory;

    protected $table = 'delivery_man_wallets';

    protected $fillable = [
        'delivery_man_id',
        'collected_cash',
        'total_earning',
        'total_withdrawn',
        'pending_withdraw',
    ];

    protected function casts(): array
    {
        return [
            'collected_cash' => 'float',
            'total_earning' => 'float',
            'total_withdrawn' => 'float',
            'pending_withdraw' => 'float',
        ];
    }
}
