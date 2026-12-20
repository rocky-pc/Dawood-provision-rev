<?php

namespace Tests\Feature\Admin;

use App\Models\Admin;
use App\Models\AdminRole;
use App\Models\BusinessSetting;
use App\Models\Contact;
use App\Models\Conversation;
use App\Models\LoyaltyPointTransaction;
use App\Models\Message;
use App\Models\Module;
use App\Models\ProCustomerSubscriptionPlan;
use App\Models\Store;
use App\Models\StoreSubscription;
use App\Models\StoreWallet;
use App\Models\SubscriptionBillingAndRefundHistory;
use App\Models\SubscriptionPackage;
use App\Models\SubscriptionTransaction;
use App\Models\User;
use App\Models\UserInfo;
use App\Models\Vendor;
use App\Models\VendorEmployee;
use App\Services\Payment\CustomerWalletService;
use App\Services\Store\StoreApprovalService;
use App\Services\Vendor\VendorApprovalService;
use App\Services\Vendor\VendorCashLimitService;
use Database\Seeders\AdminRoleSeeder;
use Database\Seeders\BusinessSettingSeeder;
use Database\Seeders\ModuleSeeder;
use Database\Seeders\SingaporeZone2Seeder;
use Database\Seeders\SuperAdminSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Str;
use Tests\TestCase;

class VendorsAndCustomersTest extends TestCase
{
    use RefreshDatabase;

    private Admin $superAdmin;

    private array $adminSession;

