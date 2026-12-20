<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class Notification extends Model
{
    use HasFactory;

    protected $table = 'notifications';

    protected $fillable = [
        'title',
        'description',
        'image',
        'status',
        'tergat',
        'zone_id',
    ];

    protected function casts(): array
    {
        return [
            'status' => 'boolean',
        ];
    }
}
