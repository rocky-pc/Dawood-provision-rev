<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class ReactTestimonial extends Model
{
    use HasFactory;

    protected $table = 'react_testimonials';

    protected $fillable = [
        'name',
        'designation',
        'review',
        'reviewer_image',
        'company_image',
        'status',
    ];

    protected function casts(): array
    {
        return [
            'status' => 'boolean',
        ];
    }
}
