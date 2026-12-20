<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class ProCustomerBenefitSetting extends Model
{
    use HasFactory;

    protected $table = 'pro_customer_benefit_settings';

    protected $fillable = [
        'benefit_type',
        'module_type',
        'settings',
    ];

    protected function casts(): array
    {
        return [
            'settings' => 'array',
        ];
    }
}
