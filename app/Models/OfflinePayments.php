<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class OfflinePayments extends Model
{
    use HasFactory;

    protected $table = 'offline_payments';

    protected $fillable = [
        'order_id',
        'payment_info',
        'status',
        'note',
        'customer_note',
        'method_fields',
    ];
}
