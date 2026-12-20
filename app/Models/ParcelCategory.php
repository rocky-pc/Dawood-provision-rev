<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class ParcelCategory extends Model
{
    use HasFactory;

    protected $table = 'parcel_categories';

    protected $fillable = [
        'image',
        'name',
        'description',
        'status',
        'orders_count',
        'module_id',
        'parcel_per_km_shipping_charge',
        'parcel_minimum_shipping_charge',
        'charge',
    ];

    protected function casts(): array
    {
        return [
            'status' => 'boolean',
            'orders_count' => 'integer',
            'parcel_per_km_shipping_charge' => 'float',
            'parcel_minimum_shipping_charge' => 'float',
            'charge' => 'float',
        ];
    }
}
