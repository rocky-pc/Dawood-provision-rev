<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class PrescriptionOfferItem extends Model
{
    use HasFactory;

    protected $table = 'prescription_offer_items';

    protected $fillable = [
        'prescription_offer_id',
        'parent_id',
        'type',
        'item_id',
        'variant',
        'name',
        'quantity',
        'price',
        'discount',
        'discount_type',
    ];

    protected function casts(): array
    {
        return [
            'quantity' => 'integer',
            'price' => 'float',
            'discount' => 'float',
        ];
    }
}
