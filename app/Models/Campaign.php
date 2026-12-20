<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class Campaign extends Model
{
    use HasFactory;

    protected $table = 'campaigns';

    protected $fillable = [
        'title',
        'image',
        'description',
        'status',
        'admin_id',
        'start_date',
        'end_date',
        'start_time',
        'end_time',
        'module_id',
        'slug',
    ];

    protected function casts(): array
    {
        return [
            'status' => 'boolean',
            'start_date' => 'date',
            'end_date' => 'date',
        ];
    }
}
