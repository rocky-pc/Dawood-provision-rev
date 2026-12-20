<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class MonthlyOrderReminder extends Model
{
    use HasFactory;

    protected $table = 'monthly_order_reminders';

    protected $fillable = [
        'user_id',
        'order_id',
        'module_id',
        'module_type',
        'zone_id',
        'remind_at',
        'dispatched_at',
        'notified_at',
        'status',
    ];

    protected function casts(): array
    {
        return [
            'remind_at' => 'date',
            'dispatched_at' => 'datetime',
            'notified_at' => 'datetime',
        ];
    }
}
