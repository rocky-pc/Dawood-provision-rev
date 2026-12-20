<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class StoreConfig extends Model
{
    use HasFactory;

    protected $table = 'store_configs';

    protected $fillable = [
        'store_id',
        'is_recommended',
        'is_recommended_deleted',
        'halal_tag_status',
        'extra_packaging_status',
        'extra_packaging_amount',
        'minimum_stock_for_warning',
        'show_low_stock_count',
        'section_wise_ai_use_count',
        'image_wise_ai_use_count',
        'verified_seller',
        'has_seen_verified_badge_popup',
        'website_builder_status',
        'can_edit_order',
        'can_edit_booking',
        'instant_booking',
        'repeat_booking',
        'schedule_booking',
        'manage_service_setup',
        'show_reviews_provider_panel',
        'minimum_booking',
        'choose_service_location',
        'serviceman_can_cancel_booking',
        'repeat_order',
    ];

    protected function casts(): array
    {
        return [
            'is_recommended' => 'boolean',
            'is_recommended_deleted' => 'boolean',
            'halal_tag_status' => 'boolean',
            'extra_packaging_status' => 'boolean',
            'extra_packaging_amount' => 'float',
            'minimum_stock_for_warning' => 'integer',
            'show_low_stock_count' => 'boolean',
            'section_wise_ai_use_count' => 'integer',
            'image_wise_ai_use_count' => 'integer',
            'verified_seller' => 'boolean',
            'has_seen_verified_badge_popup' => 'boolean',
            'website_builder_status' => 'integer',
            'can_edit_order' => 'boolean',
            'can_edit_booking' => 'boolean',
            'instant_booking' => 'boolean',
            'repeat_booking' => 'boolean',
            'schedule_booking' => 'boolean',
            'manage_service_setup' => 'boolean',
            'show_reviews_provider_panel' => 'boolean',
            'minimum_booking' => 'float',
            'choose_service_location' => 'array',
            'serviceman_can_cancel_booking' => 'boolean',
            'repeat_order' => 'boolean',
        ];
    }
}
