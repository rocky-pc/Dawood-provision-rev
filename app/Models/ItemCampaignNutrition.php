<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class ItemCampaignNutrition extends Model
{
    use HasFactory;

    protected $table = 'item_campaign_nutrition';

    public $timestamps = false;

    protected $fillable = [
        'item_campaign_id',
        'nutrition_id',
    ];
}
