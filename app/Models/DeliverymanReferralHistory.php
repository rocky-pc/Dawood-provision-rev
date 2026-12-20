<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class DeliverymanReferralHistory extends Model
{
    use HasFactory;

    protected $table = 'deliveryman_referral_histories';

    protected $fillable = [
        'delivery_man_id',
        'referrer_id',
        'transaction_id',
        'refer_type',
        'amount',
        'reference',
    ];

    protected function casts(): array
    {
        return [
            'amount' => 'float',
        ];
    }
}
