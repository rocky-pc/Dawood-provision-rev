<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class VendorNotificationSetting extends Model
{
    use HasFactory;

    protected $table = 'vendor_notification_settings';

    protected $fillable = [
        'vendor_id',
        'module_type',
        'key',
        'title',
        'sub_title',
        'mail_status',
        'sms_status',
        'push_notification_status',
    ];
}
