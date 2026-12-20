<?php

namespace Tests\Unit\Services;

use App\Models\AdditionalDeliveryCharge;
use App\Models\Area;
use App\Models\Coupon;
use App\Models\DeliveryRule;
use App\Models\DeliveryRuleCharge;
use App\Models\DeliveryRuleDimensionCharge;
use App\Models\DeliveryRuleWeightCharge;
use App\Models\Dimension;
use App\Models\DMVehicle;
use App\Models\EtaConfiguration;
use App\Models\FreeDelivery;
use App\Models\Module;
use App\Models\Order;
use App\Models\ParcelCategory;
use App\Models\Store;
use App\Models\SurgePrice;
use App\Models\User;
use App\Models\Vendor;
use App\Models\Weight;
use App\Models\ZipCode;
use App\Models\Zone;
use App\Services\Order\DeliveryChargeService;
use App\Services\Order\EtaService;
use App\Services\Zone\SurgePriceService;
use Carbon\Carbon;
use Database\Seeders\BusinessSettingSeeder;
use Database\Seeders\ModuleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class DeliveryChargeAndEtaTest extends TestCase
{
    use RefreshDatabase;

    private DeliveryChargeService $chargeService;

    private SurgePriceService $surgeService;

    private EtaService $etaService;

    private Zone $zone;

    private Module $groceryModule;

    private Module $foodModule;

    private Module $parcelModule;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed([
            ModuleSeeder::class,
            BusinessSettingSeeder::class,
        ]);

        $this->surgeService = app(SurgePriceService::class);
        $this->surgeService->flushMemo();
        $this->chargeService = app(DeliveryChargeService::class);
        $this->etaService = app(EtaService::class);

        $this->zone = Zone::query()->create([
            'name' => 'SG Central Test Zone',
            'coordinates' => json_encode([
                'type' => 'Polygon',
                'coordinates' => [[
                    [103.80, 1.28],
                    [103.93, 1.28],
                    [103.93, 1.39],
                    [103.80, 1.39],
                    [103.80, 1.28],
                ]],
            ]),
            'status' => true,
        ]);

        $this->groceryModule = Module::query()->where('module_type', 'grocery')->firstOrFail();
        $this->foodModule = Module::query()->where('module_type', 'food')->firstOrFail();
        $this->parcelModule = Module::query()->where('module_type', 'parcel')->firstOrFail();
    }

    public function test_take_away_returns_zero_quote(): void
    {
        $quote = $this->chargeService->quote([
            'zone_id' => $this->zone->id,
            'module_id' => $this->groceryModule->id,
            'order_type' => 'take_away',
            'distance' => 6.5,
        ]);

        $this->assertSame(0.0, $quote['delivery_charge']);
        $this->assertSame('none', $quote['pricing_source']);
    }

    public function test_distance_rule_clamps_min_max_and_applies_surge_and_delivery_types(): void
    {
        $rule = DeliveryRule::query()->create([
            'zone_id' => $this->zone->id,
            'module_id' => $this->groceryModule->id,
            'name' => 'Grocery Distance',
            'pricing_method' => DeliveryRule::METHOD_DISTANCE,
            'minimum_delivery_charge' => 3.00,
            'per_km_charge' => 1.50,
            'maximum_delivery_charge' => 10.00,
            'status' => true,
        ]);
        $rule->modules()->sync([$this->groceryModule->id]);

        DMVehicle::query()->create([
            'type' => 'Motorbike',
            'name' => 'Motorbike',
            'starting_coverage_area' => 0,
            'maximum_coverage_area' => 20,
            'extra_charges' => 5.00, // Ignored in pricing per canonical pipeline
            'is_delivery' => true,
            'status' => true,
        ]);

        // 1 km * 1.50 = 1.50 -> floored to 3.00
        $shortQuote = $this->chargeService->quote([
            'zone_id' => $this->zone->id,
            'module_id' => $this->groceryModule->id,
            'distance' => 1.0,
        ]);
        $this->assertSame(3.0, $shortQuote['delivery_charge']);
        $this->assertSame(0.0, $shortQuote['vehicle_extra']);
        $this->assertNotNull($shortQuote['vehicle_id']);

        // 10 km * 1.50 = 15.00 -> clamped to max 10.00
        $longQuote = $this->chargeService->quote([
            'zone_id' => $this->zone->id,
            'module_id' => $this->groceryModule->id,
            'distance' => 10.0,
        ]);
        $this->assertSame(10.0, $longQuote['delivery_charge']);

        // Surge: +20% at 2026-06-15 12:30:00
        $this->surgeService->create([
            'name' => 'Lunch Peak',
            'zone_id' => $this->zone->id,
            'module_ids' => [$this->groceryModule->id],
            'price' => 20,
            'price_type' => 'percent',
            'duration_type' => 'daily',
            'start_date' => '2026-06-15',
            'end_date' => '2026-06-15',
            'start_time' => '11:30',
            'end_time' => '14:00',
            'status' => true,
        ]);

        // 4 km * 1.50 = 6.00 + 20% surge (1.20) = 7.20
        $surgedQuote = $this->chargeService->quote([
            'zone_id' => $this->zone->id,
            'module_id' => $this->groceryModule->id,
            'distance' => 4.0,
            'schedule_at' => '2026-06-15 12:30:00',
        ]);
        $this->assertSame(6.0, $surgedQuote['base_delivery_charge']);
        $this->assertSame(1.2, $surgedQuote['surge_amount']);
        $this->assertSame(7.2, $surgedQuote['delivery_charge']);

        // Additional delivery charge: express +2.50, slightly_delay -5.00 (clamped to floor 3.00)
        $additional = AdditionalDeliveryCharge::query()->create([
            'zone_id' => $this->zone->id,
            'express_extra_charge' => 2.50,
            'express_reduce_delivery_time' => 10,
            'delay_reduce_charge' => 5.00,
            'delay_add_delivery_time' => 15,
            'status' => true,
        ]);
        DB::table('additional_delivery_charge_module')->insert([
            'additional_delivery_charge_id' => $additional->id,
            'module_id' => $this->groceryModule->id,
        ]);

        $delayQuote = $this->chargeService->quote([
            'zone_id' => $this->zone->id,
            'module_id' => $this->groceryModule->id,
            'distance' => 4.0,
            'delivery_type' => 'slightly_delay',
            'schedule_at' => '2026-06-15 10:00:00', // outside surge
        ]);
        // Base 6.00 - 5.00 = 1.00 -> clamped to floor 3.00!
        $this->assertSame(3.0, $delayQuote['delivery_charge']);
        $this->assertSame(3.0, $delayQuote['delivery_type_charge']);

        // Free Delivery threshold met + Express chosen -> Base waived (0), Express +2.50 KEPT!
        $free = FreeDelivery::query()->create([
            'zone_id' => $this->zone->id,
            'type' => 'specific_criteria',
            'minimum_order_amount' => 50.00,
            'status' => true,
        ]);
        DB::table('free_delivery_module')->insert([
            'free_delivery_id' => $free->id,
            'module_id' => $this->groceryModule->id,
        ]);

        $freeExpressQuote = $this->chargeService->quote([
            'zone_id' => $this->zone->id,
            'module_id' => $this->groceryModule->id,
            'distance' => 4.0,
            'order_amount' => 60.00,
            'delivery_type' => 'express',
            'schedule_at' => '2026-06-15 10:00:00',
        ]);
        $this->assertTrue($freeExpressQuote['is_free_delivery']);
        $this->assertSame('admin', $freeExpressQuote['free_delivery_by']);
        $this->assertSame(2.5, $freeExpressQuote['delivery_type_charge']);
        $this->assertSame(2.5, $freeExpressQuote['delivery_charge']);
    }

    public function test_area_zip_self_delivery_parcel_tiers_and_coupon_free_delivery(): void
    {
        $otherZone = Zone::query()->create(['name' => 'Other Zone', 'status' => true]);
        $areaInZone = Area::query()->create(['zone_id' => $this->zone->id, 'name' => 'Potong Pasir', 'status' => true]);
        $areaOtherZone = Area::query()->create(['zone_id' => $otherZone->id, 'name' => 'Jurong West', 'status' => true]);

        $areaRule = DeliveryRule::query()->create([
            'zone_id' => $this->zone->id,
            'module_id' => $this->foodModule->id,
            'name' => 'Food Area Rule',
            'pricing_method' => DeliveryRule::METHOD_AREA,
            'minimum_delivery_charge' => 3.50,
            'status' => true,
        ]);
        $areaRule->modules()->sync([$this->foodModule->id]);
        DeliveryRuleCharge::query()->create([
            'delivery_rule_id' => $areaRule->id,
            'area_id' => $areaInZone->id,
            'charge' => 5.50,
        ]);

        $areaQuote = $this->chargeService->quote([
            'zone_id' => $this->zone->id,
            'module_id' => $this->foodModule->id,
            'area_id' => $areaInZone->id,
        ]);
        $this->assertSame(5.5, $areaQuote['delivery_charge']);

        // Forged area from another zone falls back to rule floor (3.50)
        $forgedQuote = $this->chargeService->quote([
            'zone_id' => $this->zone->id,
            'module_id' => $this->foodModule->id,
            'area_id' => $areaOtherZone->id,
        ]);
        $this->assertSame(3.5, $forgedQuote['delivery_charge']);

        // Self-delivery store overrides rule and skips surge
        $vendor = Vendor::query()->create([
            'f_name' => 'Ali',
            'l_name' => 'Store',
            'phone' => '+6591112222',
            'email' => 'ali@example.com',
            'password' => Hash::make('Secret@123'),
        ]);
        $store = Store::query()->create([
            'name' => 'Ali Self Delivery',
            'phone' => '+6591112222',
            'vendor_id' => $vendor->id,
            'zone_id' => $this->zone->id,
            'module_id' => $this->foodModule->id,
            'self_delivery_system' => true,
            'per_km_shipping_charge' => 2.00,
            'minimum_shipping_charge' => 4.00,
            'maximum_shipping_charge' => 12.00,
        ]);

        $selfQuote = $this->chargeService->quote([
            'store' => $store,
            'distance' => 3.0,
        ]);
        $this->assertSame('self_delivery', $selfQuote['pricing_source']);
        $this->assertSame(6.0, $selfQuote['delivery_charge']);

        // Parcel rule with weight + dimension + category
        $weight = Weight::query()->create(['name' => '1-5 kg', 'from_weight' => 1, 'to_weight' => 5, 'status' => true]);
        $dimension = Dimension::query()->create(['name' => 'Medium Box', 'max_length' => 40, 'max_width' => 30, 'max_height' => 20, 'status' => true]);
        $parcelCat = ParcelCategory::query()->create([
            'name' => 'Documents',
            'description' => 'Docs',
            'module_id' => $this->parcelModule->id,
            'charge' => 1.50,
            'status' => true,
        ]);

        $parcelRule = DeliveryRule::query()->create([
            'zone_id' => $this->zone->id,
            'module_id' => $this->parcelModule->id,
            'name' => 'Parcel Rule',
            'pricing_method' => DeliveryRule::METHOD_DISTANCE,
            'minimum_delivery_charge' => 4.00,
            'per_km_charge' => 1.00,
            'maximum_delivery_charge' => 20.00,
            'weight_charge_status' => true,
            'dimension_charge_status' => true,
            'status' => true,
        ]);
        $parcelRule->modules()->sync([$this->parcelModule->id]);
        DeliveryRuleWeightCharge::query()->create(['delivery_rule_id' => $parcelRule->id, 'weight_id' => $weight->id, 'charge' => 2.00]);
        DeliveryRuleDimensionCharge::query()->create(['delivery_rule_id' => $parcelRule->id, 'dimension_id' => $dimension->id, 'charge' => 3.00]);

        $parcelQuote = $this->chargeService->quote([
            'zone_id' => $this->zone->id,
            'module_id' => $this->parcelModule->id,
            'order_type' => 'parcel',
            'distance' => 5.0, // 5.00 + cat 1.50 + weight 2.00 + dim 3.00 = 11.50
            'parcel_category_id' => $parcelCat->id,
            'weight_id' => $weight->id,
            'dimension_id' => $dimension->id,
        ]);
        $this->assertSame(11.5, $parcelQuote['delivery_charge']);

        // Free delivery coupon waives parcel fee
        Coupon::query()->create([
            'title' => 'Free Ship',
            'code' => 'FREESHIP',
            'coupon_type' => 'free_delivery',
            'module_id' => $this->parcelModule->id,
            'min_purchase' => 10.00,
            'start_date' => now()->subDay()->toDateString(),
            'expire_date' => now()->addDay()->toDateString(),
            'status' => true,
        ]);

        // Zip-code-wise rule & module_zone pivot fallback
        $zip = ZipCode::query()->create(['zone_id' => $this->zone->id, 'zip_code' => '350137', 'status' => true]);
        $ecommerceModule = Module::query()->where('module_type', 'ecommerce')->firstOrFail();
        $zipRule = DeliveryRule::query()->create([
            'zone_id' => $this->zone->id,
            'module_id' => $ecommerceModule->id,
            'name' => 'Ecom Zip Rule',
            'pricing_method' => DeliveryRule::METHOD_ZIP,
            'minimum_delivery_charge' => 2.50,
            'status' => true,
        ]);
        $zipRule->modules()->sync([$ecommerceModule->id]);
        DeliveryRuleCharge::query()->create([
            'delivery_rule_id' => $zipRule->id,
            'zip_code_id' => $zip->id,
            'charge' => 4.20,
        ]);

        $zipQuote = $this->chargeService->quote([
            'zone_id' => $this->zone->id,
            'module_id' => $ecommerceModule->id,
            'zip_code_id' => $zip->id,
        ]);
        $this->assertSame(4.2, $zipQuote['delivery_charge']);

        // Fallback to module_zone pivot when no active rule exists
        $zipRule->update(['status' => false]);
        DB::table('module_zone')->insert([
            'zone_id' => $this->zone->id,
            'module_id' => $ecommerceModule->id,
            'per_km_shipping_charge' => 2.00,
            'minimum_shipping_charge' => 4.00,
            'maximum_shipping_charge' => 12.00,
            'delivery_charge_type' => 'distance',
            'fixed_shipping_charge' => 0,
            'status' => 1,
        ]);
        $pivotQuote = $this->chargeService->quote([
            'zone_id' => $this->zone->id,
            'module_id' => $ecommerceModule->id,
            'distance' => 3.5,
        ]);
        $this->assertSame('module_zone', $pivotQuote['pricing_source']);
        $this->assertSame(7.0, $pivotQuote['delivery_charge']);

        $couponQuote = $this->chargeService->quote([
            'zone_id' => $this->zone->id,
            'module_id' => $this->parcelModule->id,
            'order_type' => 'parcel',
            'distance' => 5.0,
            'order_amount' => 25.00,
            'coupon_code' => 'FREESHIP',
        ]);
        $this->assertTrue($couponQuote['is_free_delivery']);
        $this->assertSame('coupon', $couponQuote['free_delivery_by']);
        $this->assertSame(0.0, $couponQuote['delivery_charge']);
    }

    public function test_permanent_weekly_surge_resolves_by_weekday_and_time(): void
    {
        $this->surgeService->create([
            'name' => 'Friday Evening Surge',
            'zone_id' => $this->zone->id,
            'module_ids' => [$this->foodModule->id],
            'price' => 3.00,
            'price_type' => 'amount',
            'duration_type' => 'weekly',
            'is_permanent' => true,
            'weekly_days' => ['Friday'],
            'start_time' => '18:00',
            'end_time' => '21:00',
            'status' => true,
        ]);

        // 2026-06-19 is a Friday
        $fridayEvening = $this->surgeService->resolve($this->zone->id, $this->foodModule->id, '2026-06-19 19:30:00');
        $this->assertSame(3.0, $fridayEvening['price']);
        $this->assertSame('Friday Evening Surge', $fridayEvening['title']);

        // 2026-06-18 is a Thursday
        $thursdayEvening = $this->surgeService->resolve($this->zone->id, $this->foodModule->id, '2026-06-18 19:30:00');
        $this->assertSame(0.0, $thursdayEvening['price']);
    }

    public function test_eta_service_handles_food_vs_non_food_floor_before_gap_and_finished_orders(): void
    {
        $etaConfig = EtaConfiguration::query()->create([
            'name' => 'Central ETA',
            'zone_id' => $this->zone->id,
            'calculation_method' => EtaConfiguration::METHOD_DISTANCE,
            'minimum_delivery_time' => 25,
            'preparation_buffer' => 12,
            'transit_buffer' => 5,
            'time_gap' => 10,
            'status' => true,
        ]);
        $etaConfig->modules()->sync([$this->foodModule->id, $this->groceryModule->id]);

        $vendor = Vendor::query()->create([
            'f_name' => 'Test',
            'l_name' => 'Vendor',
            'phone' => '+6593334444',
            'email' => 'vendor@example.com',
            'password' => Hash::make('Secret@123'),
        ]);
        $store = Store::query()->create([
            'name' => 'SG Mart',
            'phone' => '+6593334444',
            'vendor_id' => $vendor->id,
            'zone_id' => $this->zone->id,
            'module_id' => $this->groceryModule->id,
            'delivery_time' => '2-3 hours',
        ]);
        $user = User::query()->create([
            'f_name' => 'Customer',
            'l_name' => 'SG',
            'phone' => '+6595556666',
            'email' => 'cust@example.com',
            'password' => Hash::make('Secret@123'),
        ]);

        // Food order: 15 min travel (890s -> ceil 15) + 12 min prep + 5 min transit = 32 min; gap +10 => [32, 42]
        $foodOrder = Order::query()->create([
            'user_id' => $user->id,
            'store_id' => $store->id,
            'zone_id' => $this->zone->id,
            'module_id' => $this->foodModule->id,
            'order_type' => 'delivery',
            'order_status' => 'confirmed',
            'delivery_duration' => 890,
            'created_at' => Carbon::now(),
        ]);

        $foodEta = $this->etaService->forOrder($foodOrder);
        $this->assertNotNull($foodEta);
        $this->assertSame(32, $foodEta['min']);
        $this->assertSame(42, $foodEta['max']);

        // Grocery order: 5 min travel (300s) + 0 min prep + 5 min transit = 10 min -> floored to 25 BEFORE gap => [25, 35]
        $groceryOrder = Order::query()->create([
            'user_id' => $user->id,
            'store_id' => $store->id,
            'zone_id' => $this->zone->id,
            'module_id' => $this->groceryModule->id,
            'order_type' => 'delivery',
            'order_status' => 'confirmed',
            'delivery_duration' => 300,
            'created_at' => Carbon::now(),
        ]);

        $groceryEta = $this->etaService->forOrder($groceryOrder);
        $this->assertNotNull($groceryEta);
        $this->assertSame(25, $groceryEta['min']);
        $this->assertSame(35, $groceryEta['max']);

        // Take-away and delivered orders return null
        $foodOrder->order_type = 'take_away';
        $this->assertNull($this->etaService->forOrder($foodOrder));

        $groceryOrder->order_status = 'delivered';
        $this->assertNull($this->etaService->forOrder($groceryOrder));

        // parseDeliveryTime handles hours, days, and reversed bounds
        $this->assertSame([120, 180], $this->etaService->parseDeliveryTime('2-3 hours'));
        $this->assertSame([4320, 7200], $this->etaService->parseDeliveryTime('3-5 days'));
        $this->assertSame([16, 20], $this->etaService->parseDeliveryTime('20-16 min'));
    }
}
