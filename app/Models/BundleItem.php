<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class BundleItem extends Model
{
    use HasFactory;

    protected $table = 'bundle_items';

    protected $fillable = [
        'bundle_id',
        'item_id',
        'quantity',
        'item_name',
        'item_image',
        'unit_price',
        'variations',
        'add_on_ids',
        'add_on_qtys',
        'service_id',
        'item_price',
    ];

    protected function casts(): array
    {
        return [
            'quantity' => 'integer',
            'unit_price' => 'float',
            'variations' => 'array',
            'add_on_ids' => 'array',
            'add_on_qtys' => 'array',
            'item_price' => 'float',
        ];
    }
}
