<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;

class VendorEmployee extends Authenticatable
{
    use HasFactory, Notifiable;

    protected $table = 'vendor_employees';

    protected $fillable = [
        'f_name',
        'l_name',
        'phone',
        'email',
        'image',
        'employee_role_id',
        'vendor_id',
        'store_id',
        'password',
        'status',
        'remember_token',
        'firebase_token',
        'auth_token',
        'is_logged_in',
        'login_remember_token',
    ];

    protected $hidden = [
        'password',
        'remember_token',
        'auth_token',
        'login_remember_token',
    ];

    protected function casts(): array
    {
        return [
            'status' => 'boolean',
            'is_logged_in' => 'boolean',
            'password' => 'hashed',
        ];
    }
}
