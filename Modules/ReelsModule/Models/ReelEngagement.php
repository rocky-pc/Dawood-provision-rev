<?php

namespace Modules\ReelsModule\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class ReelEngagement extends Model
{
    use HasFactory;

    protected $table = 'reel_engagements';

    protected $fillable = [
        'reel_id',
        'user_id',
        'guest_id',
        'type',
        'amount',
    ];

    protected function casts(): array
    {
        return [
            'amount' => 'float',
        ];
    }
}
