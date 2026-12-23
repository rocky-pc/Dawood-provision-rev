<?php

namespace Tests\Unit\Services;

use App\Models\Bundle;
use App\Models\CashBack;
use App\Models\Category;
use App\Models\Discount;
use App\Models\FlashSale;
use App\Models\FlashSaleItem;
use App\Models\HappyHour;
use App\Models\HappyHourDate;
use App\Models\HappyHourStore;
use App\Models\Item;
use App\Models\Module;
use App\Models\Store;
use App\Models\User;
use App\Models\Vendor;
use App\Models\Zone;
use App\Services\Marketing\CashBackService;
use App\Services\Promotion\StoreDiscountResolver;
use Carbon\Carbon;
use Database\Seeders\BusinessSettingSeeder;
use Database\Seeders\ModuleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Tests\TestCase;

class DiscountAndCashbackTest extends TestCase
{
    use RefreshDatabase;

    private StoreDiscountResolver $discountResolver;

    private CashBackService $cashBackService;

    private Zone $zone;

    private Module $groceryModule;

    private Store $store;

    private Item $item;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed([
            ModuleSeeder::class,
            BusinessSettingSeeder::class,
        ]);

        $this->discountResolver = app(StoreDiscountResolver::class);
        $this->cashBackService = app(CashBackService::class);

        $this->zone = Zone::query()->create([
            'name' => 'Central SG',
            'coordinates' => json_encode([
                'type' => 'Polygon',
                'coordinates' => [[[103.8, 1.28], [103.9, 1.28], [103.9, 1.38], [103.8, 1.38], [103.8, 1.28]]],
            ]),
            'status' => true,
        ]);

        $this->groceryModule = Module::query()->where('module_type', 'grocery')->firstOrFail();

        $vendor = Vendor::query()->create([
            'f_name' => 'Promo',
            'l_name' => 'Vendor',
            'phone' => '+6591000001',
            'email' => 'promo.vendor@dawoodprovision.com',
            'password' => Hash::make('StrongPass@123'),
            'status' => true,
            'approval_status' => Vendor::APPROVAL_APPROVED,
            'zone_id' => $this->zone->id,
        ]);

        $this->store = Store::query()->create([
            'name' => 'Promo Fresh Mart',
            'phone' => '+6561000001',
            'email' => 'promo.store@dawoodprovision.com',
            'vendor_id' => $vendor->id,
            'zone_id' => $this->zone->id,
            'module_id' => $this->groceryModule->id,
            'status' => true,
            'active' => true,
            'approval_status' => 'approved',
            'slug' => 'promo-fresh-mart',
        ]);

        $category = Category::query()->create([
            'name' => 'Fresh Produce',
            'parent_id' => 0,
            'position' => 0,
            'module_id' => $this->groceryModule->id,
            'status' => true,
        ]);

