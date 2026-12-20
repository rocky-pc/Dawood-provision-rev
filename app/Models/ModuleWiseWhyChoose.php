<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class ModuleWiseWhyChoose extends Model
{
    use HasFactory;

    protected $table = 'module_wise_why_chooses';

    protected $fillable = [
        'module_id',
        'title',
        'short_description',
        'image',
        'status',
    ];

    protected function casts(): array
    {
        return [
            'status' => 'boolean',
        ];
    }
}
