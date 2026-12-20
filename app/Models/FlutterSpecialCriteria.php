<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class FlutterSpecialCriteria extends Model
{
    use HasFactory;

    protected $table = 'flutter_special_criterias';

    protected $fillable = [
        'title',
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
