<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class DeliveryRuleDimensionCharge extends Model
{
    use HasFactory;

    protected $table = 'delivery_rule_dimension_charges';

    protected $fillable = [
        'delivery_rule_id',
        'dimension_id',
        'charge',
    ];

    protected function casts(): array
    {
        return [
            'charge' => 'float',
        ];
    }
}
