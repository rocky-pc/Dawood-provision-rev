<?php

namespace Database\Seeders;

use App\Models\Admin;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

class SuperAdminSeeder extends Seeder
{
    public function run(): void
    {
        Admin::query()->updateOrCreate(
            ['email' => 'admin@dawoodprovision.com'],
            [
                'id' => 1,
                'f_name' => 'Master',
                'l_name' => 'Admin',
                'phone' => '+6591000001',
                'image' => 'def.png',
                'password' => Hash::make('Admin@12345'),
                'role_id' => 1,
                'zone_id' => null,
                'is_logged_in' => true,
            ]
        );

        Admin::query()->updateOrCreate(
            ['email' => 'employee@dawoodprovision.com'],
            [
                'id' => 2,
                'f_name' => 'Potong Pasir',
                'l_name' => 'Manager',
                'phone' => '+6591000002',
                'image' => 'def.png',
                'password' => Hash::make('Employee@12345'),
                'role_id' => 2,
                'zone_id' => 2,
                'is_logged_in' => true,
            ]
        );
    }
}
