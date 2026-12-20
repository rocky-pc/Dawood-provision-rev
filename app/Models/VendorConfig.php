<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class VendorConfig extends Model
{
    use HasFactory;

    protected $table = 'vendor_configs';

    protected $fillable = [
        'vendor_id',
        'website_builder_status',
        'store_specific_hours',
        'item_section',
        'reviews_section',
        'pos_system',
        'self_delivery_system',
        'can_edit_order',
    ];

    protected function casts(): array
    {
        return [
            'website_builder_status' => 'boolean',
            'store_specific_hours' => 'boolean',
            'item_section' => 'boolean',
            'reviews_section' => 'boolean',
            'pos_system' => 'boolean',
            'self_delivery_system' => 'boolean',
            'can_edit_order' => 'boolean',
        ];
    }
}
