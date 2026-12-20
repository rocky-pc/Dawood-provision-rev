<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class WalletBonus extends Model
{
    use HasFactory;

    protected $table = 'wallet_bonuses';

    protected $fillable = [
        'title',
        'description',
        'bonus_type',
        'bonus_amount',
        'minimum_add_amount',
        'maximum_bonus_amount',
        'start_date',
        'end_date',
        'status',
    ];

    protected function casts(): array
    {
        return [
            'bonus_amount' => 'float',
            'minimum_add_amount' => 'float',
            'maximum_bonus_amount' => 'float',
            'start_date' => 'date',
            'end_date' => 'date',
            'status' => 'boolean',
        ];
    }
}
