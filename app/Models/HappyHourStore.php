<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class HappyHourStore extends Model
{
    use HasFactory;

    protected $table = 'happy_hour_store';

    protected $fillable = [
        'happy_hour_id',
        'store_id',
        'status',
        'rejection_reason',
        'requested_by',
        'rejected_by',
        'checked',
        'joined_at',
    ];

    protected function casts(): array
    {
        return [
            'checked' => 'boolean',
            'joined_at' => 'datetime',
        ];
    }
}
