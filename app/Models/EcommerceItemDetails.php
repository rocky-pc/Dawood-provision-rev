<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class EcommerceItemDetails extends Model
{
    use HasFactory;

    protected $table = 'ecommerce_item_details';

    protected $fillable = [
        'item_id',
        'brand_id',
        'temp_product_id',
    ];
}
