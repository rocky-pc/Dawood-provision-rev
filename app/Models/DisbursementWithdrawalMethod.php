<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class DisbursementWithdrawalMethod extends Model
{
    use HasFactory;

    protected $table = 'disbursement_withdrawal_methods';

    protected $fillable = [
        'store_id',
        'delivery_man_id',
        'withdrawal_method_id',
        'method_name',
        'method_fields',
        'is_default',
        'vendor_id',
    ];

    protected function casts(): array
    {
        return [
            'is_default' => 'integer',
        ];
    }
}
