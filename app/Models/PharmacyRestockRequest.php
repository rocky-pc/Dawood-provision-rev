<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class PharmacyRestockRequest extends Model
{
    use HasFactory;

    protected $table = 'pharmacy_restock_requests';

    protected $fillable = [
        'user_id',
        'store_id',
        'item_id',
    ];
}
