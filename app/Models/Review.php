<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class Review extends Model
{
    use HasFactory;

    protected $table = 'reviews';

    protected $fillable = [
        'item_id',
        'user_id',
        'comment',
        'attachment',
        'rating',
        'order_id',
        'item_campaign_id',
        'status',
        'module_id',
        'store_id',
        'reply',
        'review_id',
        'replied_at',
    ];

    protected function casts(): array
    {
        return [
            'rating' => 'integer',
            'status' => 'boolean',
            'replied_at' => 'datetime',
        ];
    }
}