    protected function setUp(): void
    {
        parent::setUp();

        if (! Route::has('admin.users.vendor.list')) {
            Route::prefix('admin')
                ->name('admin.')
                ->middleware(['web', 'admin', 'current-module'])
                ->group(base_path('routes/admin_vendors_customers.php'));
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
    }

    public function test_vendor_approval_suspend_latch_and_cash_limit_services(): void
    {
        $moduleId = (int) Module::query()->where('module_type', 'grocery')->value('id');

        $pendingVendor = Vendor::query()->create([
            'f_name' => 'Suresh',
            'l_name' => 'Kumar',
            'phone' => '+6591000001',
            'email' => 'suresh.vendor@dawoodprovision.com',
            'password' => Hash::make('StrongPass@123'),
            'status' => false,
            'approval_status' => Vendor::APPROVAL_PENDING,
            'zone_id' => 2,
            'auth_token' => 'vendor-secret-token',
        ]);

        $employee = VendorEmployee::query()->create([
            'f_name' => 'Emp',
            'l_name' => 'One',
            'phone' => '+6591000002',
            'email' => 'emp1@dawoodprovision.com',
            'employee_role_id' => 1,
            'vendor_id' => $pendingVendor->id,
            'password' => Hash::make('StrongPass@123'),
            'status' => true,
            'auth_token' => 'employee-secret-token',
        ]);

        // Approve vendor via endpoint
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson("/admin/users/vendor/approve/{$pendingVendor->id}")
            ->assertStatus(200)
            ->assertJson(['ok' => true]);

        $pendingVendor->refresh();
        $this->assertEquals(Vendor::APPROVAL_APPROVED, $pendingVendor->approval_status);
        $this->assertTrue($pendingVendor->status);

        // Cannot deny an approved vendor
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson("/admin/users/vendor/deny/{$pendingVendor->id}", [
                'rejection_note' => 'Should not deny',
            ])
            ->assertStatus(422);

        // Create two approved stores and one pending store under vendor
        $storeActive = Store::query()->create([
            'name' => 'Active Mart',
            'phone' => '+6561000001',
            'email' => 'active@mart.sg',
            'vendor_id' => $pendingVendor->id,
            'zone_id' => 2,
            'module_id' => $moduleId,
            'status' => true,
            'active' => true,
            'approval_status' => 'approved',
        ]);

        $storeCashSuspended = Store::query()->create([
            'name' => 'Cash Held Mart',
            'phone' => '+6561000002',
            'email' => 'cash@mart.sg',
            'vendor_id' => $pendingVendor->id,
            'zone_id' => 2,
            'module_id' => $moduleId,
            'status' => true,
            'active' => true,
            'approval_status' => 'approved',
        ]);

        $storePending = Store::query()->create([
            'name' => 'Pending Mart',
            'phone' => '+6561000003',
            'email' => 'pending@mart.sg',
            'vendor_id' => $pendingVendor->id,
            'zone_id' => 2,
            'module_id' => $moduleId,
            'status' => false,
            'active' => true,
            'approval_status' => 'pending',
        ]);

        // Over cash limit suspends active stores
        $wallet = StoreWallet::query()->create([
            'vendor_id' => $pendingVendor->id,
            'collected_cash' => 1200.00,
        ]);

        $cashLimitService = app(VendorCashLimitService::class);
        $this->assertTrue($cashLimitService->isOverLimit($pendingVendor));
        $cashLimitService->enforce($pendingVendor);

        $this->assertDatabaseHas('stores', ['id' => $storeActive->id, 'status' => 0, 'suspended_for_cash' => 1]);
        $this->assertDatabaseHas('stores', ['id' => $storeCashSuspended->id, 'status' => 0, 'suspended_for_cash' => 1]);

        // Pay down cash below threshold -> restores both approved stores
        $wallet->update(['collected_cash' => 100.00]);
        $cashLimitService->enforce($pendingVendor);

        $this->assertDatabaseHas('stores', ['id' => $storeActive->id, 'status' => 1, 'suspended_for_cash' => 0]);
        $this->assertDatabaseHas('stores', ['id' => $storeCashSuspended->id, 'status' => 1, 'suspended_for_cash' => 0]);
        $this->assertDatabaseHas('stores', ['id' => $storePending->id, 'status' => 0]);

        // Mark second store as suspended_for_cash manually to test VendorApprovalService::setActive latch exclusion
        $storeCashSuspended->update(['status' => 0, 'suspended_for_cash' => true]);

        // Suspend vendor -> clears auth tokens & latches paused_by_vendor on active store
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson("/admin/users/vendor/status/{$pendingVendor->id}", ['status' => 0])
            ->assertStatus(200)
            ->assertJson(['ok' => true, 'status' => false]);

        $pendingVendor->refresh();
        $employee->refresh();
        $this->assertNull($pendingVendor->auth_token);
        $this->assertNull($employee->auth_token);
        $this->assertDatabaseHas('stores', ['id' => $storeActive->id, 'status' => 0, 'paused_by_vendor' => 1]);

        // Reactivate vendor -> restores storeActive ONLY (not cash-suspended or pending)
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson("/admin/users/vendor/status/{$pendingVendor->id}", ['status' => 1])
            ->assertStatus(200)
            ->assertJson(['ok' => true, 'status' => true]);

        $this->assertDatabaseHas('stores', ['id' => $storeActive->id, 'status' => 1, 'paused_by_vendor' => 0]);
        $this->assertDatabaseHas('stores', ['id' => $storeCashSuspended->id, 'status' => 0, 'suspended_for_cash' => 1]);
        $this->assertDatabaseHas('stores', ['id' => $storePending->id, 'status' => 0]);
    }

    public function test_store_approval_held_subscription_and_denial_refund(): void
    {
        $moduleId = (int) Module::query()->where('module_type', 'grocery')->value('id');
        $vendor = Vendor::query()->create([
            'f_name' => 'Raja',
            'l_name' => 'Mani',
            'phone' => '+6591000010',
            'email' => 'raja@dawoodprovision.com',
            'password' => Hash::make('StrongPass@123'),
            'status' => true,
            'approval_status' => Vendor::APPROVAL_APPROVED,
            'zone_id' => 2,
        ]);

        $package = SubscriptionPackage::query()->create([
            'package_name' => 'Pro Store 30D',
            'price' => 99.00,
            'validity' => 30,
            'max_order' => 'unlimited',
            'max_product' => '500',
            'status' => true,
        ]);

        // Store 1: approve starts held subscription
        $store1 = Store::query()->create([
            'name' => 'Held Plan Store',
            'phone' => '+6561000011',
            'vendor_id' => $vendor->id,
            'zone_id' => 2,
            'module_id' => $moduleId,
            'store_business_model' => 'subscription',
            'package_id' => $package->id,
            'status' => false,
            'approval_status' => 'pending',
        ]);

        $heldSub1 = StoreSubscription::query()->create([
            'package_id' => $package->id,
            'store_id' => $store1->id,
            'expiry_date' => null,
            'validity' => 30,
            'max_order' => 'unlimited',
            'max_product' => '500',
            'status' => false,
        ]);

        SubscriptionTransaction::query()->create([
            'package_id' => $package->id,
            'store_id' => $store1->id,
            'store_subscription_id' => $heldSub1->id,
            'price' => 99.00,
            'validity' => 30,
            'payment_method' => 'wallet',
            'payment_status' => 'success',
            'paid_amount' => 99.00,
            'package_details' => '{}',
            'created_by' => 'Store',
        ]);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson("/admin/store/application/{$store1->id}/approved")
            ->assertStatus(200)
            ->assertJson(['ok' => true]);

        $heldSub1->refresh();
        $this->assertTrue($heldSub1->status);
        $this->assertNotNull($heldSub1->expiry_date);
        $this->assertDatabaseHas('stores', ['id' => $store1->id, 'status' => 1, 'approval_status' => 'approved']);

        // Store 2: deny refunds held subscription to StoreWallet
        $store2 = Store::query()->create([
            'name' => 'Denied Plan Store',
            'phone' => '+6561000012',
            'vendor_id' => $vendor->id,
            'zone_id' => 2,
            'module_id' => $moduleId,
            'store_business_model' => 'subscription',
            'package_id' => $package->id,
            'status' => false,
            'approval_status' => 'pending',
        ]);

        $heldSub2 = StoreSubscription::query()->create([
            'package_id' => $package->id,
            'store_id' => $store2->id,
            'expiry_date' => null,
            'validity' => 30,
            'max_order' => 'unlimited',
            'max_product' => '500',
            'status' => false,
        ]);

        SubscriptionTransaction::query()->create([
            'package_id' => $package->id,
            'store_id' => $store2->id,
            'store_subscription_id' => $heldSub2->id,
            'price' => 99.00,
            'validity' => 30,
            'payment_method' => 'wallet',
            'payment_status' => 'success',
            'paid_amount' => 99.00,
            'package_details' => '{}',
            'created_by' => 'Store',
        ]);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson("/admin/store/application/{$store2->id}/denied", [
                'rejection_note' => 'Missing license',
            ])
            ->assertStatus(200)
            ->assertJson(['ok' => true]);

        $this->assertDatabaseHas('stores', ['id' => $store2->id, 'status' => 0, 'approval_status' => 'denied']);
        $this->assertDatabaseHas('store_wallets', ['vendor_id' => $vendor->id, 'total_earning' => 99.00]);
        $this->assertDatabaseHas('subscription_billing_and_refund_histories', [
            'store_id' => $store2->id,
            'subscription_id' => $heldSub2->id,
            'transaction_type' => 'refund',
            'amount' => 99.00,
        ]);
    }

    public function test_vendor_and_store_crud_toggles_discount_schedule_and_bulk_import_export(): void
    {
        $moduleId = (int) Module::query()->where('module_type', 'grocery')->value('id');

        $vendorRes = $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/users/vendor/store', [
                'f_name' => 'Anand',
                'l_name' => 'Babu',
                'phone' => '+6591000020',
                'email' => 'anand@dawoodprovision.com',
                'password' => 'StrongPass@123',
                'zone_id' => 2,
            ]);
        $vendorRes->assertStatus(201);
        $vendorId = (int) $vendorRes->json('vendor.id');

