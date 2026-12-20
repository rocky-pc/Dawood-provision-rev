<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class UserInfo extends Model
{
    use HasFactory;

    protected $table = 'user_infos';

    protected $fillable = [
        'f_name',
        'l_name',
        'phone',
        'email',
        'image',
        'admin_id',
        'user_id',
        'vendor_id',
        'deliveryman_id',
        'store_id',
    ];
}
