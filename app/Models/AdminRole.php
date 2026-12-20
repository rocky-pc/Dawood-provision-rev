<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class AdminRole extends Model
{
    use HasFactory;

    protected $table = 'admin_roles';

    protected $fillable = [
        'name',
        'modules',
        'status',
    ];

    protected function casts(): array
    {
        return [
            'modules' => 'array',
            'status' => 'boolean',
        ];
    }

    public function employees(): HasMany
    {
        return $this->hasMany(Admin::class, 'role_id');
    }

    public function hasPermission(string $module): bool
    {
        $modules = $this->modules;
        if (is_string($modules)) {
            $modules = json_decode($modules, true) ?? [];
        }

        return is_array($modules) && in_array($module, $modules, true);
    }
}