        $storeRes = $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson("/admin/users/vendor/add-store/{$vendorId}", [
                'name' => 'Anand Mini Mart',
                'phone' => '+6561000021',
                'zone_id' => 2,
                'module_id' => $moduleId,
            ]);
        $storeRes->assertStatus(201);
        $storeId = (int) $storeRes->json('store.id');

        // Toggle featured + verified seller
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson("/admin/store/toggle/{$storeId}/featured", ['value' => true])
            ->assertStatus(200)
            ->assertJson(['ok' => true, 'value' => true]);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson("/admin/store/verified-seller/{$storeId}", ['verified_seller' => true])
            ->assertStatus(200)
            ->assertJson(['ok' => true, 'verified_seller' => true]);

        // Discount setup + delete
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson("/admin/store/discount/{$storeId}", [
                'start_date' => now()->toDateString(),
                'end_date' => now()->addDays(7)->toDateString(),
                'discount' => 15,
                'discount_type' => 'percent',
            ])
            ->assertStatus(201);
        $this->assertDatabaseHas('discounts', ['store_id' => $storeId, 'discount' => 15]);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->deleteJson("/admin/store/discount/{$storeId}")
            ->assertStatus(200);
        $this->assertDatabaseMissing('discounts', ['store_id' => $storeId]);

