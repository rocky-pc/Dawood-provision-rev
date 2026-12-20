<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class PageSeoData extends Model
{
    use HasFactory;

    protected $table = 'page_seo_data';

    protected $fillable = [
        'page_name',
        'slug',
        'title',
        'description',
        'image',
        'meta_data',
        'status',
    ];

    protected function casts(): array
    {
        return [
            'meta_data' => 'array',
            'status' => 'boolean',
        ];
    }
}
