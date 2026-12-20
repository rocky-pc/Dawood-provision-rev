<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class AddonCategory extends Model
{
    use HasFactory;

    protected $table = 'addon_categories';

    protected $fillable = [
        'name',
        'module_id',
        'status',
        'slug',
    ];

    protected function casts(): array
    {
        return [
            'status' => 'boolean',
        ];
    }
}
