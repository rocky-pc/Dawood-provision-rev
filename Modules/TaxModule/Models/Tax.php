<?php

namespace Modules\TaxModule\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class Tax extends Model
{
    use HasFactory;

    protected $table = 'taxes';

    protected $fillable = [
        'name',
        'tax_rate',
        'country_code',
        'is_default',
        'is_active',
    ];

    protected function casts(): array
    {
        return [
            'tax_rate' => 'float',
            'is_default' => 'boolean',
            'is_active' => 'boolean',
        ];
    }
}
