<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class TrackDeliveryman extends Model
{
    use HasFactory;

    protected $table = 'track_deliverymen';

    protected $fillable = [
        'order_id',
        'delivery_man_id',
        'longitude',
        'latitude',
    ];
}
