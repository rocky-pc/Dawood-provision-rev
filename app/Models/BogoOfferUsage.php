<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class BogoOfferUsage extends Model
{
    use HasFactory;

    protected $table = 'bogo_offer_usages';

    protected $fillable = [
        'bogo_offer_id',
        'order_id',
        'user_id',
        'is_guest',
        'phone',
        'quantity',
    ];

    protected function casts(): array
    {
        return [
            'is_guest' => 'boolean',
            'quantity' => 'integer',
        ];
    }
}
