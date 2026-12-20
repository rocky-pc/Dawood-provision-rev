<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class SearchLog extends Model
{
    use HasFactory;

    protected $table = 'search_logs';

    public $timestamps = false;

    protected $fillable = [
        'keyword',
        'user_id',
        'guest_id',
        'module_id',
        'zone_id',
        'result_count',
    ];

    protected function casts(): array
    {
        return [
            'result_count' => 'integer',
        ];
    }
}
