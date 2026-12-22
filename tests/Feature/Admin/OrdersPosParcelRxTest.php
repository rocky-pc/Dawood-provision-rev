<?php

namespace Tests\Feature\Admin;

use App\Models\Admin;
use App\Models\Area;
use App\Models\BusinessSetting;
use App\Models\Category;
use App\Models\DeliveryMan;
use App\Models\DeliveryManWallet;
use App\Models\DeliveryRule;
use App\Models\Item;
use App\Models\Module;
use App\Models\OfflinePayments;
use App\Models\Order;
use App\Models\OrderDetail;
use App\Models\OrderEditLog;
use App\Models\OrderTransaction;
use App\Models\ParcelCancellation;
use App\Models\PrescriptionOffer;
use App\Models\PrescriptionRequest;
use App\Models\Refund;
use App\Models\Store;
use App\Models\User;
use App\Models\Vendor;
use App\Models\ZipCode;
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

class OrdersPosParcelRxTest extends TestCase
{
    use RefreshDatabase;

    private Admin $superAdmin;

    private array $adminSession;

    private Zone $zone;

    private Module $groceryModule;

    private Module $pharmacyModule;

    private Module $parcelModule;

    private Store $store;

    private Store $pharmacyStore;

    private User $customer;

    protected function setUp(): void
    {
        parent::setUp();

        if (! Route::has('admin.order.list')) {
            Route::prefix('admin')
                ->name('admin.')
                ->middleware(['web', 'admin', 'current-module'])
                ->group(base_path('routes/admin_orders.php'));
        }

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

        $this->zone = Zone::query()->create([
            'name' => 'Singapore Central',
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
        $this->pharmacyModule = Module::query()->where('module_type', 'pharmacy')->firstOrFail();
        $this->parcelModule = Module::query()->where('module_type', 'parcel')->firstOrFail();

        $vendor = Vendor::query()->create([
            'f_name' => 'Dawood',
            'l_name' => 'Owner',
            'phone' => '+6591110001',
            'email' => 'owner@dawoodprovision.com',
            'password' => Hash::make('StrongPass@123'),
            'status' => true,
            'approval_status' => Vendor::APPROVAL_APPROVED,
            'zone_id' => $this->zone->id,
        ]);

        $this->store = Store::query()->create([
            'name' => 'Potong Pasir Grocery',
            'phone' => '+6562801111',
            'email' => 'ppg@dawoodprovision.com',
            'vendor_id' => $vendor->id,
            'zone_id' => $this->zone->id,
            'module_id' => $this->groceryModule->id,
            'status' => true,
            'active' => true,
            'approval_status' => 'approved',
            'store_business_model' => 'commission',
            'comission' => 10.0,
            'delivery' => true,
            'take_away' => true,
            'pos_system' => true,
        ]);

        $this->pharmacyStore = Store::query()->create([
            'name' => 'Potong Pasir Pharmacy',
            'phone' => '+6562802222',
            'email' => 'ppp@dawoodprovision.com',
            'vendor_id' => $vendor->id,
            'zone_id' => $this->zone->id,
            'module_id' => $this->pharmacyModule->id,
            'status' => true,
            'active' => true,
            'approval_status' => 'approved',
            'prescription_order' => true,
            'delivery' => true,
            'take_away' => true,
        ]);

        $this->customer = User::query()->create([
            'f_name' => 'Mei',
            'l_name' => 'Ling',
            'phone' => '+6598880001',
            'email' => 'mei@example.com',
            'password' => Hash::make('StrongPass@123'),
            'zone_id' => $this->zone->id,
            'wallet_balance' => 150.00,
            'status' => true,
        ]);
    }

    public function test_orders_11_tabs_dm_assignment_shipping_offline_invoices_edit_and_repeat(): void
    {
        Storage::fake('public');

        $item = Item::query()->create([
            'name' => 'Ponni Rice 5kg',
            'price' => 18.00,
            'stock' => 25,
            'store_id' => $this->store->id,
            'module_id' => $this->groceryModule->id,
            'zone_id' => $this->zone->id,
            'status' => true,
            'is_approved' => true,
        ]);

        $order = Order::query()->create([
            'user_id' => $this->customer->id,
            'store_id' => $this->store->id,
            'zone_id' => $this->zone->id,
            'module_id' => $this->groceryModule->id,
            'order_type' => 'delivery',
            'order_status' => 'pending',
            'payment_method' => 'digital_payment',
            'payment_status' => 'paid',
            'order_amount' => 36.00,
            'schedule_at' => now(),
            'display_id' => 'ORD-1001',
        ]);

        OrderDetail::query()->create([
            'order_id' => $order->id,
            'item_id' => $item->id,
            'price' => 18.00,
            'quantity' => 2,
        ]);

        // 1. All 11 status tabs render cleanly
        foreach ([
            'all', 'scheduled', 'repeat', 'pending', 'accepted', 'processing',
            'item_on_the_way', 'delivered', 'canceled', 'failed', 'refunded',
        ] as $tab) {
            $this->actingAs($this->superAdmin, 'admin')
                ->withSession($this->adminSession)
                ->get("/admin/order/list/{$tab}?module_id={$this->groceryModule->id}")
                ->assertStatus(200)
                ->assertSee('Orders\/Index');
        }

        // 2. Order Details page
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->get("/admin/order/details/{$order->id}")
            ->assertStatus(200)
            ->assertSee('Orders\/Show');

        // 3. Panel DM assignment checks active/approved & cash-in-hand limit
        $dmHighCash = DeliveryMan::query()->create([
            'f_name' => 'Busy',
            'l_name' => 'Driver',
            'phone' => '+6597770001',
            'email' => 'busy@example.com',
            'password' => Hash::make('StrongPass@123'),
            'zone_id' => $this->zone->id,
            'status' => true,
            'active' => true,
            'application_status' => 'approved',
            'current_orders' => 5, // at dm_maximum_orders limit
            'identity_image' => '[]',
        ]);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson("/admin/order/add-delivery-man/{$order->id}/{$dmHighCash->id}")
            ->assertStatus(400);

        $dmReady = DeliveryMan::query()->create([
            'f_name' => 'Ready',
            'l_name' => 'Rider',
            'phone' => '+6597770002',
            'email' => 'ready@example.com',
            'password' => Hash::make('StrongPass@123'),
            'zone_id' => $this->zone->id,
            'status' => true,
            'active' => true,
            'earning' => true,
            'type' => 'zone_wise',
            'application_status' => 'approved',
            'current_orders' => 0,
            'identity_image' => '[]',
        ]);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson("/admin/order/add-delivery-man/{$order->id}/{$dmReady->id}")
            ->assertStatus(200)
            ->assertJson(['ok' => true]);

        $this->assertSame('accepted', $order->fresh()->order_status);
        $this->assertSame(1, $dmReady->fresh()->current_orders);

        // 4. Shipping address update checks zone containment
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson("/admin/order/update-shipping/{$order->id}", [
                'contact_person_name' => 'Mei Ling',
                'contact_person_number' => '+6598880001',
                'address_type' => 'Home',
                'address' => 'Outside SG Zone',
                'latitude' => 1.50,
                'longitude' => 103.50,
            ])
            ->assertStatus(422);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson("/admin/order/update-shipping/{$order->id}", [
                'contact_person_name' => 'Mei Ling',
                'contact_person_number' => '+6598880001',
                'address_type' => 'Home',
                'address' => '137 Potong Pasir Ave 3',
                'latitude' => 1.335,
                'longitude' => 103.867,
            ])
            ->assertStatus(200);

        // 5. Proof upload + payment ref + delivered transition
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson("/admin/order/proof/{$order->id}", [
                'order_proof' => [
                    UploadedFile::fake()->image('proof1.jpg'),
                    UploadedFile::fake()->image('proof2.jpg'),
                ],
            ])
            ->assertStatus(200);

        // Delivered blocked before transaction_reference on digital order
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson("/admin/order/status/{$order->id}", ['order_status' => 'delivered'])
            ->assertStatus(422);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson("/admin/order/payment-ref/{$order->id}", ['transaction_reference' => 'PAYNOW-9988'])
            ->assertStatus(200);

        // 6. Live Order Edit before delivery
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->get("/admin/order/edit/{$order->id}")
            ->assertStatus(200)
            ->assertSee('Orders\/Edit');

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson("/admin/order/edit/{$order->id}/update", [
                'items' => [
                    ['item_id' => $item->id, 'quantity' => 3],
                ],
                'note' => 'Added 1 bag',
            ])
            ->assertStatus(200)
            ->assertJson(['ok' => true]);

        $this->assertSame(1, OrderEditLog::query()->where('order_id', $order->id)->count());
        $this->assertEquals(54.00, $order->fresh()->order_amount);

        // Now mark delivered -> creates OrderTransaction
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson("/admin/order/status/{$order->id}", ['order_status' => 'delivered'])
            ->assertStatus(200);

        $this->assertDatabaseHas('order_transactions', ['order_id' => $order->id]);

        // 7. DomPDF Invoices (A4 & 80mm thermal)
        $a4 = $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->get("/admin/order/invoice/{$order->id}/a4");
        $a4->assertStatus(200);
        $this->assertStringStartsWith('%PDF-', $a4->getContent());

        $thermal = $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->get("/admin/order/invoice/{$order->id}/thermal");
        $thermal->assertStatus(200);
        $this->assertStringStartsWith('%PDF-', $thermal->getContent());

        // 8. Export CSV
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->get('/admin/order/export/all/csv')
            ->assertStatus(200);

        // 9. Offline payment verification queue (yes / switched_to_cod / no)
        $offlineOrder = Order::query()->create([
            'user_id' => $this->customer->id,
            'store_id' => $this->store->id,
            'zone_id' => $this->zone->id,
            'module_id' => $this->groceryModule->id,
            'order_type' => 'delivery',
            'order_status' => 'pending',
            'payment_method' => 'offline_payment',
            'payment_status' => 'unpaid',
            'order_amount' => 45.00,
            'schedule_at' => now(),
        ]);

        OfflinePayments::query()->create([
            'order_id' => $offlineOrder->id,
            'payment_info' => json_encode(['method_name' => 'PayNow UEN']),
            'status' => 'pending',
        ]);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->get('/admin/order/offline/payment/list/pending')
            ->assertStatus(200)
            ->assertSee('Orders\/OfflinePayments');

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson("/admin/order/offline/payment/verify/{$offlineOrder->id}", ['verify' => 'yes'])
            ->assertStatus(200);

        $this->assertSame('paid', $offlineOrder->fresh()->payment_status);
        $this->assertSame('confirmed', $offlineOrder->fresh()->order_status);
        $this->assertSame('PayNow UEN', $offlineOrder->fresh()->payment_method);

        $offlineOrder2 = Order::query()->create([
            'user_id' => $this->customer->id,
            'store_id' => $this->store->id,
            'zone_id' => $this->zone->id,
            'module_id' => $this->groceryModule->id,
            'order_type' => 'delivery',
            'order_status' => 'pending',
            'payment_method' => 'offline_payment',
            'payment_status' => 'unpaid',
            'order_amount' => 25.00,
            'schedule_at' => now(),
        ]);
        OfflinePayments::query()->create(['order_id' => $offlineOrder2->id, 'status' => 'pending']);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson("/admin/order/offline/payment/verify/{$offlineOrder2->id}", ['verify' => 'switched_to_cod'])
            ->assertStatus(200);
        $this->assertSame('cash_on_delivery', $offlineOrder2->fresh()->payment_method);

        // 10. Repeat Order show, reschedule, cancel
        $repeatParent = Order::query()->create([
            'user_id' => $this->customer->id,
            'store_id' => $this->store->id,
            'zone_id' => $this->zone->id,
            'module_id' => $this->pharmacyModule->id,
            'order_type' => 'delivery',
            'order_status' => 'confirmed',
            'payment_method' => 'cash_on_delivery',
            'repeat_type' => 'weekly',
            'schedule_at' => now()->addDays(2),
            'order_amount' => 30.00,
        ]);
        $repeatChild = Order::query()->create([
            'user_id' => $this->customer->id,
            'store_id' => $this->store->id,
            'zone_id' => $this->zone->id,
            'module_id' => $this->pharmacyModule->id,
            'order_type' => 'delivery',
            'order_status' => 'pending',
            'payment_method' => 'cash_on_delivery',
            'repeat_type' => 'weekly',
            'parent_order_id' => $repeatParent->id,
            'schedule_at' => now()->addDays(2),
            'order_amount' => 30.00,
        ]);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->get("/admin/order/repeat/{$repeatParent->id}")
            ->assertStatus(200)
            ->assertSee('Orders\/RepeatShow');

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson("/admin/order/repeat/{$repeatChild->id}/reschedule", [
                'schedule_at' => now()->addDays(3)->format('Y-m-d H:i:s'),
            ])
            ->assertStatus(200);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson("/admin/order/repeat/{$repeatParent->id}/cancel", ['reason' => 'No longer needed'])
            ->assertStatus(200);
        $this->assertSame('canceled', $repeatChild->fresh()->order_status);
    }

    public function test_refunds_and_order_cancel_reasons_crud(): void
    {
        $deliveredOrder = Order::query()->create([
            'user_id' => $this->customer->id,
            'store_id' => $this->store->id,
            'zone_id' => $this->zone->id,
            'module_id' => $this->groceryModule->id,
            'order_type' => 'delivery',
            'order_status' => 'delivered',
            'payment_method' => 'digital_payment',
            'payment_status' => 'paid',
            'order_amount' => 45.00,
            'delivery_charge' => 5.00,
            'delivered' => now()->subHour(),
            'schedule_at' => now()->subHours(2),
        ]);

        app(\App\Services\Order\OrderTransactionService::class)->createOrderTransaction($deliveredOrder, 'admin');

        $deliveredOrder->update(['order_status' => 'refund_requested']);

        $refund = Refund::query()->create([
            'order_id' => $deliveredOrder->id,
            'user_id' => $this->customer->id,
            'order_status' => 'refund_requested',
            'customer_reason' => 'Wrong item',
            'refund_amount' => 40.00,
            'refund_status' => 'pending',
            'refund_method' => 'wallet',
        ]);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->get('/admin/refund/all')
            ->assertStatus(200)
            ->assertSee('Orders\/Refunds');

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/refund/reason/store', ['reason' => 'Expired goods'])
            ->assertStatus(201);

        $reasonId = (int) \App\Models\RefundReason::query()->value('id');

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson("/admin/refund/approve/{$refund->id}", ['admin_note' => 'Verified'])
            ->assertStatus(200)
            ->assertJson(['ok' => true, 'refund_amount' => 40.0]);

        $this->assertSame('refunded', $deliveredOrder->fresh()->order_status);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->deleteJson("/admin/refund/reason/delete/{$reasonId}")
            ->assertStatus(200);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/refund/mode')
            ->assertStatus(200)
            ->assertJson(['refund_active_status' => false]);

        // Order Cancel Reasons CRUD
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->get('/admin/business-settings/order-cancel-reasons')
            ->assertStatus(200)
            ->assertSee('Orders\/CancelReasons');

        $crRes = $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/business-settings/order-cancel-reasons/store', [
                'reason' => 'Out of stock',
                'user_type' => 'admin',
            ])
            ->assertStatus(201);

        $crId = (int) $crRes->json('reason.id');

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->putJson("/admin/business-settings/order-cancel-reasons/update/{$crId}", [
                'reason' => 'Item unavailable',
                'user_type' => 'store',
            ])
            ->assertStatus(200);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson("/admin/business-settings/order-cancel-reasons/status/{$crId}")
            ->assertStatus(200);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->deleteJson("/admin/business-settings/order-cancel-reasons/delete/{$crId}")
            ->assertStatus(200);
    }