        $this->item = Item::query()->create([
            'name' => 'Premium Rice 5kg',
            'description' => 'Fragrant rice',
            'price' => 100.00,
            'tax' => 0,
            'discount' => 5.0,
            'discount_type' => 'percent',
            'stock' => 50,
            'store_id' => $this->store->id,
            'module_id' => $this->groceryModule->id,
            'category_id' => $category->id,
            'status' => true,
            'is_approved' => true,
        ]);
    }

    public function test_store_discount_resolver_enforces_precedence_and_flash_sale_split(): void
    {
        $now = Carbon::parse('2026-06-15 14:00:00');

        // 1. Standing Store Discount (10%) vs Item Discount (5%)
        $discount = Discount::query()->create([
            'store_id' => $this->store->id,
            'discount' => 10,
            'discount_type' => 'percentage',
            'min_purchase' => 20,
            'max_discount' => 50,
            'start_date' => '2026-06-01',
            'end_date' => '2026-06-30',
            'start_time' => '00:00:00',
            'end_time' => '23:59:59',
        ]);

        // 2. Running Approved Happy Hour (20%) outranks store_discount
        $happyHour = HappyHour::query()->create([
            'module_id' => $this->groceryModule->id,
            'title' => 'Afternoon Happy Hour',
            'discount' => 20,
            'min_order_amount' => 15,
            'is_permanent' => false,
            'duration_type' => 'daily',
            'start_date' => '2026-06-01',
            'end_date' => '2026-06-30',
            'start_time' => '13:00:00',
            'end_time' => '16:00:00',
            'slug' => 'afternoon-happy-hour',
            'status' => true,
        ]);

        HappyHourDate::query()->create([
            'happy_hour_id' => $happyHour->id,
            'module_id' => $this->groceryModule->id,
            'applicable_date' => '2026-06-15',
            'start_time' => '13:00:00',
            'end_time' => '16:00:00',
            'status' => true,
        ]);

        HappyHourStore::query()->create([
            'happy_hour_id' => $happyHour->id,
            'store_id' => $this->store->id,
            'status' => 'approved',
        ]);

        // 3. Published Flash Sale (40%, 60/40 admin/vendor split) outranks happy_hour
        $flashSale = FlashSale::query()->create([
            'module_id' => $this->groceryModule->id,
            'title' => 'Midday Flash',
            'is_publish' => true,
            'admin_discount_percentage' => 60,
            'vendor_discount_percentage' => 40,
            'start_date' => '2026-06-15 12:00:00',
            'end_date' => '2026-06-15 18:00:00',
        ]);

        $flashItem = FlashSaleItem::query()->create([
            'flash_sale_id' => $flashSale->id,
            'item_id' => $this->item->id,
            'stock' => 10,
            'sold' => 0,
            'available_stock' => 10,
            'discount_type' => 'percent',
            'discount' => 40,
            'discount_amount' => 40.00,
            'price' => 60.00,
            'status' => true,
        ]);

        // Tier 1: Flash Sale wins (60/40 split of $40 discount => $24 admin / $16 vendor)
        $resFlash = $this->discountResolver->resolve($this->store, $this->item, 100.00, false, null, $now);
        $this->assertSame('flash_sale', $resFlash['source']);
        $this->assertSame(40.0, $resFlash['discount_amount']);
        $this->assertSame(60.0, $resFlash['final_price']);
        $this->assertSame(24.0, $resFlash['admin_discount_amount']);
        $this->assertSame(16.0, $resFlash['vendor_discount_amount']);
        $this->assertSame('split', $resFlash['bearer']);

        // Store-wide lookup ignores item flash sale and returns Happy Hour
        $storeWide = $this->discountResolver->resolve($this->store, null, null, false, null, $now);
        $this->assertSame('happy_hour', $storeWide['source']);
        $this->assertSame(20.0, $storeWide['discount']);

        // Exhaust Flash Sale -> Happy Hour wins over store_discount & item_discount
        $flashItem->update(['available_stock' => 0]);
        $resHh = $this->discountResolver->resolve($this->store, $this->item, 100.00, false, null, $now);
        $this->assertSame('happy_hour', $resHh['source']);
        $this->assertSame(20.0, $resHh['discount_amount']);
        $this->assertSame(80.0, $resHh['final_price']);
        $this->assertSame('vendor', $resHh['bearer']);

        // Outside Happy Hour window -> store_discount wins over item_discount
        $afterHh = Carbon::parse('2026-06-15 20:00:00');
        $resStore = $this->discountResolver->resolve($this->store, $this->item, 100.00, false, null, $afterHh);
        $this->assertSame('store_discount', $resStore['source']);
        $this->assertSame(10.0, $resStore['discount_amount']);
        $this->assertSame(90.0, $resStore['final_price']);
        $this->assertSame('admin', $resStore['bearer']);

        // Delete store_discount -> item_discount wins
        $discount->delete();
        $resItem = $this->discountResolver->resolve($this->store, $this->item, 100.00, false, null, $afterHh);
        $this->assertSame('item_discount', $resItem['source']);
        $this->assertSame(5.0, $resItem['discount_amount']);
        $this->assertSame(95.0, $resItem['final_price']);
    }

    public function test_bogo_and_bundle_lines_skip_standing_store_discount(): void
    {
        $now = Carbon::parse('2026-06-15 14:00:00');

        Discount::query()->create([
            'store_id' => $this->store->id,
            'discount' => 15,
            'discount_type' => 'percentage',
            'min_purchase' => 0,
            'max_discount' => 50,
            'start_date' => '2026-06-01',
            'end_date' => '2026-06-30',
            'start_time' => '00:00:00',
            'end_time' => '23:59:59',
        ]);

        // BOGO skips standing store_discount (and happy_hour / item_discount)
        $bogo = $this->discountResolver->resolve($this->store, $this->item, 100.00, true, null, $now);
        $this->assertSame('bogo', $bogo['source']);
        $this->assertSame(0.0, $bogo['discount_amount']);
        $this->assertSame(100.0, $bogo['final_price']);
        $this->assertTrue($bogo['skipped_store_discount']);

        // Bundle without Happy Hour: applies only Bundle 10%, skips standing store_discount (15%)
        $bundle = Bundle::query()->create([
            'store_id' => $this->store->id,
            'module_id' => $this->groceryModule->id,
            'name' => 'Weekend Pantry Pack',
            'slug' => 'weekend-pantry-pack',
            'start_date' => '2026-06-01',
            'end_date' => '2026-06-30',
            'base_price' => 100.00,
            'discount_percentage' => 10,
            'discounted_price' => 90.00,
            'status' => true,
            'created_by' => 'admin',
        ]);

        $bundleOnly = $this->discountResolver->resolve($this->store, null, 100.00, false, $bundle, $now);
        $this->assertSame('bundle', $bundleOnly['source']);
        $this->assertSame(10.0, $bundleOnly['discount_amount']);
        $this->assertSame(90.0, $bundleOnly['final_price']);
        $this->assertTrue($bundleOnly['skipped_store_discount']);

        // Bundle + Happy Hour (20%): applies Bundle 10% ($10 -> $90), then Happy Hour 20% on $90 ($18 -> $72)
        $happyHour = HappyHour::query()->create([
            'module_id' => $this->groceryModule->id,
            'title' => 'Bundle Happy Hour',
            'discount' => 20,
            'min_order_amount' => 0,
            'is_permanent' => true,
            'duration_type' => 'daily',
            'start_time' => '00:00:00',
            'end_time' => '23:59:59',
            'slug' => 'bundle-happy-hour',
            'status' => true,
        ]);

        HappyHourStore::query()->create([
            'happy_hour_id' => $happyHour->id,
            'store_id' => $this->store->id,
            'status' => 'approved',
        ]);

        $bundleWithHh = $this->discountResolver->resolve($this->store, null, 100.00, false, $bundle, $now);
        $this->assertSame('bundle+happy_hour', $bundleWithHh['source']);
        $this->assertSame(10.0, $bundleWithHh['bundle_discount_amount']);
        $this->assertSame(18.0, $bundleWithHh['happy_hour_discount_amount']);
        $this->assertSame(28.0, $bundleWithHh['discount_amount']);
        $this->assertSame(72.0, $bundleWithHh['final_price']);
        $this->assertTrue($bundleWithHh['skipped_store_discount']);
    }

    public function test_cashback_service_picks_best_qualifying_offer_and_enforces_limits(): void
    {
        $customer = User::query()->create([
            'f_name' => 'Aisha',
            'l_name' => 'Tan',
            'phone' => '+6592223344',
            'email' => 'aisha.tan@dawoodprovision.com',
            'password' => Hash::make('StrongPass@123'),
            'status' => true,
        ]);

        $otherCustomer = User::query()->create([
            'f_name' => 'Wei',
            'l_name' => 'Lim',
            'phone' => '+6592223355',
            'email' => 'wei.lim@dawoodprovision.com',
            'password' => Hash::make('StrongPass@123'),
            'status' => true,
        ]);

        $at = Carbon::parse('2026-06-15 12:00:00');

        // 20% capped at $10 for all customers
        $pctOffer = CashBack::query()->create([
            'title' => '20% Cap $10',
            'customer_id' => '["all"]',
            'cashback_type' => 'percentage',
            'same_user_limit' => 2,
            'total_used' => 0,
            'cashback_amount' => 20,
            'min_purchase' => 30,
            'max_discount' => 10,
            'start_date' => '2026-06-01',
            'end_date' => '2026-06-30',
            'status' => true,
            'is_rental' => false,
            'is_service' => false,
        ]);

        // Flat $15 only for $customer, 1 use per user
        $flatOffer = CashBack::query()->create([
            'title' => 'VIP $15 Flat',
            'customer_id' => json_encode([(string) $customer->id]),
            'cashback_type' => 'amount',
            'same_user_limit' => 1,
            'total_used' => 0,
            'cashback_amount' => 15,
            'min_purchase' => 50,
            'max_discount' => 0,
            'start_date' => '2026-06-01',
            'end_date' => '2026-06-30',
            'status' => true,
            'is_rental' => false,
            'is_service' => false,
        ]);

        // Service-only offer should be ignored for standard ($type = null) orders
        CashBack::query()->create([
            'title' => 'Service $50',
            'customer_id' => '["all"]',
            'cashback_type' => 'amount',
            'same_user_limit' => 5,
            'total_used' => 0,
            'cashback_amount' => 50,
            'min_purchase' => 10,
            'max_discount' => 0,
            'start_date' => '2026-06-01',
            'end_date' => '2026-06-30',
            'status' => true,
            'is_rental' => false,
            'is_service' => true,
        ]);

        // Below min_purchase -> 0
        $below = $this->cashBackService->calculateForCustomer(20.00, $customer->id, null, $at);
        $this->assertSame(0.0, $below['calculated_amount']);
        $this->assertSame(0, $below['id']);

        // For $customer at $100: $15 flat beats 20% capped at $10
        $best = $this->cashBackService->calculateForCustomer(100.00, $customer->id, null, $at);
        $this->assertSame($flatOffer->id, $best['id']);
        $this->assertSame(15.0, $best['calculated_amount']);
        $this->assertSame('amount', $best['cashback_type']);

        // For $otherCustomer at $100: not targeted by VIP flat, gets 20% capped at $10
        $otherBest = $this->cashBackService->calculateForCustomer(100.00, $otherCustomer->id, null, $at);
        $this->assertSame($pctOffer->id, $otherBest['id']);
        $this->assertSame(10.0, $otherBest['calculated_amount']);

        // Record usage of VIP flat offer -> $customer hits same_user_limit=1 and falls back to 20% cap $10
        $this->cashBackService->recordUsage($flatOffer->id, $customer->id, 1001, $best);
        $this->assertSame(1, $flatOffer->fresh()->total_used);

        $secondOrder = $this->cashBackService->calculateForCustomer(100.00, $customer->id, null, $at);
        $this->assertSame($pctOffer->id, $secondOrder['id']);
        $this->assertSame(10.0, $secondOrder['calculated_amount']);

        // Service type order resolves service-only offer
        $serviceOrder = $this->cashBackService->calculateForCustomer(100.00, $customer->id, 'service', $at);
        $this->assertSame(50.0, $serviceOrder['calculated_amount']);
    }
}
