<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class PharmacyItemDetails extends Model
{
    use HasFactory;

    protected $table = 'pharmacy_item_details';

    protected $fillable = [
        'item_id',
        'strength',
        'common_condition_id',
        'medicine_form_id',
        'is_basic',
        'temp_product_id',
        'is_prescription_required',
        'unit_value',
        'manufacturer',
        'is_rejected',
        'note',
    ];

    protected function casts(): array
    {
        return [
            'is_basic' => 'boolean',
            'is_prescription_required' => 'boolean',
            'is_rejected' => 'boolean',
        ];
    }
}
