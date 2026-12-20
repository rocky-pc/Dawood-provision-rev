<?php

namespace Modules\TaxModule\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class Taxable extends Model
{
    use HasFactory;

    protected $table = 'taxables';

    protected $fillable = [
        'taxable_type',
        'taxable_id',
        'tax_id',
        'system_tax_setup_id',
    ];
}
