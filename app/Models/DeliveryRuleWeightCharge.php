<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class DeliveryRuleWeightCharge extends Model
{
    use HasFactory;

    protected $table = 'delivery_rule_weight_charges';

    protected $fillable = [
        'delivery_rule_id',
        'weight_id',
        'charge',
    ];

    protected function casts(): array
    {
        return [
            'charge' => 'float',
        ];
    }
}
