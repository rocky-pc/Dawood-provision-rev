<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class NotificationSetting extends Model
{
    use HasFactory;

    protected $table = 'notification_settings';

    protected $fillable = [
        'title',
        'sub_title',
        'key',
        'type',
        'mail_status',
        'sms_status',
        'push_notification_status',
        'module_type',
    ];
}
