<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class GenericName extends Model
{
    use HasFactory;

    protected $table = 'generic_names';

    protected $fillable = [
        'generic_name',
    ];
}