    public function test_pos_terminal_quote_quick_customer_and_place_order(): void
    {
        $area = Area::query()->create([
            'zone_id' => $this->zone->id,
            'name' => 'Potong Pasir',
            'display_name' => 'Potong Pasir',
            'status' => true,
        ]);

        ZipCode::query()->create([
            'zone_id' => $this->zone->id,
            'zip_code' => '350137',
            'status' => true,
        ]);

        $rule = DeliveryRule::query()->create([
            'zone_id' => $this->zone->id,
            'module_id' => $this->groceryModule->id,
            'name' => 'SG Flat 4',
            'pricing_method' => DeliveryRule::METHOD_FIXED,
            'minimum_delivery_charge' => 4.00,
            'status' => true,
        ]);
        $rule->modules()->sync([$this->groceryModule->id]);

        $cat = Category::query()->create([
            'name' => 'Grains',
            'parent_id' => 0,
            'position' => 0,
            'module_id' => $this->groceryModule->id,
            'status' => true,
        ]);

        $item = Item::query()->create([
            'name' => 'Idli Rice 5kg',
            'price' => 14.00,
            'tax' => 9.0,
            'stock' => 20,
            'store_id' => $this->store->id,
            'category_id' => $cat->id,
            'module_id' => $this->groceryModule->id,
            'zone_id' => $this->zone->id,
            'status' => true,
            'is_approved' => true,
        ]);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->get('/admin/pos')
            ->assertStatus(200)
            ->assertSee('POS\/Terminal');

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->getJson("/admin/pos/items?store_id={$this->store->id}&search=Idli")
            ->assertStatus(200)
            ->assertJsonCount(1, 'items');

        $quoteRes = $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/pos/quote', [
                'store_id' => $this->store->id,
                'user_id' => $this->customer->id,
                'items' => [['item_id' => $item->id, 'quantity' => 2]],
                'order_type' => 'delivery',
                'distance_km' => 2.0,
            ])
            ->assertStatus(200);

        $this->assertEquals(28.00, $quoteRes->json('subtotal'));
        $this->assertEquals(4.00, $quoteRes->json('delivery_charge'));

        // Quick customer create
        $custRes = $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/pos/customer-store', [
                'f_name' => 'Bala',
                'l_name' => 'Subramaniam',
                'email' => 'bala@example.com',
                'phone' => '+6596660001',
            ])
            ->assertStatus(201);

        $newCustId = (int) $custRes->json('customer.id');

        // Wallet checkout debits customer wallet & deducts stock
        $placeRes = $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/pos/place-order', [
                'store_id' => $this->store->id,
                'user_id' => $this->customer->id,
                'payment_method' => 'wallet',
                'order_type' => 'pos',
                'items' => [['item_id' => $item->id, 'quantity' => 2]],
            ])
            ->assertStatus(201)
            ->assertJson(['ok' => true]);

        $this->assertEquals(18, $item->fresh()->stock);
        // 28.00 + 9% tax (2.52) = 30.52 -> wallet 150 - 30.52 = 119.48
        $this->assertEquals(119.48, $this->customer->fresh()->wallet_balance);
        $this->assertSame('paid', $placeRes->json('order.payment_status'));
        $this->assertDatabaseHas('order_transactions', ['order_id' => $placeRes->json('order.id')]);
        $this->assertGreaterThan(0, $newCustId);
    }

    public function test_parcel_management_categories_weights_dimensions_and_prescriptions(): void
    {
        // 1. Parcel Categories & Weights/Dimensions
        $catRes = $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/parcel/category/store', [
                'name' => 'Documents',
                'description' => 'Important envelopes',
                'charge' => 3.50,
            ])
            ->assertStatus(201);
        $catId = (int) $catRes->json('category.id');

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson("/admin/parcel/category/status/{$catId}")
            ->assertStatus(200);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->get('/admin/delivery-management/weight-dimension')
            ->assertStatus(200)
            ->assertSee('Parcel\/WeightsDimensions');

        $wRes = $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/delivery-management/weight/store', [
                'name' => 'Light 0-2kg',
                'from_weight' => 0,
                'to_weight' => 2,
            ])
            ->assertStatus(201);

        $dRes = $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/delivery-management/dimension/store', [
                'name' => 'Small Box',
                'max_length' => 30,
                'max_width' => 20,
                'max_height' => 15,
            ])
            ->assertStatus(201);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->deleteJson('/admin/delivery-management/weight/delete/' . $wRes->json('weight.id'))
            ->assertStatus(200);
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->deleteJson('/admin/delivery-management/dimension/delete/' . $dRes->json('dimension.id'))
            ->assertStatus(200);

        // 2. Parcel Settings & Instructions & Cancellation Reasons
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->get('/admin/parcel/settings')
            ->assertStatus(200)
            ->assertSee('Parcel\/Settings');

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/parcel/settings', [
                'parcel_commission_dm' => 80,
                'parcel_cancellation_basic_setup' => ['return_fee_status' => 1, 'return_fee' => 20],
            ])
            ->assertStatus(200);

        // 3. Parcel Orders -> Cancel after pickup -> Return settlement
        $dm = DeliveryMan::query()->create([
            'f_name' => 'Parcel',
            'l_name' => 'Boy',
            'phone' => '+6595550001',
            'email' => 'pboy@example.com',
            'password' => Hash::make('StrongPass@123'),
            'zone_id' => $this->zone->id,
            'status' => true,
            'active' => true,
            'earning' => true,
            'type' => 'zone_wise',
            'application_status' => 'approved',
            'identity_image' => '[]',
        ]);

        $parcelOrder = Order::query()->create([
            'user_id' => $this->customer->id,
            'zone_id' => $this->zone->id,
            'module_id' => $this->parcelModule->id,
            'parcel_category_id' => $catId,
            'delivery_man_id' => $dm->id,
            'order_type' => 'parcel',
            'order_status' => 'picked_up',
            'payment_method' => 'digital_payment',
            'payment_status' => 'paid',
            'order_amount' => 20.00,
            'delivery_charge' => 20.00,
            'original_delivery_charge' => 20.00,
            'schedule_at' => now(),
        ]);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->get('/admin/parcel/orders/all')
            ->assertStatus(200)
            ->assertSee('Parcel\/Orders');

        $cancelRes = $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson("/admin/parcel/cancel/{$parcelOrder->id}", [
                'reason' => 'Recipient unreachable',
                'delivery_cancelled_by' => 'customer',
            ])
            ->assertStatus(200);

        $otp = $cancelRes->json('cancellation.return_otp');
        $this->assertNotEmpty($otp);
        $this->assertEquals(4.00, $cancelRes->json('cancellation.return_fee')); // 20% of 20

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson("/admin/parcel/return/{$parcelOrder->id}", ['return_otp' => $otp])
            ->assertStatus(200);

        $this->assertSame('returned', $parcelOrder->fresh()->order_status);
        $this->assertDatabaseHas('order_transactions', ['order_id' => $parcelOrder->id]);

        // 4. Prescription Requests: Index, Show, Assign, Offer (stock reserve), Cancel (stock release)
        $med = Item::query()->create([
            'name' => 'Paracetamol 500mg',
            'price' => 5.00,
            'stock' => 30,
            'store_id' => $this->pharmacyStore->id,
            'module_id' => $this->pharmacyModule->id,
            'zone_id' => $this->zone->id,
            'status' => true,
            'is_approved' => true,
        ]);

        $rx = PrescriptionRequest::query()->create([
            'user_id' => $this->customer->id,
            'module_id' => $this->pharmacyModule->id,
            'zone_id' => $this->zone->id,
            'order_type' => 'delivery',
            'images' => ['rx1.jpg'],
            'instructions' => 'Take after food',
            'status' => 'pending',
        ]);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->get("/admin/prescription-request?module_id={$this->pharmacyModule->id}")
            ->assertStatus(200)
            ->assertSee('Prescriptions\/Index');

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->get("/admin/prescription-request/show/{$rx->id}?module_id={$this->pharmacyModule->id}")
            ->assertStatus(200)
            ->assertSee('Prescriptions\/Show');

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson("/admin/prescription-request/assign/{$rx->id}?module_id={$this->pharmacyModule->id}", [
                'store_id' => $this->pharmacyStore->id,
            ])
            ->assertStatus(200);

        $this->assertSame('assigned', $rx->fresh()->status);

        $offerRes = $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson("/admin/prescription-request/offer/{$rx->id}?module_id={$this->pharmacyModule->id}", [
                'store_id' => $this->pharmacyStore->id,
                'items' => [
                    ['item_id' => $med->id, 'type' => 'available', 'quantity' => 4, 'price' => 5.00],
                ],
            ])
            ->assertStatus(201);

        $this->assertSame(26, $med->fresh()->stock); // 30 - 4 reserved
        $this->assertTrue((bool) PrescriptionOffer::query()->find($offerRes->json('offer.id'))->stock_reserved);

        // Cancel Rx releases reserved stock back to 30
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson("/admin/prescription-request/cancel/{$rx->id}?module_id={$this->pharmacyModule->id}")
            ->assertStatus(200);

        $this->assertSame('cancelled', $rx->fresh()->status);
        $this->assertSame(30, $med->fresh()->stock);
    }

    public function test_rbac_blocks_unauthorized_admin_role_from_orders_pos_parcel_and_rx(): void
    {
        // Role 4 = Catalog Manager (lacks order, pos, parcel, prescription_request)
        $catalogAdmin = Admin::query()->create([
            'f_name' => 'Cat',
            'l_name' => 'Mgr',
            'email' => 'catmgr@dawoodprovision.com',
            'phone' => '+6590004444',
            'password' => Hash::make('StrongPass@123'),
            'role_id' => 4,
            'is_logged_in' => true,
            'login_remember_token' => Str::random(60),
        ]);

        $session = ['login_remember_token' => $catalogAdmin->login_remember_token];

        $this->actingAs($catalogAdmin, 'admin')->withSession($session)->getJson('/admin/order/list/all')->assertStatus(403);
        $this->actingAs($catalogAdmin, 'admin')->withSession($session)->getJson('/admin/pos')->assertStatus(403);
        $this->actingAs($catalogAdmin, 'admin')->withSession($session)->getJson('/admin/parcel/orders/all')->assertStatus(403);
        $this->actingAs($catalogAdmin, 'admin')->withSession($session)->getJson('/admin/prescription-request')->assertStatus(403);
    }
}
