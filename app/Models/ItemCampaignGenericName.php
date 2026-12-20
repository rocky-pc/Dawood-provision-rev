<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class ItemCampaignGenericName extends Model
{
    use HasFactory;

    protected $table = 'item_campaign_generic_names';

    public $timestamps = false;

    protected $fillable = [
        'item_campaign_id',
        'generic_name_id',
    ];
}
