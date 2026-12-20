<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class ItemNutrition extends Model
{
    use HasFactory;

    protected $table = 'item_nutrition';

    public $timestamps = false;

    protected $fillable = [
        'item_id',
        'nutrition_id',
    ];
}
