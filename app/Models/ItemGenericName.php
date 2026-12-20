<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class ItemGenericName extends Model
{
    use HasFactory;

    protected $table = 'item_generic_names';

    protected $fillable = [
        'item_id',
        'generic_name_id',
    ];
}
