<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class Advertisement extends Model
{
    use HasFactory;

    protected $table = 'advertisements';

    protected $fillable = [
        'store_id',
        'module_id',
        'module_type',
        'add_type',
        'title',
        'description',
        'start_date',
        'end_date',
        'pause_note',
        'cancellation_note',
        'cover_image',
        'profile_image',
        'video_attachment',
        'priority',
        'is_rating_active',
        'is_review_active',
        'is_paid',
        'is_updated',
        'created_by_id',
        'created_by_type',
        'status',
    ];

    protected function casts(): array
    {
        return [
            'start_date' => 'date',
            'end_date' => 'date',
            'priority' => 'integer',
            'is_rating_active' => 'boolean',
            'is_review_active' => 'boolean',
            'is_paid' => 'boolean',
            'is_updated' => 'boolean',
        ];
    }
}
