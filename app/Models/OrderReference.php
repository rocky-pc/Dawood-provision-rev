<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class OrderReference extends Model
{
    use HasFactory;

    protected $table = 'order_references';

    protected $fillable = [
        'order_id',
        'is_reviewed',
        'is_review_canceled',
    ];

    protected function casts(): array
    {
        return [
            'is_reviewed' => 'boolean',
            'is_review_canceled' => 'boolean',
        ];
    }
}
