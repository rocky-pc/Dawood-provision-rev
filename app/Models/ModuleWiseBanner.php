<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class ModuleWiseBanner extends Model
{
    use HasFactory;

    protected $table = 'module_wise_banners';

    protected $fillable = [
        'module_id',
        'key',
        'value',
        'type',
        'status',
    ];

    protected function casts(): array
    {
        return [
            'status' => 'boolean',
        ];
    }
}
