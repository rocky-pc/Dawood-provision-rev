<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class AllergyItem extends Model
{
    use HasFactory;

    protected $table = 'allergy_item';

    public $timestamps = false;

    protected $fillable = [
        'item_id',
        'allergy_id',
    ];
}
