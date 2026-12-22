<?php

namespace Tests\Unit\Services;

use App\Models\AddOn;
use App\Models\AddonCategory;
use App\Models\BusinessSetting;
use App\Models\Category;
use App\Models\DeliveryMan;
use App\Models\DeliveryManWallet;
use App\Models\Disbursement;
use App\Models\DisbursementDetails;
use App\Models\DisbursementWithdrawalMethod;
use App\Models\Item;
use App\Models\Module;
use App\Models\Order;
use App\Models\ProvideDMEarning;
use App\Models\Store;
use App\Models\StoreWallet;
use App\Models\User;
use App\Models\Vendor;
use App\Models\WithdrawalMethod;
use App\Models\WithdrawRequest;
use App\Models\Zone;
use App\Services\DeliveryMan\ProvideDMEarningService;
use App\Services\Payment\DisbursementBatchService;
use App\Services\System\AccountTransactionService;
use App\Services\Vendor\VendorCashLimitService;
use Database\Seeders\AdminRoleSeeder;
use Database\Seeders\BusinessSettingSeeder;
use Database\Seeders\ModuleSeeder;
use Database\Seeders\SuperAdminSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\ValidationException;
use Modules\TaxModule\Models\OrderTax;
use Modules\TaxModule\Models\SystemTaxSetup;
use Modules\TaxModule\Models\Tax;
use Modules\TaxModule\Models\Taxable;
use Modules\TaxModule\Models\TaxAdditionalSetup;
use Modules\TaxModule\Services\CalculateTaxService;
use Tests\TestCase;

class DisbursementAndTaxTest extends TestCase
{
    use RefreshDatabase;

    private Zone $zone;

