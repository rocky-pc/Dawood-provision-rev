<?php

namespace Database\Seeders;

use App\Models\AdminRole;
use App\Navigation\AdminPermissionRegistry;
use Illuminate\Database\Seeder;

class AdminRoleSeeder extends Seeder
{
    public function run(): void
    {
        $roles = [
            [
                'id' => 1,
                'name' => 'Super Admin',
                'modules' => AdminPermissionRegistry::allKeys(),
                'status' => true,
            ],
            [
                'id' => 2,
                'name' => 'Operations Manager',
                'modules' => [
                    'dashboard',
                    'profile',
                    'user_overview',
                    'customer_management',
                    'deliveryman',
                    'dispatch',
                    'order',
                    'pos',
                    'parcel',
                    'prescription_request',
                    'store',
                    'settings',
                ],
                'status' => true,
            ],
            [
                'id' => 3,
                'name' => 'Finance Officer',
                'modules' => [
                    'dashboard',
                    'profile',
                    'withdraw_list',
                    'disbursement',
                    'collect_cash',
                    'provide_dm_earning',
                    'withdraw_method',
                    'admin_text_module',
                    'vendor_vat_report',
                    'report',
                    'earning_report',
                    'disbursement_report',
                    'expense_report',
                    'sales_report',
                ],
                'status' => true,
            ],
            [
                'id' => 4,
                'name' => 'Catalog Manager',
                'modules' => [
                    'dashboard',
                    'profile',
                    'category',
                    'addon',
                    'item',
                    'campaign',
                    'banner',
                    'coupon',
                    'reels',
                    'store',
                    'store_bulk',
                    'performance_report',
                ],
                'status' => true,
            ],
        ];

        foreach ($roles as $role) {
            AdminRole::query()->updateOrCreate(
                ['id' => $role['id']],
                [
                    'name' => $role['name'],
                    'modules' => $role['modules'],
                    'status' => $role['status'],
                ]
            );
        }
    }
}
