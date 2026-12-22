<?php

namespace Tests\Feature\Admin;

use App\Models\AccountTransaction;
use App\Models\Admin;
use App\Models\AdminWallet;
use App\Models\BusinessSetting;
use App\Models\DeliveryMan;
use App\Models\DeliveryManWallet;
use App\Models\Disbursement;
use App\Models\DisbursementWithdrawalMethod;
use App\Models\Module;
use App\Models\ProvideDMEarning;
use App\Models\Store;
use App\Models\StoreWallet;
use App\Models\Vendor;
use App\Models\WithdrawalMethod;
use App\Models\WithdrawRequest;
use App\Models\Zone;
use Database\Seeders\AdminRoleSeeder;
use Database\Seeders\BusinessSettingSeeder;
use Database\Seeders\ModuleSeeder;
use Database\Seeders\SingaporeZone2Seeder;
use Database\Seeders\SuperAdminSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Str;
use Modules\TaxModule\Models\SystemTaxSetup;
use Modules\TaxModule\Models\Tax;
use Tests\TestCase;

class FinanceAndTaxTest extends TestCase
{
    use RefreshDatabase;

    private Admin $superAdmin;

    private array $adminSession;

    private Module $groceryModule;

    protected function setUp(): void
    {
        parent::setUp();

        if (! Route::has('admin.transactions.store.withdraw_list.index')) {
            Route::prefix('admin')
                ->name('admin.')
                ->middleware(['web', 'admin', 'current-module'])
                ->group(base_path('routes/admin_finance.php'));
        }

        if (! Route::has('taxvat.index')) {
            require base_path('routes/taxvat.php');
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

        $this->groceryModule = Module::query()->where('module_type', 'grocery')->firstOrFail();
    }

    public function test_store_and_dm_withdraw_requests_approve_deny_and_export(): void
    {
        $method = WithdrawalMethod::query()->create([
            'method_name' => 'DBS FAST',
            'method_fields' => json_encode([]),
            'is_default' => 1,
            'is_active' => 1,
        ]);

        $vendor = Vendor::query()->create([
            'f_name' => 'Karthik',
            'l_name' => 'Rajan',
            'phone' => '+6591001001',
            'email' => 'karthik@dawoodprovision.com',
            'password' => Hash::make('StrongPass@123'),
            'status' => true,
            'approval_status' => Vendor::APPROVAL_APPROVED,
            'zone_id' => 2,
        ]);

        Store::query()->create([
            'name' => 'Karthik Grocers',
            'phone' => '+6561001001',
            'vendor_id' => $vendor->id,
            'zone_id' => 2,
            'module_id' => $this->groceryModule->id,
            'status' => true,
            'active' => true,
            'approval_status' => 'approved',
        ]);

        $storeWallet = StoreWallet::query()->create([
            'vendor_id' => $vendor->id,
            'total_earning' => 500.00,
            'total_withdrawn' => 0.00,
            'pending_withdraw' => 150.00,
            'collected_cash' => 0.00,
        ]);

        $storeWrApprove = WithdrawRequest::query()->create([
            'vendor_id' => $vendor->id,
            'amount' => 100.00,
            'approved' => 0,
            'withdrawal_method_id' => $method->id,
            'type' => 'manual',
        ]);

        $storeWrDeny = WithdrawRequest::query()->create([
            'vendor_id' => $vendor->id,
            'amount' => 50.00,
            'approved' => 0,
            'withdrawal_method_id' => $method->id,
            'type' => 'manual',
        ]);

        // List + Details
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->get('/admin/transactions/store/withdraw_list')
            ->assertStatus(200)
            ->assertSee('Finance\/StoreWithdraws');

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->getJson("/admin/transactions/store/withdraw_list/details/{$storeWrApprove->id}")
            ->assertStatus(200)
            ->assertJsonPath('withdraw_request.approved_status', 0);

        // Approve store request
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson("/admin/transactions/store/withdraw_list/status/{$storeWrApprove->id}", [
                'approved' => 1,
                'note' => 'Paid via FAST',
            ])
            ->assertStatus(200)
            ->assertJson(['ok' => true]);

        $storeWallet->refresh();
        $this->assertEquals(100.00, $storeWallet->total_withdrawn);
        $this->assertEquals(50.00, $storeWallet->pending_withdraw);

        // Re-processing an approved request is rejected (422)
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson("/admin/transactions/store/withdraw_list/status/{$storeWrApprove->id}", [
                'approved' => 2,
            ])
            ->assertStatus(422);

        // Deny second store request -> pending_withdraw returns to 0
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson("/admin/transactions/store/withdraw_list/status/{$storeWrDeny->id}", [
                'approved' => 2,
                'note' => 'Invalid bank details',
            ])
            ->assertStatus(200);

        $this->assertEquals(0.00, $storeWallet->fresh()->pending_withdraw);
        $this->assertDatabaseHas('withdraw_requests', ['id' => $storeWrDeny->id, 'approved' => 2]);

        // Export CSV
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->get('/admin/transactions/store/withdraw_list/export/csv')
            ->assertStatus(200);

        // Deliveryman withdraw request
        $dm = DeliveryMan::query()->create([
            'f_name' => 'Bala',
            'l_name' => 'Rider',
            'phone' => '+6591001002',
            'email' => 'bala@dawoodprovision.com',
            'password' => Hash::make('StrongPass@123'),
            'zone_id' => 2,
            'status' => true,
            'active' => true,
            'earning' => true,
            'type' => 'zone_wise',
            'application_status' => 'approved',
            'identity_image' => '[]',
        ]);

        $dmWallet = DeliveryManWallet::query()->create([
            'delivery_man_id' => $dm->id,
            'total_earning' => 200.00,
            'total_withdrawn' => 0.00,
            'pending_withdraw' => 80.00,
            'collected_cash' => 0.00,
        ]);

        $dmWr = WithdrawRequest::query()->create([
            'delivery_man_id' => $dm->id,
            'amount' => 80.00,
            'approved' => 0,
            'withdrawal_method_id' => $method->id,
            'type' => 'manual',
        ]);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->get('/admin/transactions/delivery-man/withdraw_list')
            ->assertStatus(200)
            ->assertSee('Finance\/DmWithdraws');

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson("/admin/transactions/delivery-man/withdraw_list/status/{$dmWr->id}", [
                'approved' => 1,
                'note' => 'DM paid',
            ])
            ->assertStatus(200);

        $dmWallet->refresh();
        $this->assertEquals(80.00, $dmWallet->total_withdrawn);
        $this->assertEquals(0.00, $dmWallet->pending_withdraw);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->get('/admin/transactions/delivery-man/withdraw_list/export/csv')
            ->assertStatus(200);
    }

    public function test_disbursement_batch_endpoints_for_store_and_dm(): void
    {
        $method = WithdrawalMethod::query()->create([
            'method_name' => 'OCBC GIRO',
            'method_fields' => json_encode([]),
            'is_default' => 1,
            'is_active' => 1,
        ]);

        $vendor = Vendor::query()->create([
            'f_name' => 'Meena',
            'l_name' => 'StoreOwner',
            'phone' => '+6591002001',
            'email' => 'meena@dawoodprovision.com',
            'password' => Hash::make('StrongPass@123'),
            'status' => true,
            'approval_status' => Vendor::APPROVAL_APPROVED,
            'zone_id' => 2,
        ]);

        $store = Store::query()->create([
            'name' => 'Meena Spices',
            'phone' => '+6561002001',
            'vendor_id' => $vendor->id,
            'zone_id' => 2,
            'module_id' => $this->groceryModule->id,
            'status' => true,
            'active' => true,
            'approval_status' => 'approved',
        ]);

        DisbursementWithdrawalMethod::query()->create([
            'vendor_id' => $vendor->id,
            'store_id' => $store->id,
            'withdrawal_method_id' => $method->id,
            'method_name' => $method->method_name,
            'method_fields' => json_encode(['acct' => '888']),
            'is_default' => 1,
        ]);

        StoreWallet::query()->create([
            'vendor_id' => $vendor->id,
            'total_earning' => 400.00,
            'total_withdrawn' => 0.00,
            'pending_withdraw' => 0.00,
            'collected_cash' => 100.00,
        ]);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->get('/admin/transactions/store-disbursement/list')
            ->assertStatus(200)
            ->assertSee('Finance\/StoreDisbursements');

        $genRes = $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/transactions/store-disbursement/generate', [
                'minimum_amount' => 50,
            ]);
        $genRes->assertStatus(201);
        $batchId = (int) $genRes->json('disbursement.id');
        $detailId = (int) $genRes->json('disbursement.details.0.id');

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->get("/admin/transactions/store-disbursement/view/{$batchId}")
            ->assertStatus(200);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson("/admin/transactions/store-disbursement/status/{$detailId}", [
                'status' => 'completed',
            ])
            ->assertStatus(200)
            ->assertJsonPath('batch.status', 'completed');

