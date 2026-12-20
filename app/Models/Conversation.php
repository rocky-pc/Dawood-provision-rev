<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class Conversation extends Model
{
    use HasFactory;

    protected $table = 'conversations';

    protected $fillable = [
        'sender_id',
        'sender_type',
        'receiver_id',
        'receiver_type',
        'last_message_id',
        'last_message_time',
        'unread_message_count',
    ];

    protected function casts(): array
    {
        return [
            'last_message_time' => 'datetime',
            'unread_message_count' => 'integer',
        ];
    }
}
