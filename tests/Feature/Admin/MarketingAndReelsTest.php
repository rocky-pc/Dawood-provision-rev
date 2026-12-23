<?php

namespace Tests\Feature\Admin;

use App\Models\Admin;
use App\Models\AdminRole;
use App\Models\Category;
use App\Models\Item;
use App\Models\Module;
use App\Models\Store;
use App\Models\Vendor;
use App\Models\Zone;
use Database\Seeders\AdminRoleSeeder;
use Database\Seeders\BusinessSettingSeeder;
use Database\Seeders\ModuleSeeder;
use Database\Seeders\SingaporeZone2Seeder;
use Database\Seeders\SuperAdminSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Tests\TestCase;

class MarketingAndReelsTest extends TestCase
{
    use RefreshDatabase;

    private Admin $superAdmin;

    private array $adminSession;

    private int $groceryModId;

    private int $zoneId;

    private Store $store;

    private Category $category;

    private Item $itemA;

    private Item $itemB;

    protected function setUp(): void
    {
        parent::setUp();

        if (! Route::has('admin.coupon.add-new')) {
            Route::prefix('admin')
                ->name('admin.')
                ->middleware(['web', 'admin', 'current-module'])
                ->group(base_path('routes/admin_marketing.php'));
        }

        Storage::fake('public');

        $this->seed([
            AdminRoleSeeder::class,
            ModuleSeeder::class,
            BusinessSettingSeeder::class,
            SingaporeZone2Seeder::class,
            SuperAdminSeeder::class,
        ]);

        $this->superAdmin = Admin::query()->where('role_id', 1)->firstOrFail();
        $this->superAdmin->login_remember_token = Str::random(60);
        $this->superAdmin->save();
        $this->adminSession = ['login_remember_token' => $this->superAdmin->login_remember_token];

        $this->groceryModId = (int) Module::query()->where('module_type', 'grocery')->value('id');
        $this->zoneId = (int) Zone::query()->where('status', true)->value('id');

        $this->category = Category::query()->create([
            'name' => 'Marketing Test Category',
            'parent_id' => 0,
            'position' => 0,
            'module_id' => $this->groceryModId,
            'status' => true,
        ]);

        $this->store = $this->createStore($this->groceryModId, $this->zoneId, 'Orchard Fresh');

        $this->itemA = Item::query()->create([
            'name' => 'Kaya Toast Set',
            'price' => 10.00,
            'stock' => 40,
            'store_id' => $this->store->id,
            'module_id' => $this->groceryModId,
            'category_id' => $this->category->id,
            'status' => true,
            'is_approved' => true,
        ]);

        $this->itemB = Item::query()->create([
            'name' => 'Kopi O Kosong',
            'price' => 4.00,
            'stock' => 50,
            'store_id' => $this->store->id,
            'module_id' => $this->groceryModId,
            'category_id' => $this->category->id,
            'status' => true,
            'is_approved' => true,
        ]);
    }

