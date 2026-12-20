<?php

namespace Database\Seeders;

use App\Models\Area;
use App\Models\DeliveryRule;
use App\Models\EtaConfiguration;
use App\Models\Zone;
use App\Models\ZipCode;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

class SingaporeZone2Seeder extends Seeder
{
    public function run(): void
    {
        $polygonGeoJson = json_encode([
            'type' => 'Polygon',
            'coordinates' => [[
                [103.8050, 1.2800],
                [103.9250, 1.2800],
                [103.9300, 1.3350],
                [103.9150, 1.3880],
                [103.8400, 1.3900],
                [103.8050, 1.3500],
                [103.8050, 1.2800],
            ]],
        ], JSON_UNESCAPED_SLASHES);

        $driver = DB::connection()->getDriverName();
        $coordinatesValue = in_array($driver, ['mysql', 'mariadb'], true)
            ? DB::raw("ST_GeomFromGeoJSON('" . addslashes($polygonGeoJson) . "')")
            : $polygonGeoJson;

        $now = now();

        DB::table('zones')->updateOrInsert(
            ['id' => 2],
            [
                'name' => 'Singapore Central Region - Potong Pasir 350137',
                'display_name' => 'Singapore Central Region - Potong Pasir 350137 (Level 1 and Level 2: 0 to 10 Kilometres)',
                'coordinates' => $coordinatesValue,
                'status' => 1,
                'store_wise_topic' => 'zone_2_store',
                'customer_wise_topic' => 'zone_2_customer',
                'deliveryman_wise_topic' => 'zone_2_delivery_man',
                'rider_wise_topic' => 'zone_2_rider',
                'cash_on_delivery' => 1,
                'digital_payment' => 1,
                'increased_delivery_fee' => 0.00,
                'increased_delivery_fee_status' => 0,
                'increase_delivery_charge_message' => null,
                'offline_payment' => 1,
                'is_default' => 1,
                'created_at' => $now,
                'updated_at' => $now,
            ]
        );

        // 18 complete, unabbreviated Singapore neighborhood names covering Levels 1 & 2 (0-10 km from 350137)
        $areas = [
            'Potong Pasir',
            'Bidadari',
            'Toa Payoh',
            'Serangoon',
            'MacPherson',
            'Geylang',
            'Kallang',
            'Whampoa',
            'Bishan',
            'Ang Mo Kio',
            'Hougang',
            'Paya Lebar',
            'Eunos',
            'Novena',
            'Orchard',
            'Bugis',
            'Rochor',
            'Marine Parade',
        ];

        foreach ($areas as $areaName) {
            Area::query()->updateOrCreate(
                ['zone_id' => 2, 'name' => $areaName],
                ['display_name' => $areaName, 'status' => true]
            );
        }

        // 19 Singapore 2-digit postal sector prefixes covering Levels 1 & 2 (0-10 km)
        $zipSectors = [
            '35', // Potong Pasir, Joo Seng (Hub 350137)
            '36', // MacPherson, Braddell
            '37', // MacPherson, Sennett
            '31', // Toa Payoh, Balestier
            '32', // Balestier, Toa Payoh, Serangoon
            '33', // Bendemeer, Boon Keng, Whampoa
            '34', // Upper Aljunied, Potong Pasir
            '53', // Serangoon Garden, Hougang
            '54', // Hougang, Sengkang South
            '55', // Serangoon Central, Bishan
            '57', // Bishan, Thomson
            '56', // Ang Mo Kio, Bishan North
            '38', // Geylang, Aljunied
            '39', // Geylang, Kallang, Tanjong Rhu
            '40', // Paya Lebar, Eunos
            '30', // Novena, Moulmein
            '20', // Lavender, Farrer Park
            '21', // Little India, Jalan Besar
            '18', // Bugis, Rochor
        ];

        foreach ($zipSectors as $sector) {
            ZipCode::query()->updateOrCreate(
                ['zone_id' => 2, 'zip_code' => $sector],
                ['status' => true]
            );
        }

        // Link Zone 2 to Grocery Module (id=1) via module_zone pivot
        $moduleZoneExists = DB::table('module_zone')
            ->where('zone_id', 2)
            ->where('module_id', 1)
            ->exists();

        $moduleZoneData = [
            'per_km_shipping_charge' => 1.20,
            'minimum_shipping_charge' => 3.00,
            'maximum_cod_order_amount' => 500.00,
            'maximum_shipping_charge' => 15.00,
            'delivery_charge_type' => 'distance',
            'fixed_shipping_charge' => 0.00,
            'additional_delivery_option_status' => 0,
            'minimum_delivery_time' => 30,
            'minimum_delivery_charge' => 3.0000,
            'status' => 1,
        ];

        if ($moduleZoneExists) {
            DB::table('module_zone')
                ->where('zone_id', 2)
                ->where('module_id', 1)
                ->update($moduleZoneData);
        } else {
            DB::table('module_zone')->insert(array_merge([
                'module_id' => 1,
                'zone_id' => 2,
            ], $moduleZoneData));
        }

        // Active distance-wise delivery rule for Zone 2 & Grocery Module (id=1)
        $deliveryRule = DeliveryRule::query()->updateOrCreate(
            ['zone_id' => 2, 'name' => 'Singapore Central Distance Pricing (0-10 km)'],
            [
                'module_id' => 1,
                'minimum_delivery_charge' => 3.00,
                'pricing_method' => DeliveryRule::METHOD_DISTANCE,
                'per_km_charge' => 1.20,
                'maximum_delivery_charge' => 15.00,
                'fixed_charge' => null,
                'status' => true,
                'weight_charge_status' => false,
                'dimension_charge_status' => false,
            ]
        );
        $deliveryRule->modules()->syncWithoutDetaching([1]);

        // Active distance-based ETA configuration for Zone 2 & Grocery Module (id=1)
        $etaConfig = EtaConfiguration::query()->updateOrCreate(
            ['zone_id' => 2, 'name' => 'Singapore Central Grocery ETA'],
            [
                'calculation_method' => EtaConfiguration::METHOD_DISTANCE,
                'minimum_delivery_time' => 25,
                'preparation_buffer' => 10,
                'transit_buffer' => 5,
                'time_gap' => 10,
                'status' => true,
                'parcel_minimum_delivery_time' => 30,
                'parcel_transit_buffer' => 10,
                'parcel_time_gap' => 15,
            ]
        );
        $etaConfig->modules()->syncWithoutDetaching([1]);
    }
}
