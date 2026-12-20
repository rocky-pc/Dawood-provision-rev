<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class CustomerAddress extends Model
{
    use HasFactory;

    protected $table = 'customer_addresses';

    protected $fillable = [
        'address_type',
        'contact_person_number',
        'address',
        'latitude',
        'longitude',
        'user_id',
        'contact_person_name',
        'zone_id',
        'floor',
        'road',
        'house',
    ];
}
