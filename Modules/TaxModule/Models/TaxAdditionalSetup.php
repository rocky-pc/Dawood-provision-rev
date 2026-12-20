<?php

namespace Modules\TaxModule\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class TaxAdditionalSetup extends Model
{
    use HasFactory;

    protected $table = 'tax_additional_setups';

    protected $fillable = [
        'name',
        'system_tax_setup_id',
        'tax_ids',
        'is_active',
    ];

    protected function casts(): array
    {
        return [
            'is_active' => 'boolean',
        ];
    }
}
