<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        $this->call([
            AdminRoleSeeder::class,
            ModuleSeeder::class,
            BusinessSettingSeeder::class,
            SingaporeZone2Seeder::class,
            SuperAdminSeeder::class,
            EmailTemplateSeeder::class,
            NotificationSettingSeeder::class,
            DemoCatalogSeeder::class,
        ]);
    }
}
