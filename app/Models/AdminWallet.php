<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class AdminWallet extends Model
{
    use HasFactory;

    protected $table = 'admin_wallets';

    protected $fillable = [
        'admin_id',
        'total_commission_earning',
        'digital_received',
        'manual_received',
        'delivery_charge',
    ];

    protected function casts(): array
    {
        return [
            'total_commission_earning' => 'float',
            'digital_received' => 'float',
            'manual_received' => 'float',
            'delivery_charge' => 'float',
        ];
    }
}
