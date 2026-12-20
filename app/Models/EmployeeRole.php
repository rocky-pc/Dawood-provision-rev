<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class EmployeeRole extends Model
{
    use HasFactory;

    protected $table = 'employee_roles';

    protected $fillable = [
        'name',
        'modules',
        'status',
        'store_id',
        'vendor_id',
    ];

    protected function casts(): array
    {
        return [
            'status' => 'boolean',
        ];
    }
}
