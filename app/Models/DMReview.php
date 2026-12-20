<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class DMReview extends Model
{
    use HasFactory;

    protected $table = 'd_m_reviews';

    protected $fillable = [
        'delivery_man_id',
        'user_id',
        'order_id',
        'comment',
        'attachment',
        'rating',
        'status',
    ];

    protected function casts(): array
    {
        return [
            'rating' => 'integer',
            'status' => 'boolean',
        ];
    }
}
