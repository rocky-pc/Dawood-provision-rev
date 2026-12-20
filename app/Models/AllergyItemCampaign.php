<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class AllergyItemCampaign extends Model
{
    use HasFactory;

    protected $table = 'allergy_item_campaign';

    public $timestamps = false;

    protected $fillable = [
        'item_campaign_id',
        'allergy_id',
    ];
}