        // Schedule add + overlap rejected + delete
        $schedRes = $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson("/admin/store/schedule/{$storeId}", [
                'day' => 1,
                'opening_time' => '09:00',
                'closing_time' => '18:00',
            ]);
        $schedRes->assertStatus(201);
        $scheduleId = (int) $schedRes->json('schedule.id');

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson("/admin/store/schedule/{$storeId}", [
                'day' => 1,
                'opening_time' => '12:00',
                'closing_time' => '20:00',
            ])
            ->assertStatus(422);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->deleteJson("/admin/store/schedule/{$scheduleId}")
            ->assertStatus(200);

        // Bulk import CSV + exports
        $csv = "name,phone,email,zone_id,module_id\nCSV Imported Store,+6561000099,csvstore@dawoodprovision.com,2,{$moduleId}\n";
        $file = UploadedFile::fake()->createWithContent('stores.csv', $csv);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/store/bulk-import', ['file' => $file])
            ->assertStatus(200)
            ->assertJson(['imported' => 1]);

        $this->assertDatabaseHas('stores', ['name' => 'CSV Imported Store']);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->get('/admin/store/export/csv')
            ->assertStatus(200);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->get('/admin/store/bulk-export/csv')
            ->assertStatus(200);
    }

    public function test_subscription_packages_invoice_pdf_and_settings(): void
    {
        $pkgRes = $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/business-settings/subscription/package/store', [
                'package_name' => 'Enterprise 90D',
                'price' => 199.00,
                'validity' => 90,
                'max_order' => 'unlimited',
                'max_product' => 'unlimited',
                'pos' => true,
                'self_delivery' => true,
                'module_type' => 'all',
            ]);
        $pkgRes->assertStatus(201);
        $pkgId = (int) $pkgRes->json('package.id');

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->putJson("/admin/business-settings/subscription/package/update/{$pkgId}", [
                'package_name' => 'Enterprise 90D Updated',
                'price' => 249.00,
                'validity' => 90,
                'max_order' => 'unlimited',
                'max_product' => 'unlimited',
            ])
            ->assertStatus(200);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson("/admin/business-settings/subscription/package/status/{$pkgId}", ['status' => false])
            ->assertStatus(200)
            ->assertJson(['ok' => true, 'status' => false]);

        $txn = SubscriptionTransaction::query()->create([
            'package_id' => $pkgId,
            'store_id' => 1,
            'price' => 249.00,
            'validity' => 90,
            'payment_method' => 'wallet',
            'payment_status' => 'success',
            'paid_amount' => 249.00,
            'package_details' => '{}',
            'created_by' => 'Admin',
        ]);

        $invoiceRes = $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->get("/admin/business-settings/subscription/invoice/{$txn->id}");
        $invoiceRes->assertStatus(200);
        $this->assertStringContainsString('application/pdf', (string) $invoiceRes->headers->get('Content-Type'));

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/business-settings/subscription/settings', [
                'subscription_deadline_warning_days' => 5,
                'subscription_free_trial_days' => 14,
                'subscription_free_trial_type' => 'day',
                'subscription_free_trial_status' => true,
            ])
            ->assertStatus(200);
        $this->assertEquals('5', BusinessSetting::getValue('subscription_deadline_warning_days'));

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->deleteJson("/admin/business-settings/subscription/package/delete/{$pkgId}")
            ->assertStatus(200);
    }

    public function test_customers_wallet_bonuses_and_loyalty_reports(): void
    {
        $customer = User::query()->create([
            'f_name' => 'Priya',
            'l_name' => 'Nair',
            'phone' => '+6592220001',
            'email' => 'priya@dawoodprovision.com',
            'password' => Hash::make('StrongPass@123'),
            'zone_id' => 2,
            'status' => true,
            'wallet_balance' => 10.00,
            'loyalty_point' => 200,
        ]);

        // Create two bonuses: 20% capped at 15 vs flat 12 -> for 100 topup, 20% capped=15 wins over 12
        $bonusPct = $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/users/customer/wallet/bonus/store', [
                'title' => '20% Cap 15',
                'bonus_type' => 'percentage',
                'bonus_amount' => 20,
                'minimum_add_amount' => 50,
                'maximum_bonus_amount' => 15,
                'start_date' => now()->subDay()->toDateString(),
                'end_date' => now()->addDays(10)->toDateString(),
            ]);
        $bonusPct->assertStatus(201);

        $bonusFlat = $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/users/customer/wallet/bonus/store', [
                'title' => 'Flat 12',
                'bonus_type' => 'amount',
                'bonus_amount' => 12,
                'minimum_add_amount' => 50,
                'maximum_bonus_amount' => 0,
                'start_date' => now()->subDay()->toDateString(),
                'end_date' => now()->addDays(10)->toDateString(),
            ]);
        $bonusFlat->assertStatus(201);

        $this->assertEquals(15.0, app(CustomerWalletService::class)->findWalletBonus(100.0));

        // Add fund via endpoint -> credits 100 + 15 bonus = 125 total balance, writes Expense
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/users/customer/wallet/add-fund', [
                'customer_id' => $customer->id,
                'amount' => 100,
                'reference' => 'TOPUP-100',
            ])
            ->assertStatus(200)
            ->assertJson(['wallet_balance' => 125.0]);

        $this->assertDatabaseHas('wallet_transactions', [
            'user_id' => $customer->id,
            'transaction_type' => 'add_fund_by_admin',
            'credit' => 100.0,
        ]);
        $this->assertDatabaseHas('wallet_transactions', [
            'user_id' => $customer->id,
            'transaction_type' => 'add_fund',
            'admin_bonus' => 15.0,
        ]);
        $this->assertDatabaseHas('expenses', [
            'user_id' => $customer->id,
            'type' => 'add_fund_bonus',
            'amount' => 15.0,
        ]);

        // Loyalty transaction + report/export
        LoyaltyPointTransaction::query()->create([
            'user_id' => $customer->id,
            'transaction_id' => (string) Str::uuid(),
            'credit' => 50,
            'debit' => 0,
            'balance' => 250,
            'transaction_type' => 'order_place',
            'reference' => 'ORD-1',
        ]);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->get('/admin/users/customer/wallet/report')
            ->assertStatus(200)
            ->assertSee('Customers\/WalletReport');

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->get('/admin/users/customer/wallet/export/csv')
            ->assertStatus(200);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->get('/admin/users/customer/loyalty-point/report')
            ->assertStatus(200)
            ->assertSee('Customers\/LoyaltyReport');

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->get('/admin/users/customer/loyalty-point/export/csv')
            ->assertStatus(200);

        // Customer status toggle & settings
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson("/admin/users/customer/status/{$customer->id}", ['status' => false])
            ->assertStatus(200)
            ->assertJson(['ok' => true, 'status' => false]);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/users/customer/settings', ['wallet_status' => false])
            ->assertStatus(200);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/users/customer/wallet/add-fund', [
                'customer_id' => $customer->id,
                'amount' => 50,
            ])
            ->assertStatus(422);
    }

    public function test_pro_customer_lifecycle_benefits_faqs_and_terms(): void
    {
        $customer = User::query()->create([
            'f_name' => 'Kavitha',
            'l_name' => 'Devi',
            'phone' => '+6593330001',
            'email' => 'kavitha@dawoodprovision.com',
            'password' => Hash::make('StrongPass@123'),
            'zone_id' => 2,
            'status' => true,
            'wallet_balance' => 100.00,
        ]);

        $trialPlan = ProCustomerSubscriptionPlan::query()->create([
            'plan_name' => '7 Day Trial',
            'plan_type' => 'free_trial',
            'price' => 0,
            'duration' => 7,
            'status' => true,
        ]);

        $paidPlanRes = $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/pro-customer/plan/store', [
                'plan_name' => 'Monthly Pro',
                'plan_type' => 'paid',
                'price' => 19.90,
                'duration' => 30,
            ]);
        $paidPlanRes->assertStatus(201);
        $paidPlanId = (int) $paidPlanRes->json('plan.id');

        // Start free trial
        $startRes = $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/pro-customer/subscriber/action', [
                'action' => 'start',
                'user_id' => $customer->id,
                'plan_id' => $trialPlan->id,
            ]);
        $startRes->assertStatus(200);
        $subId = (int) $startRes->json('subscription.id');

        // Cannot start another free trial
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/pro-customer/subscriber/action', [
                'action' => 'start',
                'user_id' => $customer->id,
                'plan_id' => $trialPlan->id,
            ])
            ->assertStatus(422);

        // Shift to paid plan via wallet
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/pro-customer/subscriber/action', [
                'action' => 'shift',
                'subscription_id' => $subId,
                'plan_id' => $paidPlanId,
                'payment_method' => 'wallet',
            ])
            ->assertStatus(200);

        $customer->refresh();
        $this->assertTrue($customer->pro_status);
        $this->assertEquals(80.10, round($customer->wallet_balance, 2));

        // Renew + cancel
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/pro-customer/subscriber/action', [
                'action' => 'renew',
                'subscription_id' => $subId,
                'plan_id' => $paidPlanId,
                'payment_method' => 'manual',
            ])
            ->assertStatus(200);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/pro-customer/subscriber/action', [
                'action' => 'cancel',
                'subscription_id' => $subId,
            ])
            ->assertStatus(200);

        $customer->refresh();
        $this->assertFalse($customer->pro_status);

        // Benefits, FAQ, Terms
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/pro-customer/benefits', [
                'discount_status' => true,
                'discount_setup_mode' => 'central',
                'benefits' => [
                    [
                        'benefit_type' => 'discount',
                        'module_type' => null,
                        'settings' => ['percentage' => 10, 'max_amount' => 15, 'min_order_status' => 1, 'min_order_amount' => 30],
                    ],
                ],
            ])
            ->assertStatus(200);

        $faqRes = $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/pro-customer/faq/store', [
                'question' => 'How does Pro work?',
                'answer' => 'Enjoy discounts and free delivery.',
                'priority' => 1,
            ]);
        $faqRes->assertStatus(201);
        $faqId = (int) $faqRes->json('faq.id');

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/pro-customer/terms', [
                'title' => 'Pro Membership Terms',
                'description' => 'Membership is non-transferable.',
            ])
            ->assertStatus(200);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->deleteJson("/admin/pro-customer/faq/delete/{$faqId}")
            ->assertStatus(200);
    }

    public function test_contacts_live_chat_automated_messages_and_rbac(): void
    {
        // Contacts
        $contact = Contact::query()->create([
            'name' => 'John Tan',
            'email' => 'john@example.com',
            'subject' => 'Delivery inquiry',
            'message' => 'When do you deliver to Tampines?',
            'seen' => 0,
        ]);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson("/admin/users/contact/reply/{$contact->id}", [
                'reply' => 'We deliver daily from 8am to 10pm.',
            ])
            ->assertStatus(200);

        $this->assertDatabaseHas('contacts', [
            'id' => $contact->id,
            'seen' => 1,
            'reply' => 'We deliver daily from 8am to 10pm.',
        ]);

        // Live Chat
        $customerInfo = UserInfo::query()->create([
            'f_name' => 'Mei',
            'l_name' => 'Ling',
            'phone' => '+6594440001',
            'email' => 'mei@example.com',
            'user_id' => 999,
        ]);

        $conversation = Conversation::query()->create([
            'sender_id' => $customerInfo->id,
            'sender_type' => 'customer',
            'receiver_id' => 0,
            'receiver_type' => 'admin',
            'unread_message_count' => 1,
            'last_message_time' => now(),
        ]);

        Message::query()->create([
            'conversation_id' => $conversation->id,
            'sender_id' => $customerInfo->id,
            'message' => 'Hello support!',
            'is_seen' => false,
        ]);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->getJson("/admin/message/view/{$conversation->id}")
            ->assertStatus(200)
            ->assertJsonPath('conversation.unread_message_count', 0);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson("/admin/message/store/{$conversation->id}", [
                'message' => 'Hi Mei, how can we help?',
            ])
            ->assertStatus(201)
            ->assertJsonPath('ok', true);

        // Automated messages
        $autoRes = $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/business-settings/automated-message/store', [
                'question_for' => 'customer',
                'question' => 'Order status?',
                'message' => 'Check your orders tab for live updates.',
            ]);
        $autoRes->assertStatus(201);
        $autoId = (int) $autoRes->json('automatedMessage.id');

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson("/admin/business-settings/automated-message/status/{$autoId}", ['status' => false])
            ->assertStatus(200)
            ->assertJson(['ok' => true, 'status' => false]);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->deleteJson("/admin/business-settings/automated-message/delete/{$autoId}")
            ->assertStatus(200);

        // RBAC check: dashboard-only employee is blocked from Phase 5 modules
        $dashboardOnlyRole = AdminRole::query()->create([
            'name' => 'Dashboard Only',
            'modules' => json_encode(['dashboard']),
            'status' => 1,
        ]);
        $employee = Admin::query()->where('role_id', '>', 1)->firstOrFail();
        $employee->role_id = $dashboardOnlyRole->id;
        $employee->login_remember_token = Str::random(60);
        $employee->save();
        $employee->refresh();

        $empSession = ['login_remember_token' => $employee->login_remember_token];

        // Verify all GET Inertia pages render cleanly for superAdmin
        foreach ([
            '/admin/users/vendor/list',
            '/admin/store/list',
            '/admin/store/add',
            '/admin/store/pending-requests',
            '/admin/store/bulk-import',
            '/admin/business-settings/subscription/subscription-package',
            '/admin/users/customer/list',
            '/admin/users/customer/settings',
            '/admin/users/customer/wallet/add-fund',
            '/admin/users/customer/wallet/bonus',
            '/admin/pro-customer/plan',
            '/admin/pro-customer/list',
            '/admin/pro-customer/benefits',
            '/admin/pro-customer/transactions',
            '/admin/pro-customer/additional-setup',
            '/admin/users/contact/contact-list',
            '/admin/message/list',
            '/admin/business-settings/automated-message',
        ] as $url) {
            $this->actingAs($this->superAdmin, 'admin')
                ->withSession($this->adminSession)
                ->get($url)
                ->assertStatus(200);
        }

        $this->actingAs($employee, 'admin')->withSession($empSession)->getJson('/admin/users/vendor/list')->assertStatus(403);
        $this->actingAs($employee, 'admin')->withSession($empSession)->getJson('/admin/store/bulk-import')->assertStatus(403);
        $this->actingAs($employee, 'admin')->withSession($empSession)->getJson('/admin/business-settings/subscription/subscription-package')->assertStatus(403);
        $this->actingAs($employee, 'admin')->withSession($empSession)->getJson('/admin/users/customer/list')->assertStatus(403);
        $this->actingAs($employee, 'admin')->withSession($empSession)->getJson('/admin/users/customer/wallet/report')->assertStatus(403);
        $this->actingAs($employee, 'admin')->withSession($empSession)->getJson('/admin/users/customer/loyalty-point/report')->assertStatus(403);
        $this->actingAs($employee, 'admin')->withSession($empSession)->getJson('/admin/pro-customer/list')->assertStatus(403);
        $this->actingAs($employee, 'admin')->withSession($empSession)->getJson('/admin/message/list')->assertStatus(403);
    }
}