    public function test_coupons_campaigns_and_flash_sales_crud(): void
    {
        // 1. Coupons
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->get('/admin/coupon/add-new')
            ->assertStatus(200)
            ->assertSee('Marketing\/Coupons');

        $gen = $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->getJson('/admin/coupon/generate-code')
            ->assertStatus(200);
        $this->assertSame(10, strlen((string) $gen->json('code')));

        $couponRes = $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/coupon/store', [
                'title' => 'SG National Day',
                'code' => 'sg59deal',
                'coupon_type' => 'default',
                'discount_type' => 'percent',
                'discount' => 15,
                'min_purchase' => 20,
                'max_discount' => 12,
                'limit' => 2,
                'start_date' => '2026-08-01',
                'expire_date' => '2026-08-31',
                'module_id' => $this->groceryModId,
            ])
            ->assertStatus(201);
        $couponId = (int) $couponRes->json('coupon.id');
        $this->assertDatabaseHas('coupons', ['id' => $couponId, 'code' => 'SG59DEAL']);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson("/admin/coupon/update/{$couponId}", [
                'title' => 'SG National Day Updated',
                'code' => 'sg59deal',
                'coupon_type' => 'default',
                'discount_type' => 'amount',
                'discount' => 5,
                'start_date' => '2026-08-01',
                'expire_date' => '2026-08-31',
            ])
            ->assertStatus(200)
            ->assertJsonPath('coupon.title', 'SG National Day Updated');

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson("/admin/coupon/status/{$couponId}", ['status' => false])
            ->assertStatus(200)
            ->assertJson(['ok' => true, 'status' => false]);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->get('/admin/coupon/export/csv')
            ->assertStatus(200);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->deleteJson("/admin/coupon/delete/{$couponId}")
            ->assertStatus(200);

        // 2. Basic Campaigns
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->get('/admin/campaign/basic/list')
            ->assertStatus(200)
            ->assertSee('Marketing\/BasicCampaigns');

        $basicRes = $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/campaign/store/basic', [
                'title' => 'Mid-Autumn Festival',
                'start_date' => '2026-09-01',
                'end_date' => '2026-09-15',
                'module_id' => $this->groceryModId,
            ])
            ->assertStatus(201);
        $basicId = (int) $basicRes->json('campaign.id');

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson("/admin/campaign/add-store/{$basicId}", ['store_id' => $this->store->id])
            ->assertStatus(200);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson("/admin/campaign/status/basic/{$basicId}", ['status' => false])
            ->assertStatus(200)
            ->assertJson(['ok' => true, 'status' => false]);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->deleteJson("/admin/campaign/remove-store/{$basicId}/{$this->store->id}")
            ->assertStatus(200);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->deleteJson("/admin/campaign/delete/{$basicId}")
            ->assertStatus(200);

        // 3. Item Campaigns
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->get('/admin/campaign/item/list')
            ->assertStatus(200)
            ->assertSee('Marketing\/ItemCampaigns');

        $itemCampRes = $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/campaign/store/item', [
                'title' => 'Mooncake Promo',
                'store_id' => $this->store->id,
                'category_id' => $this->category->id,
                'price' => 25.00,
                'discount' => 10,
                'discount_type' => 'percent',
                'start_date' => '2026-09-01',
                'end_date' => '2026-09-10',
            ])
            ->assertStatus(201);
        $itemCampId = (int) $itemCampRes->json('campaign.id');

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson("/admin/campaign/item/update/{$itemCampId}", [
                'title' => 'Mooncake Promo Updated',
                'price' => 22.00,
                'start_date' => '2026-09-01',
                'end_date' => '2026-09-12',
            ])
            ->assertStatus(200);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson("/admin/campaign/status/item/{$itemCampId}", ['status' => false])
            ->assertStatus(200);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->get('/admin/campaign/item-campaign-export/csv')
            ->assertStatus(200);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->deleteJson("/admin/campaign/item/delete/{$itemCampId}")
            ->assertStatus(200);

        // 4. Flash Sales (100% split validation + product pivot)
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->get('/admin/flash-sale/add-new')
            ->assertStatus(200)
            ->assertSee('Marketing\/FlashSales');

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/flash-sale/store', [
                'title' => 'Bad Split Flash',
                'module_id' => $this->groceryModId,
                'admin_discount_percentage' => 50,
                'store_discount_percentage' => 30,
                'start_date' => '2026-07-01',
                'end_date' => '2026-07-05',
            ])
            ->assertStatus(422);

        $fsRes = $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/flash-sale/store', [
                'title' => '7.7 Flash Sale',
                'module_id' => $this->groceryModId,
                'admin_discount_percentage' => 60,
                'store_discount_percentage' => 40,
                'start_date' => '2026-07-07',
                'end_date' => '2026-07-08',
            ])
            ->assertStatus(201);
        $fsId = (int) $fsRes->json('flash_sale.id');

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson("/admin/flash-sale/add-product/{$fsId}", [
                'item_id' => $this->itemA->id,
                'stock' => 999,
                'discount' => 20,
                'discount_type' => 'percent',
            ])
            ->assertStatus(422);

        $fsItemRes = $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson("/admin/flash-sale/add-product/{$fsId}", [
                'item_id' => $this->itemA->id,
                'stock' => 10,
                'discount' => 25,
                'discount_type' => 'percent',
            ])
            ->assertStatus(201);
        $fsPivotId = (int) $fsItemRes->json('flash_sale_item.id');

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson("/admin/flash-sale/publish/{$fsId}", ['is_publish' => false])
            ->assertStatus(200)
            ->assertJson(['ok' => true, 'is_publish' => false]);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->deleteJson("/admin/flash-sale/delete-product/{$fsPivotId}")
            ->assertStatus(200);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->deleteJson("/admin/flash-sale/delete/{$fsId}")
            ->assertStatus(200);
    }

    public function test_bogo_happy_hours_bundles_cashback_and_advertisements(): void
    {
        // 1. BOGO Offer
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->get('/admin/bogo-offer')
            ->assertStatus(200)
            ->assertSee('Marketing\/Bogo');

        $bogoRes = $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/bogo-offer/store', [
                'title' => 'Buy 1 Get 1 Kopi',
                'module_id' => $this->groceryModId,
                'buy_qty' => 1,
                'get_qty' => 1,
                'start_date' => '2026-07-01',
                'end_date' => '2026-07-31',
            ])
            ->assertStatus(201);
        $bogoId = (int) $bogoRes->json('offer.id');

        $enrollRes = $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson("/admin/bogo-offer/add-store/{$bogoId}", [
                'store_id' => $this->store->id,
            ])
            ->assertStatus(201);
        $enrollmentId = (int) $enrollRes->json('enrollment.id');

        // Mismatched quantities -> 422
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson("/admin/bogo-offer/enroll-items/{$enrollmentId}", [
                'items' => [
                    ['item_id' => $this->itemA->id, 'type' => 'buy', 'quantity' => 2],
                    ['item_id' => $this->itemB->id, 'type' => 'get', 'quantity' => 1],
                ],
            ])
            ->assertStatus(422);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson("/admin/bogo-offer/enroll-items/{$enrollmentId}", [
                'items' => [
                    ['item_id' => $this->itemA->id, 'type' => 'buy', 'quantity' => 1],
                    ['item_id' => $this->itemB->id, 'type' => 'get', 'quantity' => 1],
                ],
            ])
            ->assertStatus(201)
            ->assertJsonPath('bundle_price', 10);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson("/admin/bogo-offer/status/{$bogoId}", ['status' => false])
            ->assertStatus(200);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->deleteJson("/admin/bogo-offer/delete/{$bogoId}")
            ->assertStatus(200);

        // 2. Happy Hour (with overlap 409 guard)
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->get('/admin/happy-hour')
            ->assertStatus(200)
            ->assertSee('Marketing\/HappyHour');

        $hhRes = $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/happy-hour/store', [
                'title' => 'Tea Time Happy Hour',
                'module_id' => $this->groceryModId,
                'discount' => 20,
                'duration_type' => 'daily',
                'start_date' => '2026-07-10',
                'end_date' => '2026-07-12',
                'start_time' => '14:00',
                'end_time' => '17:00',
            ])
            ->assertStatus(201);
        $hhId = (int) $hhRes->json('happy_hour.id');

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/happy-hour/store', [
                'title' => 'Overlapping Happy Hour',
                'module_id' => $this->groceryModId,
                'discount' => 15,
                'duration_type' => 'daily',
                'start_date' => '2026-07-11',
                'end_date' => '2026-07-12',
                'start_time' => '15:00',
                'end_time' => '18:00',
            ])
            ->assertStatus(409);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson("/admin/happy-hour/add-store/{$hhId}", ['store_id' => $this->store->id])
            ->assertStatus(201);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->deleteJson("/admin/happy-hour/delete/{$hhId}")
            ->assertStatus(200);

        // 3. Bundles
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->get('/admin/bundle')
            ->assertStatus(200)
            ->assertSee('Marketing\/Bundles');

        $bundleRes = $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/bundle/store', [
                'store_id' => $this->store->id,
                'module_id' => $this->groceryModId,
                'name' => 'Breakfast Combo',
                'start_date' => '2026-07-01',
                'end_date' => '2026-07-30',
                'discount_percentage' => 20,
                'items' => [
                    ['item_id' => $this->itemA->id, 'quantity' => 1],
                    ['item_id' => $this->itemB->id, 'quantity' => 2],
                ],
            ])
            ->assertStatus(201);
        $bundleId = (int) $bundleRes->json('bundle.id');
        $this->assertEquals(18.0, (float) $bundleRes->json('bundle.base_price'));
        $this->assertEquals(14.4, (float) $bundleRes->json('bundle.discounted_price'));

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson("/admin/bundle/status/{$bundleId}", ['status' => false])
            ->assertStatus(200);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->deleteJson("/admin/bundle/delete/{$bundleId}")
            ->assertStatus(200);

        // 4. CashBack
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->get('/admin/users/cashback')
            ->assertStatus(200)
            ->assertSee('Marketing\/CashBack');

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/users/cashback/store', [
                'title' => 'Invalid Flat',
                'cashback_type' => 'amount',
                'cashback_amount' => 20,
                'min_purchase' => 15,
                'start_date' => '2026-07-01',
                'end_date' => '2026-07-31',
            ])
            ->assertStatus(422);

        $cbRes = $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/users/cashback/store', [
                'title' => '10% Weekend Cashback',
                'cashback_type' => 'percentage',
                'cashback_amount' => 10,
                'min_purchase' => 30,
                'max_discount' => 8,
                'start_date' => '2026-07-01',
                'end_date' => '2026-07-31',
            ])
            ->assertStatus(201);
        $cbId = (int) $cbRes->json('cashback.id');

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson("/admin/users/cashback/status/{$cbId}", ['status' => false])
            ->assertStatus(200);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->deleteJson("/admin/users/cashback/delete/{$cbId}")
            ->assertStatus(200);

        // 5. Advertisements
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->get('/admin/advertisement')
            ->assertStatus(200)
            ->assertSee('Marketing\/Advertisements');

        $adRes = $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/advertisement/store', [
                'store_id' => $this->store->id,
                'module_id' => $this->groceryModId,
                'add_type' => 'store_promotion',
                'title' => 'Orchard Fresh Spotlight',
                'start_date' => '2026-07-01',
                'end_date' => '2026-07-31',
            ])
            ->assertStatus(201);
        $adId = (int) $adRes->json('advertisement.id');

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson("/admin/advertisement/status/{$adId}", ['status' => 'paused', 'pause_note' => 'Maintenance'])
            ->assertStatus(200)
            ->assertJson(['ok' => true, 'status' => 'paused']);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson("/admin/advertisement/paidStatus/{$adId}", ['is_paid' => true])
            ->assertStatus(200)
            ->assertJson(['ok' => true, 'is_paid' => true]);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->deleteJson("/admin/advertisement/delete/{$adId}")
            ->assertStatus(200);
    }

    public function test_banners_smart_banners_other_banners_notifications_and_reels(): void
    {
        // 1. Standard Banners
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->get('/admin/banner/add-new')
            ->assertStatus(200)
            ->assertSee('Marketing\/Banners');

        $bannerRes = $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->post('/admin/banner/store', [
                'title' => 'Orchard Grocery Deals',
                'zone_id' => $this->zoneId,
                'module_id' => $this->groceryModId,
                'banner_type' => 'store_wise',
                'store_id' => $this->store->id,
                'time_period' => 'limited',
                'start_date' => '2026-07-01',
                'end_date' => '2026-07-31',
                'featured' => true,
                'image' => UploadedFile::fake()->image('banner.png', 600, 200),
                'lang' => ['default', 'en'],
                'title_translations' => ['Orchard Grocery Deals', 'Orchard Grocery Deals EN'],
            ], ['Accept' => 'application/json'])
            ->assertStatus(201);
        $bannerId = (int) $bannerRes->json('banner.id');

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson("/admin/banner/update/{$bannerId}", [
                'title' => 'Orchard Deals Updated',
                'zone_id' => $this->zoneId,
                'banner_type' => 'default',
                'default_link' => 'https://dawoodprovision.sg/deals',
                'time_period' => 'always',
            ])
            ->assertStatus(200);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson("/admin/banner/featured/{$bannerId}", ['featured' => false])
            ->assertStatus(200)
            ->assertJson(['ok' => true, 'featured' => false]);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson("/admin/banner/status/{$bannerId}", ['status' => false])
            ->assertStatus(200)
            ->assertJson(['ok' => true, 'status' => false]);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->deleteJson("/admin/banner/delete/{$bannerId}")
            ->assertStatus(200);

        // 2. Smart Banners (including redirect_type normalization & 409 overlap check)
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->get('/admin/business-settings/zone/smart-banner')
            ->assertStatus(200)
            ->assertSee('Marketing\/SmartBanners');

        $sbRes = $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson("/admin/business-settings/zone/smart-banner/store/{$this->zoneId}", [
                'title' => 'Jurong Top Spotlight',
                'module_id' => $this->groceryModId,
                'position' => 'top',
                'redirect_type' => 'store',
                'redirect_target_id' => $this->store->id,
                'active_days' => ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
                'start_date' => '2026-07-01',
                'end_date' => '2026-07-10',
                'start_time' => '09:00',
                'end_time' => '18:00',
            ])
            ->assertStatus(201);
        $sbId = (int) $sbRes->json('smart_banner.id');
        $this->assertDatabaseHas('smart_banners', [
            'id' => $sbId,
            'redirect_type' => 'store_page',
            'active_days' => 'everyday',
        ]);

        // Overlapping smart banner in same zone & position -> 409
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson("/admin/business-settings/zone/smart-banner/store/{$this->zoneId}", [
                'title' => 'Conflicting Spotlight',
                'module_id' => $this->groceryModId,
                'position' => 'top',
                'redirect_type' => 'category',
                'redirect_target_id' => $this->category->id,
                'start_date' => '2026-07-05',
                'end_date' => '2026-07-15',
                'start_time' => '12:00',
                'end_time' => '20:00',
            ])
            ->assertStatus(409);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson("/admin/business-settings/zone/smart-banner/status/{$sbId}", ['status' => false])
            ->assertStatus(200);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->deleteJson("/admin/business-settings/zone/smart-banner/delete/{$sbId}")
            ->assertStatus(200);

        // 3. Other Promotional Banners & Why Choose Us
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->get('/admin/promotional-banner')
            ->assertStatus(200)
            ->assertSee('Marketing\/OtherBanners');

        $promoRes = $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->post('/admin/promotional-banner/store', [
                'module_id' => $this->groceryModId,
                'key' => 'bottom_section_banner',
                'image' => UploadedFile::fake()->image('promo.png', 400, 150),
            ], ['Accept' => 'application/json'])
            ->assertStatus(201);
        $promoId = (int) $promoRes->json('banner.id');

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson("/admin/promotional-banner/update-status/{$promoId}", ['status' => false])
            ->assertStatus(200);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->deleteJson("/admin/promotional-banner/delete/{$promoId}")
            ->assertStatus(200);

        $whyRes = $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/promotional-banner/why-choose/store', [
                'module_id' => $this->groceryModId,
                'title' => '30-Min Express',
                'short_description' => 'Cold-chain islandwide',
            ])
            ->assertStatus(201);
        $whyId = (int) $whyRes->json('item.id');

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson("/admin/promotional-banner/why-choose/update/{$whyId}", [
                'title' => '25-Min Express',
                'short_description' => 'Fresh groceries fast',
            ])
            ->assertStatus(200);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson("/admin/promotional-banner/why-choose/update-status/{$whyId}", ['status' => false])
            ->assertStatus(200);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->deleteJson("/admin/promotional-banner/why-choose/delete/{$whyId}")
            ->assertStatus(200);

        // 4. Push Notifications
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->get('/admin/notification/add-new')
            ->assertStatus(200)
            ->assertSee('Marketing\/Notifications');

        $notifRes = $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/notification/store', [
                'title' => 'Weekend Flash Deals',
                'description' => 'Up to 30% off fresh groceries across SG!',
                'tergat' => 'customer',
                'zone_id' => $this->zoneId,
            ])
            ->assertStatus(201);
        $notifId = (int) $notifRes->json('notification.id');

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson("/admin/notification/update/{$notifId}", [
                'title' => 'Weekend Flash Deals Updated',
                'description' => 'Updated promo message',
                'target' => 'deliveryman',
            ])
            ->assertStatus(200)
            ->assertJsonPath('notification.tergat', 'deliveryman');

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson("/admin/notification/status/{$notifId}", ['status' => false])
            ->assertStatus(200);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->get('/admin/notification/export/csv')
            ->assertStatus(200);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->deleteJson("/admin/notification/delete/{$notifId}")
            ->assertStatus(200);

        // 5. Shoppable Reels
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->get('/admin/reels')
            ->assertStatus(200)
            ->assertSee('Marketing\/Reels');

        $itemsRes = $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->getJson("/admin/reels/items?store_id={$this->store->id}")
            ->assertStatus(200);
        $this->assertCount(2, $itemsRes->json('items'));

        $reelRes = $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/reels/store', [
                'store_id' => $this->store->id,
                'module_id' => $this->groceryModId,
                'description' => 'Fresh kaya toast morning special!',
                'is_always_visible' => true,
                'productable_id' => $this->itemA->id,
                'order_now_button' => true,
            ])
            ->assertStatus(201);
        $reelId = (int) $reelRes->json('reel.id');

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson("/admin/reels/update/{$reelId}", [
                'description' => 'Updated morning special reel!',
                'is_always_visible' => false,
                'start_date' => '2026-07-01',
                'end_date' => '2026-07-15',
            ])
            ->assertStatus(200);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson("/admin/reels/status/{$reelId}", ['status' => false])
            ->assertStatus(200);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->deleteJson("/admin/reels/delete/{$reelId}")
            ->assertStatus(200);
    }

    public function test_module_rbac_denies_unauthorized_employee_with_403(): void
    {
        $dashRole = AdminRole::query()->create([
            'name' => 'Dashboard Only',
            'modules' => json_encode(['dashboard']),
            'status' => 1,
        ]);

        $emp = Admin::query()->where('role_id', '>', 1)->firstOrFail();
        $emp->role_id = $dashRole->id;
        $emp->login_remember_token = Str::random(60);
        $emp->save();
        $empSession = ['login_remember_token' => $emp->login_remember_token];

        foreach ([
            '/admin/coupon/add-new',
            '/admin/advertisement',
            '/admin/bogo-offer',
            '/admin/bundle',
            '/admin/happy-hour',
            '/admin/campaign/basic/list',
            '/admin/campaign/item/list',
            '/admin/flash-sale/add-new',
            '/admin/users/cashback',
            '/admin/banner/add-new',
            '/admin/business-settings/zone/smart-banner',
            '/admin/promotional-banner',
            '/admin/notification/add-new',
            '/admin/reels',
            '/admin/reels/items',
        ] as $url) {
            $this->actingAs($emp, 'admin')->withSession($empSession)->getJson($url)->assertStatus(403);
        }
    }

    private function createStore(int $moduleId, int $zoneId, string $name): Store
    {
        $suffix = Str::lower(Str::random(6));
        $vendor = Vendor::query()->create([
            'f_name' => 'Vendor',
            'l_name' => $suffix,
            'phone' => '+6598'.random_int(100000, 999999),
            'email' => "vendor.{$suffix}@dawoodprovision.com",
            'password' => Hash::make('StrongPass@123'),
            'status' => true,
            'approval_status' => Vendor::APPROVAL_APPROVED,
            'zone_id' => $zoneId,
        ]);

        return Store::query()->create([
            'name' => $name,
            'phone' => '+6567'.random_int(100000, 999999),
            'email' => "store.{$suffix}@dawoodprovision.com",
            'vendor_id' => $vendor->id,
            'zone_id' => $zoneId,
            'module_id' => $moduleId,
            'status' => true,
            'active' => true,
            'approval_status' => 'approved',
            'slug' => Str::slug($name).'-'.$suffix,
        ]);
    }
}
