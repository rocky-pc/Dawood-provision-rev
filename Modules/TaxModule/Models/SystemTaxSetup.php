<?php

namespace Modules\TaxModule\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class SystemTaxSetup extends Model
{
    use HasFactory;

    protected $table = 'system_tax_setups';

    protected $fillable = [
        'tax_type',
        'country_code',
        'tax_payer',
        'tax_ids',
        'is_default',
        'is_active',
        'is_included',
    ];

    protected function casts(): array
    {
        return [
            'is_default' => 'boolean',
            'is_active' => 'boolean',
            'is_included' => 'boolean',
        ];
    }
}