    private Module $groceryModule;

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
    }

    public function test_store_disbursement_generation_state_machine_and_balance_invariant(): void
    {
        $method = WithdrawalMethod::query()->create([
            'method_name' => 'PayNow SG',
            'method_fields' => json_encode([['input_type' => 'string', 'input_name' => 'uen', 'placeholder' => 'UEN', 'is_required' => 1]]),
            'is_default' => 1,
            'is_active' => 1,
        ]);

        $vendor1 = Vendor::query()->create([
            'f_name' => 'Vendor',
            'l_name' => 'One',
            'phone' => '+6591110001',
            'email' => 'v1@dawoodprovision.com',
            'password' => Hash::make('StrongPass@123'),
            'status' => true,
            'approval_status' => Vendor::APPROVAL_APPROVED,
            'zone_id' => $this->zone->id,
        ]);

        $store1 = Store::query()->create([
            'name' => 'Store One',
            'phone' => '+6561110001',
            'vendor_id' => $vendor1->id,
            'zone_id' => $this->zone->id,
            'module_id' => $this->groceryModule->id,
            'status' => true,
            'active' => true,
            'approval_status' => 'approved',
        ]);

        $dmMethod1 = DisbursementWithdrawalMethod::query()->create([
            'vendor_id' => $vendor1->id,
            'store_id' => $store1->id,
            'withdrawal_method_id' => $method->id,
            'method_name' => $method->method_name,
            'method_fields' => json_encode(['uen' => '202400001A']),
            'is_default' => 1,
        ]);

        $wallet1 = StoreWallet::query()->create([
            'vendor_id' => $vendor1->id,
            'total_earning' => 500.00,
            'total_withdrawn' => 100.00,
            'pending_withdraw' => 0.00,
            'collected_cash' => 50.00, // available = 350.00
        ]);

        $vendor2 = Vendor::query()->create([
            'f_name' => 'Vendor',
            'l_name' => 'Two',
            'phone' => '+6591110002',
            'email' => 'v2@dawoodprovision.com',
            'password' => Hash::make('StrongPass@123'),
            'status' => true,
            'approval_status' => Vendor::APPROVAL_APPROVED,
            'zone_id' => $this->zone->id,
        ]);

        $store2 = Store::query()->create([
            'name' => 'Store Two',
            'phone' => '+6561110002',
            'vendor_id' => $vendor2->id,
            'zone_id' => $this->zone->id,
            'module_id' => $this->groceryModule->id,
            'status' => true,
            'active' => true,
            'approval_status' => 'approved',
        ]);

        DisbursementWithdrawalMethod::query()->create([
            'vendor_id' => $vendor2->id,
            'store_id' => $store2->id,
            'withdrawal_method_id' => $method->id,
            'method_name' => $method->method_name,
            'method_fields' => json_encode(['uen' => '202400002B']),
            'is_default' => 1,
        ]);

        $wallet2 = StoreWallet::query()->create([
            'vendor_id' => $vendor2->id,
            'total_earning' => 200.00,
            'total_withdrawn' => 0.00,
            'pending_withdraw' => 0.00,
            'collected_cash' => 0.00, // available = 200.00
        ]);

        /** @var DisbursementBatchService $service */
        $service = app(DisbursementBatchService::class);
        $batch = $service->generateStoreBatch(100.0);

        $this->assertInstanceOf(Disbursement::class, $batch);
        $this->assertSame('pending', $batch->status);
        $this->assertEquals(550.00, $batch->total_amount);
        $this->assertCount(2, $batch->details);

        $wallet1->refresh();
        $wallet2->refresh();
        $this->assertEquals(350.00, $wallet1->pending_withdraw);
        $this->assertEquals(200.00, $wallet2->pending_withdraw);

        $detail1 = $batch->details->firstWhere('vendor_id', $vendor1->id);
        $detail2 = $batch->details->firstWhere('vendor_id', $vendor2->id);

        // Complete detail 1 -> batch becomes partially_completed & WithdrawRequest created
        $service->updateStoreStatus($detail1->id, 'completed');
        $wallet1->refresh();
        $this->assertEquals(0.00, $wallet1->pending_withdraw);
        $this->assertEquals(450.00, $wallet1->total_withdrawn);
        $this->assertSame('partially_completed', $batch->fresh()->status);

        $wr = WithdrawRequest::query()->where('transaction_note', (string) $detail1->id)->where('vendor_id', $vendor1->id)->first();
        $this->assertNotNull($wr);
        $this->assertSame('disbursement', $wr->type);
        $this->assertEquals(1, (int) ($wr->getAttributes()['approved'] ?? 0));

        // Direct completed -> canceled is refused (422 ValidationException)
        $this->expectException(ValidationException::class);
        try {
            $service->updateStoreStatus($detail1->id, 'canceled');
        } finally {
            // Revert detail 1 to pending -> deletes WithdrawRequest & restores pending_withdraw
            $service->updateStoreStatus($detail1->id, 'pending');
            $wallet1->refresh();
            $this->assertEquals(350.00, $wallet1->pending_withdraw);
            $this->assertEquals(100.00, $wallet1->total_withdrawn);
            $this->assertDatabaseMissing('withdraw_requests', ['transaction_note' => (string) $detail1->id]);

            // Cancel detail 1 & detail 2 -> batch becomes canceled
            $service->updateStoreStatus($detail1->id, 'canceled');
            $service->updateStoreStatus($detail2->id, 'canceled');
            $this->assertSame('canceled', $batch->fresh()->status);
            $this->assertEquals(0.00, $wallet1->fresh()->pending_withdraw);
            $this->assertEquals(0.00, $wallet2->fresh()->pending_withdraw);

            // Reopen detail 1 and complete both -> batch becomes completed
            $service->updateStoreStatus($detail1->id, 'pending');
            $service->updateStoreStatus($detail1->id, 'completed');
            $service->updateStoreStatus($detail2->id, 'completed');
            $this->assertSame('completed', $batch->fresh()->status);
        }
    }

    public function test_disbursement_balance_invariant_rejects_negative_available_balance(): void
    {
        $vendor = Vendor::query()->create([
            'f_name' => 'Invariant',
            'l_name' => 'Test',
            'phone' => '+6591110099',
            'email' => 'inv@dawoodprovision.com',
            'password' => Hash::make('StrongPass@123'),
            'status' => true,
            'approval_status' => Vendor::APPROVAL_APPROVED,
            'zone_id' => $this->zone->id,
        ]);

        // Create wallet that violates invariant if a canceled payout tries to reopen/complete
        $wallet = StoreWallet::query()->create([
            'vendor_id' => $vendor->id,
            'total_earning' => 100.00,
            'total_withdrawn' => 60.00,
            'pending_withdraw' => 0.00,
            'collected_cash' => 20.00, // only 20 remaining
        ]);

        $batch = Disbursement::query()->create([
            'title' => 'Disbursement # 5000',
            'total_amount' => 50.00,
            'status' => 'canceled',
            'created_for' => 'store',
        ]);

        $detail = DisbursementDetails::query()->create([
            'disbursement_id' => $batch->id,
            'vendor_id' => $vendor->id,
            'disbursement_amount' => 50.00, // exceeding 20 remaining!
            'payment_method' => 1,
            'status' => 'canceled',
        ]);

        $this->expectException(ValidationException::class);
        app(DisbursementBatchService::class)->updateStoreStatus($detail->id, 'completed');
    }

    public function test_deliveryman_disbursement_batch_and_provide_dm_earning(): void
    {
        $method = WithdrawalMethod::query()->create([
            'method_name' => 'Bank Transfer SG',
            'method_fields' => json_encode([]),
            'is_default' => 1,
            'is_active' => 1,
        ]);

        $dm = DeliveryMan::query()->create([
            'f_name' => 'Ali',
            'l_name' => 'Courier',
            'phone' => '+6592220001',
            'email' => 'ali@dawoodprovision.com',
            'password' => Hash::make('StrongPass@123'),
            'zone_id' => $this->zone->id,
            'status' => true,
            'active' => true,
            'earning' => true,
            'type' => 'zone_wise',
            'application_status' => 'approved',
            'identity_image' => '[]',
        ]);

        DisbursementWithdrawalMethod::query()->create([
            'delivery_man_id' => $dm->id,
            'withdrawal_method_id' => $method->id,
            'method_name' => $method->method_name,
            'method_fields' => json_encode(['account' => '123-456-789']),
            'is_default' => 1,
        ]);

        $wallet = DeliveryManWallet::query()->create([
            'delivery_man_id' => $dm->id,
            'total_earning' => 250.00,
            'total_withdrawn' => 0.00,
            'pending_withdraw' => 0.00,
            'collected_cash' => 30.00, // available = 220.00
        ]);

        $batchService = app(DisbursementBatchService::class);
        $batch = $batchService->generateDeliveryManBatch(50.0);
        $this->assertNotNull($batch);
        $this->assertEquals(220.00, $batch->total_amount);

        $detail = $batch->details->first();
        $batchService->updateDeliveryManStatus($detail->id, 'completed');

        $wallet->refresh();
        $this->assertEquals(220.00, $wallet->total_withdrawn);
        $this->assertEquals(0.00, $wallet->pending_withdraw);
        $this->assertDatabaseHas('provide_d_m_earnings', [
            'delivery_man_id' => $dm->id,
            'ref' => (string) $detail->id,
            'amount' => 220.00,
        ]);

        // Revert to pending deletes ProvideDMEarning
        $batchService->updateDeliveryManStatus($detail->id, 'pending');
        $this->assertDatabaseMissing('provide_d_m_earnings', ['ref' => (string) $detail->id]);
    }

    public function test_tax_engine_exclusive_inclusive_order_product_category_and_pro_rata(): void
    {
        // 1. Direct formula checks (SG 9% GST)
        $exclusive = CalculateTaxService::getTaxAmount(100.00, 9.0, false);
        $this->assertEquals(9.00, round($exclusive['taxAmount'], 2));
        $this->assertEquals(109.00, round($exclusive['totalAmount'], 2));

        $inclusive = CalculateTaxService::getTaxAmount(109.00, 9.0, true);
        $this->assertEquals(9.00, round($inclusive['taxAmount'], 2));
        $this->assertEquals(100.00, round($inclusive['totalAmount'], 2));

        // 2. Order-wise + Additional Charge + storeData = true
        $gst = Tax::query()->create(['name' => 'SG GST 9%', 'tax_rate' => 9.0, 'is_default' => true, 'is_active' => true]);
        $serviceTax = Tax::query()->create(['name' => 'Service Levy 2%', 'tax_rate' => 2.0, 'is_default' => true, 'is_active' => true]);

        $setup = SystemTaxSetup::query()->create([
            'tax_type' => 'order_wise',
            'tax_payer' => 'vendor',
            'tax_ids' => json_encode([$gst->id]),
            'is_default' => true,
            'is_active' => true,
            'is_included' => false,
        ]);

        TaxAdditionalSetup::query()->create([
            'name' => 'additional_charge',
            'system_tax_setup_id' => $setup->id,
            'tax_ids' => json_encode([$serviceTax->id]),
            'is_active' => true,
        ]);

        $customer = User::query()->create([
            'f_name' => 'Test',
            'l_name' => 'User',
            'phone' => '+6593330001',
            'email' => 'taxuser@example.com',
            'password' => Hash::make('StrongPass@123'),
            'status' => true,
        ]);

        $order = Order::query()->create([
            'user_id' => $customer->id,
            'zone_id' => $this->zone->id,
            'module_id' => $this->groceryModule->id,
            'order_type' => 'delivery',
            'order_status' => 'pending',
            'order_amount' => 100.00,
            'schedule_at' => now(),
        ]);

        $orderWiseResult = CalculateTaxService::getCalculatedTax(
            amount: 200.00,
            productIds: [['id' => 1, 'after_discount_final_price' => 200.00, 'quantity' => 1]],
            taxPayer: 'vendor',
            storeData: true,
            additionalCharges: ['additional_charge' => 10.00],
            orderId: $order->id,
        );

        // 9% of 200 = 18.00 + 2% of 10 = 0.20 => 18.20
        $this->assertEquals(0, $orderWiseResult['include']);
        $this->assertEquals(18.20, round($orderWiseResult['totalTaxamount'], 2));
        $this->assertCount(2, $orderWiseResult['orderTaxIds']);
        $this->assertSame(2, OrderTax::query()->where('order_id', $order->id)->count());

        // 3. is_included = true returns include = 1 and totalTaxamount = 0
        $setup->update(['is_included' => true]);
        $includedRes = CalculateTaxService::getCalculatedTax(109.00, []);
        $this->assertSame(1, $includedRes['include']);
        $this->assertEquals(0.0, $includedRes['totalTaxamount']);

        // 4. Product-wise with Pro-Rata Discount Distribution
        $setup->update(['is_included' => false, 'tax_type' => 'product_wise']);

        $category = Category::query()->create([
            'name' => 'Grains',
            'parent_id' => 0,
            'position' => 0,
            'module_id' => $this->groceryModule->id,
            'status' => true,
        ]);
        $item1 = Item::query()->create([
            'name' => 'Rice',
            'price' => 100.00,
            'category_id' => $category->id,
            'module_id' => $this->groceryModule->id,
            'status' => true,
        ]);
        $item2 = Item::query()->create([
            'name' => 'Oil',
            'price' => 50.00,
            'category_id' => $category->id,
            'module_id' => $this->groceryModule->id,
            'status' => true,
        ]);

        Taxable::query()->create([
            'taxable_type' => Item::class,
            'taxable_id' => $item1->id,
            'tax_id' => $gst->id, // 9%
            'system_tax_setup_id' => $setup->id,
        ]);
        Taxable::query()->create([
            'taxable_type' => Item::class,
            'taxable_id' => $item2->id,
            'tax_id' => $serviceTax->id, // 2%
            'system_tax_setup_id' => $setup->id,
        ]);

        // Line1 = 100, Line2 = 50, orderLevelDiscount = 30 -> Line1 becomes 80 (9% = 7.20), Line2 becomes 40 (2% = 0.80) => total 8.00
        $proRataRes = CalculateTaxService::calculateWithProRataDiscounts(
            lines: [
                ['type' => 'product', 'id' => $item1->id, 'category_id' => $category->id, 'price' => 100.00, 'quantity' => 1, 'discount_on_item' => 0],
                ['type' => 'product', 'id' => $item2->id, 'category_id' => $category->id, 'price' => 50.00, 'quantity' => 1, 'discount_on_item' => 0],
            ],
            orderLevelDiscount: 30.00,
        );
        $this->assertEquals(8.00, round($proRataRes['totalTaxamount'], 2));

        // 5. Category-wise (with AddOn category)
        $setup->update(['tax_type' => 'category_wise']);
        Taxable::query()->create([
            'taxable_type' => Category::class,
            'taxable_id' => $category->id,
            'tax_id' => $gst->id, // 9%
            'system_tax_setup_id' => $setup->id,
        ]);

        $addonCat = AddonCategory::query()->create(['name' => 'Packaging', 'module_id' => $this->groceryModule->id, 'status' => true]);
        Taxable::query()->create([
            'taxable_type' => AddonCategory::class,
            'taxable_id' => $addonCat->id,
            'tax_id' => $serviceTax->id, // 2%
            'system_tax_setup_id' => $setup->id,
        ]);

        $catRes = CalculateTaxService::getCalculatedTax(
            amount: 150.00,
            productIds: [
                ['id' => $item1->id, 'category_id' => $category->id, 'quantity' => 1, 'after_discount_final_price' => 100.00],
            ],
            addonIds: [
                ['addon_id' => 1, 'category_id' => $addonCat->id, 'quantity' => 1, 'after_discount_final_price' => 50.00],
            ],
        );
        // 9% of 100 (9.00) + 2% of 50 (1.00) = 10.00
        $this->assertEquals(10.00, round($catRes['totalTaxamount'], 2));
    }
}
