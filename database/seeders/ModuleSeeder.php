<?php

namespace Database\Seeders;

use App\Models\Module;
use App\Models\ModuleType;
use Illuminate\Database\Seeder;

class ModuleSeeder extends Seeder
{
    public function run(): void
    {
        $moduleTypes = [
            [
                'id' => 1,
                'type' => 'grocery',
                'description' => 'Grocery and daily essentials delivery with stock management, units, brands, and scheduled slots.',
            ],
            [
                'id' => 2,
                'type' => 'food',
                'description' => 'Prepared food delivery with restaurant add-ons, veg/non-veg filters, and item availability windows.',
            ],
            [
                'id' => 3,
                'type' => 'pharmacy',
                'description' => 'Pharmacy and health essentials with generic names, common conditions, and prescription requests.',
            ],
            [
                'id' => 4,
                'type' => 'ecommerce',
                'description' => 'General merchandise retail with multi-variant products, brands, and stock tracking.',
            ],
            [
                'id' => 5,
                'type' => 'parcel',
                'description' => 'On-demand point-to-point parcel delivery with weight and dimension tier pricing.',
            ],
        ];

        foreach ($moduleTypes as $type) {
            ModuleType::query()->updateOrCreate(
                ['type' => $type['type']],
                ['description' => $type['description']]
            );
        }

        $modules = [
            [
                'id' => 1,
                'module_name' => 'Grocery Store',
                'module_type' => 'grocery',
                'status' => true,
                'stores_count' => 0,
                'theme_id' => 1,
                'description' => 'Dawood Provision Singapore Tamil Nadu & everyday grocery storefront.',
                'short_description' => 'Fresh groceries, grains, spices, and household essentials.',
                'all_zone_service' => false,
                'slug' => 'grocery-store',
            ],
            [
                'id' => 2,
                'module_name' => 'Food',
                'module_type' => 'food',
                'status' => true,
                'stores_count' => 0,
                'theme_id' => 1,
                'description' => 'Freshly prepared meals and takeaway orders.',
                'short_description' => 'Restaurants and quick-service food delivery.',
                'all_zone_service' => false,
                'slug' => 'food',
            ],
            [
                'id' => 3,
                'module_name' => 'Pharmacy',
                'module_type' => 'pharmacy',
                'status' => true,
                'stores_count' => 0,
                'theme_id' => 1,
                'description' => 'Licensed pharmacy items and prescription fulfillment.',
                'short_description' => 'Medicines, wellness, and health care.',
                'all_zone_service' => false,
                'slug' => 'pharmacy',
            ],
            [
                'id' => 4,
                'module_name' => 'Ecommerce',
                'module_type' => 'ecommerce',
                'status' => true,
                'stores_count' => 0,
                'theme_id' => 1,
                'description' => 'General retail and lifestyle marketplace.',
                'short_description' => 'Electronics, homeware, and general retail.',
                'all_zone_service' => false,
                'slug' => 'ecommerce',
            ],
            [
                'id' => 5,
                'module_name' => 'Parcel',
                'module_type' => 'parcel',
                'status' => true,
                'stores_count' => 0,
                'theme_id' => 1,
                'description' => 'Same-day courier and parcel dispatch across Singapore.',
                'short_description' => 'Point-to-point parcel pickup and delivery.',
                'all_zone_service' => false,
                'slug' => 'parcel',
            ],
        ];

        foreach ($modules as $module) {
            Module::query()->updateOrCreate(
                ['id' => $module['id']],
                [
                    'module_name' => $module['module_name'],
                    'module_type' => $module['module_type'],
                    'status' => $module['status'],
                    'stores_count' => $module['stores_count'],
                    'theme_id' => $module['theme_id'],
                    'description' => $module['description'],
                    'short_description' => $module['short_description'],
                    'all_zone_service' => $module['all_zone_service'],
                    'slug' => $module['slug'],
                ]
            );
        }
    }
}
