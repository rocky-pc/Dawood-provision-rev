<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class BogoOfferStore extends Model
{
    use HasFactory;

    protected $table = 'bogo_offer_store';

    protected $fillable = [
        'bogo_offer_id',
        'store_id',
        'status',
        'rejection_reason',
        'requested_by',
        'rejected_by',
        'checked',
        'joined_at',
        'bundle_price',
        'combination_signature',
    ];

    protected function casts(): array
    {
        return [
            'checked' => 'boolean',
            'joined_at' => 'datetime',
            'bundle_price' => 'float',
        ];
    }
}