        // Export PDF & CSV
        $pdfRes = $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->get("/admin/transactions/store-disbursement/export/{$batchId}/pdf");
        $pdfRes->assertStatus(200);
        $this->assertStringContainsString('application/pdf', (string) $pdfRes->headers->get('Content-Type'));

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->get("/admin/transactions/store-disbursement/export/{$batchId}/csv")
            ->assertStatus(200);

        // DM disbursement
        $dm = DeliveryMan::query()->create([
            'f_name' => 'Sam',
            'l_name' => 'Courier',
            'phone' => '+6591002002',
            'email' => 'sam@dawoodprovision.com',
            'password' => Hash::make('StrongPass@123'),
            'zone_id' => 2,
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
            'method_fields' => json_encode(['acct' => '999']),
            'is_default' => 1,
        ]);

        DeliveryManWallet::query()->create([
            'delivery_man_id' => $dm->id,
            'total_earning' => 180.00,
        ]);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->get('/admin/transactions/dm-disbursement/list')
            ->assertStatus(200)
            ->assertSee('Finance\/DmDisbursements');

        $dmGen = $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/transactions/dm-disbursement/generate', ['minimum_amount' => 10]);
        $dmGen->assertStatus(201);
        $dmBatchId = (int) $dmGen->json('disbursement.id');
        $dmDetailId = (int) $dmGen->json('disbursement.details.0.id');

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson("/admin/transactions/dm-disbursement/status/{$dmDetailId}", ['status' => 'completed'])
            ->assertStatus(200)
            ->assertJsonPath('batch.status', 'completed');

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->get("/admin/transactions/dm-disbursement/export/{$dmBatchId}/csv")
            ->assertStatus(200);
    }

    public function test_collect_cash_restores_cash_suspended_store_and_pay_dm_earnings_and_methods(): void
    {
        // Cash limit is 1000 in BusinessSettingSeeder
        $vendor = Vendor::query()->create([
            'f_name' => 'Cash',
            'l_name' => 'Vendor',
            'phone' => '+6591003001',
            'email' => 'cashv@dawoodprovision.com',
            'password' => Hash::make('StrongPass@123'),
            'status' => true,
            'approval_status' => Vendor::APPROVAL_APPROVED,
            'zone_id' => 2,
        ]);

        $store = Store::query()->create([
            'name' => 'Cash Suspended Store',
            'phone' => '+6561003001',
            'vendor_id' => $vendor->id,
            'zone_id' => 2,
            'module_id' => $this->groceryModule->id,
            'status' => false,
            'active' => true,
            'approval_status' => 'approved',
            'suspended_for_cash' => true,
        ]);

        $storeWallet = StoreWallet::query()->create([
            'vendor_id' => $vendor->id,
            'total_earning' => 2000.00,
            'collected_cash' => 1200.00,
        ]);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->get('/admin/transactions/account-transaction')
            ->assertStatus(200)
            ->assertSee('Finance\/CollectCash');

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->getJson("/admin/transactions/account-transaction/account-data/vendor/{$vendor->id}")
            ->assertStatus(200)
            ->assertJson(['cash_in_hand' => 1200.00]);

        // Over-balance rejected
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/transactions/account-transaction/store', [
                'type' => 'store',
                'vendor_id' => $vendor->id,
                'amount' => 1500.00,
                'method' => 'cash',
            ])
            ->assertStatus(422);

        // Collect 500 -> remaining 700 (< 1000 limit) -> store restored!
        $txRes = $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/transactions/account-transaction/store', [
                'type' => 'store',
                'vendor_id' => $vendor->id,
                'amount' => 500.00,
                'method' => 'cash',
                'ref' => 'CASH-SG-01',
            ]);
        $txRes->assertStatus(201);
        $txId = (int) $txRes->json('transaction.id');

        $this->assertEquals(700.00, $storeWallet->fresh()->collected_cash);
        $this->assertDatabaseHas('stores', ['id' => $store->id, 'status' => 1, 'suspended_for_cash' => 0]);
        $this->assertEquals(500.00, AdminWallet::query()->firstOrFail()->manual_received);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->getJson("/admin/transactions/account-transaction/show/{$txId}")
            ->assertStatus(200);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->deleteJson("/admin/transactions/account-transaction/delete/{$txId}")
            ->assertStatus(200);

        // Pay DM Earnings
        $dm = DeliveryMan::query()->create([
            'f_name' => 'Dev',
            'l_name' => 'Rider',
            'phone' => '+6591003002',
            'email' => 'devrider@dawoodprovision.com',
            'password' => Hash::make('StrongPass@123'),
            'zone_id' => 2,
            'status' => true,
            'active' => true,
            'earning' => true,
            'type' => 'zone_wise',
            'application_status' => 'approved',
            'identity_image' => '[]',
        ]);

        $dmWallet = DeliveryManWallet::query()->create([
            'delivery_man_id' => $dm->id,
            'total_earning' => 300.00,
            'total_withdrawn' => 50.00,
            'pending_withdraw' => 50.00, // 200 available
        ]);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->get('/admin/transactions/provide-deliveryman-earnings')
            ->assertStatus(200)
            ->assertSee('Finance\/PayDmEarnings');

        // Over available (250 > 200) rejected
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/transactions/provide-deliveryman-earnings/store', [
                'deliveryman_id' => $dm->id,
                'amount' => 250.00,
                'method' => 'PayNow',
            ])
            ->assertStatus(422);

        $payRes = $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/transactions/provide-deliveryman-earnings/store', [
                'deliveryman_id' => $dm->id,
                'amount' => 150.00,
                'method' => 'PayNow',
                'ref' => 'DM-PAY-01',
            ]);
        $payRes->assertStatus(201);
        $earningId = (int) $payRes->json('earning.id');

        $this->assertEquals(200.00, $dmWallet->fresh()->total_withdrawn);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->getJson("/admin/transactions/provide-deliveryman-earnings/show/{$earningId}")
            ->assertStatus(200);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->get('/admin/transactions/provide-deliveryman-earnings/export/csv')
            ->assertStatus(200);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->deleteJson("/admin/transactions/provide-deliveryman-earnings/delete/{$earningId}")
            ->assertStatus(200);

        // Withdrawal Methods CRUD + Default Exclusivity
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->get('/admin/transactions/withdraw-method/list')
            ->assertStatus(200)
            ->assertSee('Finance\/WithdrawalMethods');

        $wm1 = $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/transactions/withdraw-method/store', [
                'method_name' => 'PayNow',
                'fields' => [
                    ['input_type' => 'string', 'input_name' => 'Phone or UEN', 'placeholder' => '+659...', 'is_required' => true],
                ],
            ]);
        $wm1->assertStatus(201);
        $wm1Id = (int) $wm1->json('withdrawal_method.id');
        $this->assertEquals(1, (int) $wm1->json('withdrawal_method.is_default'));

        $wm2 = $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/transactions/withdraw-method/store', [
                'method_name' => 'Bank GIRO',
                'fields' => [
                    ['input_type' => 'string', 'input_name' => 'Account Number', 'placeholder' => '123456', 'is_required' => true],
                ],
            ]);
        $wm2->assertStatus(201);
        $wm2Id = (int) $wm2->json('withdrawal_method.id');

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->putJson("/admin/transactions/withdraw-method/update/{$wm2Id}", [
                'method_name' => 'Bank GIRO Updated',
                'fields' => [
                    ['input_type' => 'string', 'input_name' => 'Bank Account', 'placeholder' => '123456', 'is_required' => true],
                ],
            ])
            ->assertStatus(200);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson("/admin/transactions/withdraw-method/default/{$wm2Id}")
            ->assertStatus(200)
            ->assertJson(['is_default' => 1]);

        $this->assertEquals(0, (int) WithdrawalMethod::query()->findOrFail($wm1Id)->is_default);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson("/admin/transactions/withdraw-method/status/{$wm1Id}")
            ->assertStatus(200)
            ->assertJson(['is_active' => 0]);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->deleteJson("/admin/transactions/withdraw-method/delete/{$wm1Id}")
            ->assertStatus(200);
    }

    public function test_tax_module_crud_system_setup_and_rbac(): void
    {
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->get('/taxvat/get-taxvat-data')
            ->assertStatus(200)
            ->assertSee('Tax\/Rates');

        $taxRes = $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/taxvat/add-taxvat-data', [
                'name' => 'SG GST 9%',
                'tax_rate' => 9.0,
                'is_active' => true,
            ]);
        $taxRes->assertStatus(201);
        $taxId = (int) $taxRes->json('tax.id');

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->putJson("/taxvat/update-taxvat-data/{$taxId}", [
                'name' => 'Singapore GST 9%',
                'tax_rate' => 9.0,
            ])
            ->assertStatus(200);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson("/taxvat/update-taxvat-status/{$taxId}")
            ->assertStatus(200)
            ->assertJson(['is_active' => false]);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson("/taxvat/update-taxvat-status/{$taxId}")
            ->assertStatus(200)
            ->assertJson(['is_active' => true]);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->get('/taxvat/export-taxvat/csv')
            ->assertStatus(200);

        // System Tax Setup
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->get('/taxvat/system-taxvat')
            ->assertStatus(200)
            ->assertSee('Tax\/SystemSetup');

        // Order-wise without tax_ids when excluded fails 422
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->putJson('/taxvat/system-taxvat', [
                'tax_payer' => 'vendor',
                'tax_type' => 'order_wise',
                'is_included' => false,
                'tax_ids' => [],
            ])
            ->assertStatus(422);

        // Save order-wise with GST + additional charge setup
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->putJson('/taxvat/system-taxvat', [
                'tax_payer' => 'vendor',
                'tax_type' => 'order_wise',
                'is_included' => false,
                'tax_ids' => [$taxId],
                'additional' => [
                    'additional_charge' => ['is_active' => true, 'tax_ids' => [$taxId]],
                ],
            ])
            ->assertStatus(200);

        $setup = SystemTaxSetup::query()->where('tax_payer', 'vendor')->firstOrFail();
        $this->assertSame('order_wise', $setup->tax_type);
        $this->assertDatabaseHas('tax_additional_setups', [
            'system_tax_setup_id' => $setup->id,
            'name' => 'additional_charge',
            'is_active' => 1,
        ]);

        // Toggle vendor tax status
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/taxvat/system-taxvat-vendor-status', [
                'type' => 'vendor',
            ])
            ->assertStatus(200)
            ->assertJson(['is_active' => false]);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->deleteJson("/taxvat/delete-taxvat-data/{$taxId}")
            ->assertStatus(200);

        // RBAC checks: Operations Manager (role_id = 2) has NO finance/tax permissions -> 403
        $opsToken = Str::random(60);
        $opsAdmin = Admin::query()->create([
            'f_name' => 'Ops',
            'l_name' => 'Manager',
            'phone' => '+6598880002',
            'email' => 'ops@dawoodprovision.com',
            'password' => Hash::make('StrongPass@123'),
            'role_id' => 2,
            'is_logged_in' => 1,
            'login_remember_token' => $opsToken,
        ]);

        $this->actingAs($opsAdmin, 'admin')
            ->withSession(['login_remember_token' => $opsToken])
            ->getJson('/admin/transactions/store/withdraw_list')
            ->assertStatus(403);

        $this->actingAs($opsAdmin, 'admin')
            ->withSession(['login_remember_token' => $opsToken])
            ->getJson('/taxvat/get-taxvat-data')
            ->assertStatus(403);

        // Finance Officer (role_id = 3) has withdraw_list, disbursement, collect_cash, provide_dm_earning, withdraw_method (NOT system_tax)
        $finToken = Str::random(60);
        $finAdmin = Admin::query()->create([
            'f_name' => 'Fin',
            'l_name' => 'Officer',
            'phone' => '+6598880003',
            'email' => 'finance@dawoodprovision.com',
            'password' => Hash::make('StrongPass@123'),
            'role_id' => 3,
            'is_logged_in' => 1,
            'login_remember_token' => $finToken,
        ]);

        $this->actingAs($finAdmin, 'admin')
            ->withSession(['login_remember_token' => $finToken])
            ->get('/admin/transactions/store/withdraw_list')
            ->assertStatus(200);

        $this->actingAs($finAdmin, 'admin')
            ->withSession(['login_remember_token' => $finToken])
            ->getJson('/taxvat/get-taxvat-data')
            ->assertStatus(403);
    }
}
