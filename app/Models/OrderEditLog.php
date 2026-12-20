<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class OrderEditLog extends Model
{
    use HasFactory;

    protected $table = 'order_edit_logs';

    protected $fillable = [
        'order_id',
        'log',
        'edited_by',
    ];
}
