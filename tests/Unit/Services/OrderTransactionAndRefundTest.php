<?php

namespace Tests\Unit\Services;

use App\Models\Admin;
use App\Models\AdminWallet;
use App\Models\BusinessSetting;
use App\Models\DeliveryMan;
use App\Models\DeliveryManWallet;
use App\Models\Item;
use App\Models\Module;
use App\Models\Order;
use App\Models\OrderDetail;
use App\Models\OrderEditLog;
use App\Models\OrderTransaction;
use App\Models\PharmacyItemDetails;
use App\Models\Refund;
use App\Models\Store;
use App\Models\StoreSubscription;
use App\Models\StoreWallet;
use App\Models\SubscriptionPackage;
use App\Models\User;
use App\Models\Vendor;
use App\Models\Zone;
use App\Services\Order\AdminOrderStatusService;
use App\Services\Order\OrderEditService;
use App\Services\Order\OrderTransactionService;
use App\Services\Order\RefundService;
use App\Services\Order\RepeatOrderService;
use Carbon\Carbon;
use Database\Seeders\AdminRoleSeeder;
use Database\Seeders\BusinessSettingSeeder;
use Database\Seeders\ModuleSeeder;
use Database\Seeders\SuperAdminSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class OrderTransactionAndRefundTest extends TestCase
{
    use RefreshDatabase;

    private Zone $zone;

    private Module $groceryModule;

    private Module $pharmacyModule;

    private Module $parcelModule;

    private Vendor $vendor;

    private Store $store;

    private User $customer;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed([
            AdminRoleSeeder::class,
            ModuleSeeder::class,
            BusinessSettingSeeder::class,
            SuperAdminSeeder::class,
        ]);

        $this->zone = Zone::query()->create([
            'name' => 'Potong Pasir Zone',
            'coordinates' => json_encode([
                'type' => 'Polygon',
                'coordinates' => [[
                    [103.85, 1.32],
                    [103.90, 1.32],
                    [103.90, 1.36],
                    [103.85, 1.36],
                    [103.85, 1.32],
                ]],
            ]),
            'status' => true,
        ]);

        $this->groceryModule = Module::query()->where('module_type', 'grocery')->firstOrFail();
        $this->pharmacyModule = Module::query()->where('module_type', 'pharmacy')->firstOrFail();
        $this->parcelModule = Module::query()->where('module_type', 'parcel')->firstOrFail();

        $this->vendor = Vendor::query()->create([
            'f_name' => 'Dawood',
            'l_name' => 'Merchant',
            'phone' => '+6592000001',
            'email' => 'merchant@dawoodprovision.com',
            'password' => Hash::make('StrongPass@123'),
            'status' => true,
            'approval_status' => Vendor::APPROVAL_APPROVED,
            'zone_id' => $this->zone->id,
        ]);

        $this->store = Store::query()->create([
            'name' => 'Dawood Provision Mart',
            'phone' => '+6562800001',
            'email' => 'mart@dawoodprovision.com',
            'vendor_id' => $this->vendor->id,
            'zone_id' => $this->zone->id,
            'module_id' => $this->groceryModule->id,
            'status' => true,
            'active' => true,
            'approval_status' => 'approved',
            'store_business_model' => 'commission',
            'comission' => 10.0,
            'self_delivery_system' => false,
        ]);

        $this->customer = User::query()->create([
            'f_name' => 'Aisha',
            'l_name' => 'Tan',
            'phone' => '+6593000001',
            'email' => 'aisha@example.com',
            'password' => Hash::make('StrongPass@123'),
            'zone_id' => $this->zone->id,
            'wallet_balance' => 100.00,
            'status' => true,
        ]);
    }

    public function test_non_parcel_commission_split_and_post_delivery_refund_withholds_delivery_and_fees(): void
    {
        $dm = DeliveryMan::query()->create([
            'f_name' => 'Raju',
            'l_name' => 'Rider',
            'phone' => '+6594000001',
            'email' => 'raju@example.com',
            'password' => Hash::make('StrongPass@123'),
            'zone_id' => $this->zone->id,
            'status' => true,
            'active' => true,
            'earning' => true,
            'type' => 'zone_wise',
            'application_status' => 'approved',
            'current_orders' => 1,
            'identity_image' => '[]',
        ]);

        $order = Order::query()->create([
            'user_id' => $this->customer->id,
            'store_id' => $this->store->id,
            'zone_id' => $this->zone->id,
            'module_id' => $this->groceryModule->id,
            'delivery_man_id' => $dm->id,
            'order_type' => 'delivery',
            'order_status' => 'picked_up',
            'payment_method' => 'digital_payment',
            'transaction_reference' => 'TXN-SG-001',
            'payment_status' => 'paid',
            'order_amount' => 117.00,
            'delivery_charge' => 6.00,
            'original_delivery_charge' => 4.00,
            'delivery_type' => 'express',
            'delivery_type_charge' => 2.00,
            'dm_tips' => 3.00,
            'additional_charge' => 2.00,
            'extra_packaging_amount' => 1.00,
            'total_tax_amount' => 5.00,
            'schedule_at' => now(),
        ]);

        /** @var AdminOrderStatusService $statusService */
        $statusService = app(AdminOrderStatusService::class);
        $deliveredRes = $statusService->change($order, ['order_status' => 'delivered']);
        $this->assertTrue($deliveredRes['ok']);

        $tx = OrderTransaction::query()->where('order_id', $order->id)->first();
        $this->assertNotNull($tx);

        // order_amount_base = 117 - 2 (add) - 1 (pkg) - 6 (deliv) - 5 (tax) - 3 (tips) - 2 (express) = 98.00
        // store commission = 10% of 98.00 = 9.80
        // delivery fee commission = 15% of 4.00 = 0.60; dm_commission = 3.40
        // store_amount = 98.00 + 5.00 + 1.00 - 9.80 = 94.20
        // admin_commission = 9.80 + 0.60 + 2.00 = 12.40
        $this->assertEquals(94.20, $tx->store_amount);
        $this->assertEquals(12.40, $tx->admin_commission);
        $this->assertEquals(0.60, $tx->delivery_fee_comission);
        $this->assertEquals(3.40, $tx->original_delivery_charge);

        $storeWallet = StoreWallet::query()->where('vendor_id', $this->vendor->id)->firstOrFail();
        $dmWallet = DeliveryManWallet::query()->where('delivery_man_id', $dm->id)->firstOrFail();
        $adminWallet = AdminWallet::query()->firstOrFail();

        $this->assertEquals(94.20, $storeWallet->total_earning);
        $this->assertEquals(6.40, $dmWallet->total_earning); // 3.40 + 3.00 tips
        $this->assertEquals(14.40, $adminWallet->total_commission_earning); // 10.40 + 2.00 add + 2.00 express
        $this->assertEquals(117.00, $adminWallet->digital_received);

        // Now create & approve post-delivery refund
        /** @var RefundService $refundService */
        $refundService = app(RefundService::class);
        $refund = $refundService->create($order->fresh(), [
            'customer_reason' => 'Damaged item',
        ]);
        // Create withholds delivery_charge (6), delivery_type_charge (2), dm_tips (3) => 106.00
        $this->assertEquals(106.00, $refund->refund_amount);

        $approveRes = $refundService->approveRefund($order->fresh(), ['admin_note' => 'Approved SG refund']);
        $this->assertTrue($approveRes['ok']);

        // Post-delivery refund approval also withholds additional_charge (2) and extra_packaging_amount (1) => 103.00
        $this->assertEquals(103.00, $approveRes['refund_amount']);
        $this->assertEquals('wallet', $approveRes['refund_method']);

        $this->customer->refresh();
        $this->assertEquals(203.00, $this->customer->wallet_balance);

        $tx->refresh();
        $this->assertEquals('refunded_without_delivery_charge', $tx->status);

        $storeWallet->refresh();
        $this->assertEquals(0.0, $storeWallet->total_earning);

        $adminWallet->refresh();
        $this->assertEquals(14.00, $adminWallet->digital_received); // 117 - 103
    }

    public function test_subscription_store_pays_zero_store_commission(): void
    {
        $pkg = SubscriptionPackage::query()->create([
            'package_name' => 'Pro Monthly',
            'price' => 99.00,
            'validity' => 30,
            'max_order' => '100',
            'max_product' => '100',
            'self_delivery' => true,
            'status' => true,
        ]);

        $this->store->update([
            'store_business_model' => 'subscription',
            'self_delivery_system' => true,
        ]);

        StoreSubscription::query()->create([
            'package_id' => $pkg->id,
            'store_id' => $this->store->id,
            'expiry_date' => now()->addDays(30)->toDateString(),
            'validity' => 30,
            'max_order' => '100',
            'max_product' => '100',
            'self_delivery' => true,
            'status' => true,
        ]);

        $order = Order::query()->create([
            'user_id' => $this->customer->id,
            'store_id' => $this->store->id,
            'zone_id' => $this->zone->id,
            'module_id' => $this->groceryModule->id,
            'order_type' => 'delivery',
            'order_status' => 'picked_up',
            'payment_method' => 'cash_on_delivery',
            'payment_status' => 'unpaid',
            'order_amount' => 55.00,
            'delivery_charge' => 5.00,
            'original_delivery_charge' => 5.00,
            'schedule_at' => now(),
        ]);

        $tx = app(OrderTransactionService::class)->createOrderTransaction($order, 'store');
        $this->assertNotNull($tx);
        $this->assertTrue((bool) $tx->is_subscribed);
        $this->assertEquals(0.0, $tx->commission_percentage);
        $this->assertEquals(50.00, $tx->store_amount);
        $this->assertEquals(0.0, $tx->admin_commission);
    }

    public function test_parcel_order_transaction_split(): void
    {
        BusinessSetting::setValue('parcel_commission_dm', '80');

        $dm = DeliveryMan::query()->create([
            'f_name' => 'Parcel',
            'l_name' => 'Courier',
            'phone' => '+6594000099',
            'email' => 'parcel@example.com',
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
            'delivery_man_id' => $dm->id,
            'order_type' => 'parcel',
            'order_status' => 'delivered',
            'payment_method' => 'digital_payment',
            'payment_status' => 'paid',
            'order_amount' => 22.00,
            'delivery_charge' => 20.00,
            'original_delivery_charge' => 20.00,
            'additional_charge' => 2.00,
            'schedule_at' => now(),
        ]);

        $tx = app(OrderTransactionService::class)->createOrderTransaction($parcelOrder, 'admin');
        $this->assertNotNull($tx);
        $this->assertEquals(0.0, $tx->store_amount);
        $this->assertEquals(16.00, $tx->original_delivery_charge); // 80% of 20
        $this->assertEquals(6.00, $tx->admin_commission); // 4.00 + 2.00 additional
    }

    public function test_status_guards_stock_restore_and_pre_delivery_refund_on_cancel(): void
    {
        $item = Item::query()->create([
            'name' => 'Basmati Rice 5kg',
            'price' => 15.00,
            'stock' => 10,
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
            'order_amount' => 30.00,
            'schedule_at' => now(),
        ]);

        OrderDetail::query()->create([
            'order_id' => $order->id,
            'item_id' => $item->id,
            'price' => 15.00,
            'quantity' => 2,
        ]);

        $statusService = app(AdminOrderStatusService::class);

        // 1. Cannot mark picked_up without delivery_man_id
        $noDm = $statusService->change($order, ['order_status' => 'picked_up']);
        $this->assertFalse($noDm['ok']);
        $this->assertSame(422, $noDm['status']);

        // 2. Cannot mark delivered without transaction_reference on digital_payment
        $noRef = $statusService->change($order, ['order_status' => 'delivered']);
        $this->assertFalse($noRef['ok']);
        $this->assertSame(422, $noRef['status']);

        // 3. Cancel restores stock (+2 => 12) and refunds paid digital order to customer wallet
        $cancelRes = $statusService->change($order, ['order_status' => 'canceled', 'reason' => 'Customer requested']);
        $this->assertTrue($cancelRes['ok']);
        $this->assertEquals(12, $item->fresh()->stock);
        $this->assertEquals(130.00, $this->customer->fresh()->wallet_balance);

        // 4. Terminal lock on refunded order
        $refundedOrder = Order::query()->create([
            'user_id' => $this->customer->id,
            'store_id' => $this->store->id,
            'zone_id' => $this->zone->id,
            'module_id' => $this->groceryModule->id,
            'order_type' => 'delivery',
            'order_status' => 'refunded',
            'payment_method' => 'digital_payment',
            'payment_status' => 'paid',
            'order_amount' => 10.00,
            'schedule_at' => now(),
        ]);
        $terminal = $statusService->change($refundedOrder, ['order_status' => 'pending']);
        $this->assertFalse($terminal['ok']);
        $this->assertSame(422, $terminal['status']);
    }

    public function test_order_edit_service_validates_rx_and_stock_and_writes_edit_log(): void
    {
        $pharmacyStore = Store::query()->create([
            'name' => 'Dawood Pharmacy',
            'phone' => '+6562800088',
            'email' => 'rx@dawoodprovision.com',
            'vendor_id' => $this->vendor->id,
            'zone_id' => $this->zone->id,
            'module_id' => $this->pharmacyModule->id,
            'status' => true,
            'active' => true,
            'approval_status' => 'approved',
            'prescription_order' => true,
        ]);

        $normalMed = Item::query()->create([
            'name' => 'Vitamin C',
            'price' => 10.00,
            'tax' => 9.0,
            'stock' => 20,
            'store_id' => $pharmacyStore->id,
            'module_id' => $this->pharmacyModule->id,
            'zone_id' => $this->zone->id,
            'status' => true,
            'is_approved' => true,
        ]);

        $rxMed = Item::query()->create([
            'name' => 'Amoxicillin 500mg',
            'price' => 25.00,
            'stock' => 15,
            'store_id' => $pharmacyStore->id,
            'module_id' => $this->pharmacyModule->id,
            'zone_id' => $this->zone->id,
            'status' => true,
            'is_approved' => true,
        ]);

        PharmacyItemDetails::query()->create([
            'item_id' => $rxMed->id,
            'is_prescription_required' => true,
        ]);

        $order = Order::query()->create([
            'user_id' => $this->customer->id,
            'store_id' => $pharmacyStore->id,
            'zone_id' => $this->zone->id,
            'module_id' => $this->pharmacyModule->id,
            'order_type' => 'delivery',
            'order_status' => 'confirmed',
            'payment_method' => 'cash_on_delivery',
            'payment_status' => 'unpaid',
            'order_amount' => 10.90,
            'total_tax_amount' => 0.90,
            'schedule_at' => now(),
        ]);

        OrderDetail::query()->create([
            'order_id' => $order->id,
            'item_id' => $normalMed->id,
            'price' => 10.00,
            'quantity' => 1,
        ]);

        $editService = app(OrderEditService::class);

        // Rx medicine without attachment is blocked
        $rxBlocked = $editService->editOrder($order, [
            ['item_id' => $rxMed->id, 'quantity' => 1],
        ], 'admin');
        $this->assertFalse($rxBlocked['ok']);
        $this->assertSame(422, $rxBlocked['status']);

        // Updating Vitamin C from qty 1 -> 3 deducts 2 from stock (20 -> 18) and logs OrderEditLog
        $okEdit = $editService->editOrder($order, [
            ['item_id' => $normalMed->id, 'quantity' => 3],
        ], 'admin', ['note' => 'Customer added 2 more']);
        $this->assertTrue($okEdit['ok']);
        $this->assertEquals(18, $normalMed->fresh()->stock);
        $this->assertEquals(32.70, $order->fresh()->order_amount); // 30.00 + 9% tax (2.70)
        $this->assertTrue((bool) $order->fresh()->edited);
        $this->assertSame(1, OrderEditLog::query()->where('order_id', $order->id)->count());
    }

    public function test_repeat_order_lock_and_reschedule_window(): void
    {
        $parent = Order::query()->create([
            'user_id' => $this->customer->id,
            'store_id' => $this->store->id,
            'zone_id' => $this->zone->id,
            'module_id' => $this->pharmacyModule->id,
            'order_type' => 'delivery',
            'order_status' => 'confirmed',
            'payment_method' => 'cash_on_delivery',
            'repeat_type' => 'weekly',
            'schedule_at' => Carbon::now()->addDays(2),
            'order_amount' => 20.00,
        ]);

        $child1 = Order::query()->create([
            'user_id' => $this->customer->id,
            'store_id' => $this->store->id,
            'zone_id' => $this->zone->id,
            'module_id' => $this->pharmacyModule->id,
            'order_type' => 'delivery',
            'order_status' => 'pending',
            'payment_method' => 'cash_on_delivery',
            'repeat_type' => 'weekly',
            'parent_order_id' => $parent->id,
            'schedule_at' => Carbon::now()->addDays(2),
            'order_amount' => 20.00,
        ]);

        $child2 = Order::query()->create([
            'user_id' => $this->customer->id,
            'store_id' => $this->store->id,
            'zone_id' => $this->zone->id,
            'module_id' => $this->pharmacyModule->id,
            'order_type' => 'delivery',
            'order_status' => 'pending',
            'payment_method' => 'cash_on_delivery',
            'repeat_type' => 'weekly',
            'parent_order_id' => $parent->id,
            'schedule_at' => Carbon::now()->addDays(9),
            'order_amount' => 20.00,
        ]);

        // Child 2 is blocked by open Child 1
        $blocked = app(AdminOrderStatusService::class)->change($child2, ['order_status' => 'confirmed']);
        $this->assertFalse($blocked['ok']);
        $this->assertSame(422, $blocked['status']);

        // Reschedule child1 past child2 is rejected
        $badReschedule = app(RepeatOrderService::class)->reschedule($child1, Carbon::now()->addDays(10));
        $this->assertFalse($badReschedule['ok']);

        // Reschedule child1 between now and child2 succeeds
        $goodReschedule = app(RepeatOrderService::class)->reschedule($child1, Carbon::now()->addDays(4));
        $this->assertTrue($goodReschedule['ok']);
    }
}
