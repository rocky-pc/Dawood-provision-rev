<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class VisitorLog extends Model
{
    use HasFactory;

    protected $table = 'visitor_logs';

    protected $fillable = [
        'visitor_log_type',
        'visitor_log_id',
        'user_id',
        'visit_count',
        'order_count',
    ];

    protected function casts(): array
    {
        return [
            'visit_count' => 'integer',
            'order_count' => 'integer',
        ];
    }
}
