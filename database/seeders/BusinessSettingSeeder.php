<?php

namespace Database\Seeders;

use App\Models\BusinessSetting;
use App\Models\Currency;
use App\Models\DataSetting;
use Illuminate\Database\Seeder;

class BusinessSettingSeeder extends Seeder
{
    public function run(): void
    {
        $settings = [
            'business_name' => 'Dawood Provision',
            'currency' => 'SGD',
            'currency_symbol_position' => 'left',
            'country' => 'SG',
            'timezone' => 'Asia/Singapore',
            'timeformat' => '24',
            'address' => '137 Potong Pasir Avenue 3, #01-146, Singapore 350137',
            'phone' => '+65 6280 0137',
            'email_address' => 'support@dawoodprovision.com',
            'admin_commission' => '10',
            'delivery_charge_comission' => '15',
            'dm_maximum_orders' => '5',
            'dm_max_cash_in_hand' => '500',
            'cash_in_hand_overflow_delivery_man' => '1',
            'cash_in_hand_overflow_store' => '1',
            'cash_in_hand_overflow_store_amount' => '1000',
            'wallet_status' => '1',
            'wallet_add_refund' => '1',
            'loyalty_point_status' => '1',
            'pro_member_status' => '1',
            'product_approval' => '1',
            'default_location' => json_encode(['lat' => '1.3318', 'lng' => '103.8673']),
            'pagination_limit' => '25',
            'digit_after_decimal_point' => '2',
            'cash_on_delivery' => json_encode(['status' => 1]),
            'digital_payment' => json_encode(['status' => 1]),
            'offline_payment_status' => '1',

            // DM-app-only settings forced to '0' (panel-managed deliveryman workflow)
            'show_dm_earning' => '0',
            'dm_picture_upload_status' => '0',
            'dm_loyality_point_status' => '0',
            'dm_loyality_point_per_order' => '0',
            'dm_loyality_point_conversion_rate' => '0',
            'dm_min_loyality_point_to_convert' => '0',
            'dm_referal_status' => '0',
            'dm_referal_amount' => '0',
            'dm_referal_bonus' => '0',
        ];

        foreach ($settings as $key => $value) {
            BusinessSetting::query()->updateOrCreate(
                ['key' => $key],
                ['value' => $value]
            );
        }

        $loginSettings = [
            ['key' => 'admin_login_url', 'value' => 'admin', 'type' => 'login_admin'],
            ['key' => 'admin_employee_login_url', 'value' => 'admin-employee', 'type' => 'login_admin_employee'],
            ['key' => 'store_login_url', 'value' => 'vendor', 'type' => 'login_store'],
            ['key' => 'store_employee_login_url', 'value' => 'vendor-employee', 'type' => 'login_store_employee'],
        ];

        foreach ($loginSettings as $row) {
            DataSetting::query()->updateOrCreate(
                ['key' => $row['key'], 'type' => $row['type']],
                ['value' => $row['value']]
            );
        }

        Currency::query()->updateOrCreate(
            ['currency_code' => 'SGD'],
            [
                'country' => 'Singapore',
                'currency_symbol' => 'S$',
                'exchange_rate' => 1.00,
            ]
        );
    }
}
