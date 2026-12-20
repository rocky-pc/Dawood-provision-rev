<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class AutomatedMessage extends Model
{
    use HasFactory;

    protected $table = 'automated_messages';

    protected $fillable = [
        'question_for',
        'question',
        'message',
        'status',
    ];

    protected function casts(): array
    {
        return [
            'status' => 'boolean',
        ];
    }
}
