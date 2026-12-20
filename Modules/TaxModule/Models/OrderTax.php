<?php

namespace Modules\TaxModule\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class OrderTax extends Model
{
    use HasFactory;

    protected $table = 'order_taxes';

    protected $fillable = [
        'tax_name',
        'tax_type',
        'tax_on',
        'tax_rate',
        'tax_amount',
        'before_tax_amount',
        'after_tax_amount',
        'tax_payer',
        'country_code',
        'order_id',
        'order_type',
        'quantity',
        'tax_id',
        'taxable_id',
        'taxable_type',
        'store_id',
        'store_type',
        'system_tax_setup_id',
    ];

    protected function casts(): array
    {
        return [
            'tax_rate' => 'float',
            'tax_amount' => 'float',
            'before_tax_amount' => 'float',
            'after_tax_amount' => 'float',
            'quantity' => 'integer',
        ];
    }
}
