<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class PrescriptionOffer extends Model
{
    use HasFactory;

    protected $table = 'prescription_offers';

    protected $fillable = [
        'prescription_request_id',
        'store_id',
        'status',
        'stock_reserved',
        'distance',
        'delivery_fee',
    ];

    protected function casts(): array
    {
        return [
            'stock_reserved' => 'boolean',
            'distance' => 'float',
            'delivery_fee' => 'float',
        ];
    }
}
