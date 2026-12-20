<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class StoreNotificationSetting extends Model
{
    use HasFactory;

    protected $table = 'store_notification_settings';

    protected $fillable = [
        'title',
        'sub_title',
        'key',
        'store_id',
        'mail_status',
        'sms_status',
        'push_notification_status',
        'module_type',
    ];
}
