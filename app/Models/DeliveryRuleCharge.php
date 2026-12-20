<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class DeliveryRuleCharge extends Model
{
    use HasFactory;

    protected $table = 'delivery_rule_charges';

    protected $fillable = [
        'delivery_rule_id',
        'area_id',
        'zip_code_id',
        'charge',
    ];

    protected function casts(): array
    {
        return [
            'charge' => 'float',
        ];
    }
}
