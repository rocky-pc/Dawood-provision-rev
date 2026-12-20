<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class ParcelDeliveryInstruction extends Model
{
    use HasFactory;

    protected $table = 'parcel_delivery_instructions';

    protected $fillable = [
        'instruction',
        'status',
    ];

    protected function casts(): array
    {
        return [
            'status' => 'boolean',
        ];
    }
}
