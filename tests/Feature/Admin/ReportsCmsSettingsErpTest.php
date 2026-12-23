<?php

namespace Tests\Feature\Admin;

use App\Models\Admin;
use App\Models\BusinessSetting;
use App\Models\DataSetting;
use App\Models\DeliveryMan;
use App\Models\DeliveryManWallet;
use App\Models\Disbursement;
use App\Models\DisbursementDetails;
use App\Models\ErpApiToken;
use App\Models\Expense;
use App\Models\Item;
use App\Models\Module;
use App\Models\NotificationSetting;
use App\Models\Order;
use App\Models\OrderDetail;
use App\Models\OrderTransaction;
use App\Models\ProCustomerTransaction;
use App\Models\Store;
use App\Models\SubscriptionTransaction;
use App\Models\User;
use App\Models\Vendor;
use Database\Seeders\AdminRoleSeeder;
use Database\Seeders\BusinessSettingSeeder;
use Database\Seeders\ModuleSeeder;
use Database\Seeders\SingaporeZone2Seeder;
use Database\Seeders\SuperAdminSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Modules\TaxModule\Models\OrderTax;
use Tests\TestCase;

class ReportsCmsSettingsErpTest extends TestCase
{
    use RefreshDatabase;

    private Admin $superAdmin;

    private array $adminSession;

    private Module $groceryModule;

    private Module $parcelModule;

    protected function setUp(): void
    {
        parent::setUp();

        if (! Route::has('admin.transactions.report.day-wise')) {
            Route::prefix('admin')
                ->name('admin.')
                ->middleware(['web', 'admin', 'current-module'])
                ->group(base_path('routes/admin_reports_settings.php'));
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

        $this->groceryModule = Module::query()->where('module_type', 'grocery')->firstOrFail();
        $this->parcelModule = Module::query()->where('module_type', 'parcel')->firstOrFail();
    }

    public function test_all_15_reports_render_and_stream_exports_and_statement_pdf(): void
    {
        $vendor = Vendor::query()->create([
            'f_name' => 'Ali',
            'l_name' => 'Merchant',
            'phone' => '+6592221001',
            'email' => 'ali@dawoodprovision.com',
            'password' => Hash::make('StrongPass@123'),
            'status' => true,
            'approval_status' => Vendor::APPROVAL_APPROVED,
            'zone_id' => 2,
        ]);

        $store = Store::query()->create([
            'name' => 'Ali Provision SG',
            'phone' => '+6562221001',
            'vendor_id' => $vendor->id,
            'zone_id' => 2,
            'module_id' => $this->groceryModule->id,
            'status' => true,
            'active' => true,
            'approval_status' => 'approved',
        ]);

        $customer = User::query()->create([
            'f_name' => 'Tan',
            'l_name' => 'Wei',
            'phone' => '+6592221002',
            'email' => 'tan@dawoodprovision.com',
            'password' => Hash::make('StrongPass@123'),
            'zone_id' => 2,
            'status' => true,
        ]);

        $dm = DeliveryMan::query()->create([
            'f_name' => 'Ravi',
            'l_name' => 'Courier',
            'phone' => '+6592221003',
            'email' => 'ravi@dawoodprovision.com',
            'password' => Hash::make('StrongPass@123'),
            'zone_id' => 2,
            'status' => true,
            'active' => true,
            'earning' => true,
            'type' => 'zone_wise',
            'application_status' => 'approved',
            'identity_image' => '[]',
        ]);

        DeliveryManWallet::query()->create([
            'delivery_man_id' => $dm->id,
            'total_earning' => 120.00,
            'total_withdrawn' => 20.00,
            'collected_cash' => 45.00,
        ]);

        $item = Item::query()->create([
            'name' => 'Basmati Rice 5kg',
            'price' => 18.50,
            'stock' => 4,
            'store_id' => $store->id,
            'module_id' => $this->groceryModule->id,
            'zone_id' => 2,
            'status' => true,
            'is_approved' => true,
        ]);

        $groceryOrder = Order::query()->create([
            'user_id' => $customer->id,
            'store_id' => $store->id,
            'delivery_man_id' => $dm->id,
            'zone_id' => 2,
            'module_id' => $this->groceryModule->id,
            'order_amount' => 40.00,
            'total_tax_amount' => 3.00,
            'delivery_charge' => 5.00,
            'order_type' => 'delivery',
            'order_status' => 'delivered',
            'payment_status' => 'paid',
            'payment_method' => 'digital_payment',
        ]);

        OrderDetail::query()->create([
            'order_id' => $groceryOrder->id,
            'item_id' => $item->id,
            'price' => 18.50,
            'quantity' => 2,
            'discount_on_item' => 0.00,
            'tax_amount' => 3.00,
        ]);

        $groceryTx = OrderTransaction::query()->create([
            'order_id' => $groceryOrder->id,
            'vendor_id' => $vendor->id,
            'store_id' => $store->id,
            'delivery_man_id' => $dm->id,
            'zone_id' => 2,
            'module_id' => $this->groceryModule->id,
            'order_amount' => 40.00,
            'store_amount' => 30.00,
            'admin_commission' => 5.00,
            'delivery_charge' => 5.00,
            'original_delivery_charge' => 4.25,
            'delivery_fee_comission' => 0.75,
            'tax' => 3.00,
            'received_by' => 'admin',
        ]);

        $parcelOrder = Order::query()->create([
            'user_id' => $customer->id,
            'delivery_man_id' => $dm->id,
            'zone_id' => 2,
            'module_id' => $this->parcelModule->id,
            'parcel_category_id' => 1,
            'order_amount' => 15.00,
            'delivery_charge' => 15.00,
            'total_tax_amount' => 1.00,
            'order_type' => 'parcel',
            'order_status' => 'delivered',
            'payment_status' => 'paid',
            'payment_method' => 'cash_on_delivery',
        ]);

        OrderTransaction::query()->create([
            'order_id' => $parcelOrder->id,
            'delivery_man_id' => $dm->id,
            'zone_id' => 2,
            'module_id' => $this->parcelModule->id,
            'parcel_catgory_id' => 1,
            'order_amount' => 15.00,
            'store_amount' => 0.00,
            'admin_commission' => 3.00,
            'delivery_charge' => 15.00,
            'original_delivery_charge' => 12.00,
            'tax' => 1.00,
            'received_by' => 'deliveryman',
        ]);

        Expense::query()->create([
            'type' => 'coupon_discount',
            'amount' => 4.50,
            'order_id' => $groceryOrder->id,
            'created_by' => 'admin',
            'description' => 'SG Launch Coupon',
        ]);

        $batch = Disbursement::query()->create([
            'title' => 'Weekly SG Payout',
            'total_amount' => 30.00,
            'status' => 'completed',
            'created_for' => 'store',
        ]);

        DisbursementDetails::query()->create([
            'disbursement_id' => $batch->id,
            'store_id' => $store->id,
            'vendor_id' => $vendor->id,
            'disbursement_amount' => 30.00,
            'payment_method' => 1,
            'status' => 'completed',
        ]);

        OrderTax::query()->create([
            'tax_name' => 'SG GST 9%',
            'tax_type' => 'order_wise',
            'tax_on' => 'order',
            'tax_rate' => 9.0,
            'tax_amount' => 3.00,
            'before_tax_amount' => 33.33,
            'after_tax_amount' => 36.33,
            'tax_payer' => 'vendor',
            'order_id' => $groceryOrder->id,
            'store_id' => $store->id,
            'tax_id' => 1,
            'system_tax_setup_id' => 1,
        ]);

        SubscriptionTransaction::query()->create([
            'package_id' => 1,
            'store_id' => $store->id,
            'price' => 49.00,
            'validity' => 30,
            'payment_method' => 'stripe',
            'payment_status' => 'paid',
            'paid_amount' => 49.00,
            'package_details' => json_encode(['package_name' => 'Pro Plan']),
            'created_by' => 'admin',
            'is_trial' => false,
            'transaction_status' => true,
        ]);

        ProCustomerTransaction::query()->create([
            'user_id' => $customer->id,
            'transaction_reference' => 'PRO-TX-1',
            'plan_name' => 'Pro Monthly',
            'plan_type' => 'paid',
            'plan_price' => 9.90,
            'amount' => 9.90,
            'payment_method' => 'stripe',
            'payment_status' => 'success',
        ]);

        $reportPaths = [
            '/admin/transactions/report/day-wise-report',
            '/admin/transactions/report/parcel-transaction-report',
            '/admin/transactions/report/admin-earning-report',
            '/admin/transactions/report/store-earning-report',
            '/admin/transactions/report/deliveryman-earning-report',
            '/admin/transactions/report/order-report',
            '/admin/transactions/report/parcel-report',
            '/admin/transactions/report/store-summary-report',
            '/admin/transactions/report/store-wise-report',
            '/admin/transactions/report/item-wise-report',
            '/admin/transactions/report/stock-report',
            '/admin/transactions/report/low-stock-report',
            '/admin/transactions/report/expense-report',
            '/admin/transactions/report/disbursement-report',
            '/admin/transactions/report/get-tax-report',
            '/admin/transactions/report/vendor-wise-taxes',
        ];

        foreach ($reportPaths as $path) {
            $res = $this->actingAs($this->superAdmin, 'admin')
                ->withSession($this->adminSession)
                ->get($path);

            $res->assertStatus(200)
                ->assertSee('Reports\/ReportViewer');

            $content = $res->getContent();
            if (preg_match('/<script[^>]*data-page="app"[^>]*>(.*?)<\/script>/s', $content, $matches)) {
                $page = json_decode($matches[1], true);
            } else {
                preg_match('/data-page="([^"]+)"/', $content, $matches);
                $page = json_decode(html_entity_decode($matches[1] ?? '', ENT_QUOTES | ENT_HTML5), true);
            }
            $this->assertSame('Reports/ReportViewer', $page['component'] ?? null, "Missing Reports/ReportViewer on {$path}");
            foreach (['reportKey', 'title', 'summary', 'columns', 'rows', 'filters', 'exportBaseUrl'] as $prop) {
                $this->assertArrayHasKey($prop, $page['props'] ?? [], "Missing prop {$prop} on {$path}");
            }

            // Verify CSV export streams 200
            $this->actingAs($this->superAdmin, 'admin')
                ->withSession($this->adminSession)
                ->get("{$path}/export/csv")
                ->assertStatus(200);
        }

        // Verify XLSX & PDF exports + Day-Wise Statement PDF
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->get('/admin/transactions/report/day-wise-report/export/xlsx')
            ->assertStatus(200);

        $pdfExport = $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->get('/admin/transactions/report/order-report/export/pdf');
        $pdfExport->assertStatus(200);
        $this->assertStringContainsString('application/pdf', (string) $pdfExport->headers->get('Content-Type'));

        $statementPdf = $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->get("/admin/transactions/report/day-wise-statement-pdf/{$groceryTx->id}");
        $statementPdf->assertStatus(200);
        $this->assertStringContainsString('application/pdf', (string) $statementPdf->headers->get('Content-Type'));
    }

    public function test_cms_legal_landing_seo_and_social_media_crud(): void
    {
        // Legal Pages
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->get('/admin/business-settings/pages/business-page')
            ->assertStatus(200)
            ->assertSee('CMS\/LegalPages');

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/business-settings/pages/business-page', [
                'page' => 'terms_and_conditions',
                'content' => '<p>Singapore Terms</p>',
            ])
            ->assertStatus(200)
            ->assertJson(['ok' => true]);

        $this->assertDatabaseHas('data_settings', [
            'type' => 'admin_landing_page',
            'key' => 'terms_and_conditions',
            'value' => '<p>Singapore Terms</p>',
        ]);

        // Landing Pages
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->get('/admin/landing-page')
            ->assertStatus(200)
            ->assertSee('CMS\/LandingPages');

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/landing-page/update', [
                'section' => 'feature',
                'action' => 'create',
                'title' => '30-Min Express',
                'sub_title' => 'Islandwide SG',
            ])
            ->assertStatus(200)
            ->assertJson(['ok' => true]);

        $this->assertDatabaseHas('admin_features', ['title' => '30-Min Express']);

        // SEO Settings
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->get('/admin/business-settings/seo-settings')
            ->assertStatus(200)
            ->assertSee('CMS\/SeoAndSocial');

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/business-settings/seo-settings/update', [
                'page_name' => 'home',
                'slug' => 'home',
                'title' => 'Dawood Provision Singapore',
                'description' => 'Fresh groceries & essentials in Singapore',
                'meta_data' => ['keywords' => 'grocery,singapore'],
            ])
            ->assertStatus(200)
            ->assertJson(['ok' => true]);

        $this->assertDatabaseHas('page_seo_data', [
            'page_name' => 'home',
            'title' => 'Dawood Provision Singapore',
        ]);

        // Social Media CRUD
        $smRes = $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/business-settings/pages/social-media/store', [
                'name' => 'instagram',
                'link' => 'https://instagram.com/dawoodprovision',
            ]);
        $smRes->assertStatus(201);
        $smId = (int) $smRes->json('social_media.id');

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->putJson("/admin/business-settings/pages/social-media/update/{$smId}", [
                'name' => 'instagram',
                'link' => 'https://instagram.com/dawoodsg',
            ])
            ->assertStatus(200);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson("/admin/business-settings/pages/social-media/status/{$smId}")
            ->assertStatus(200)
            ->assertJson(['status' => false]);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->deleteJson("/admin/business-settings/pages/social-media/delete/{$smId}")
            ->assertStatus(200);

        $this->assertDatabaseMissing('social_media', ['id' => $smId]);
    }

    public function test_business_settings_dm_app_enforcement_and_offline_payment(): void
    {
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->get('/admin/business-settings/business-setup')
            ->assertStatus(200)
            ->assertSee('Settings\/Business');

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/business-settings/business-setup', [
                'business_name' => 'Dawood Provision SG',
                'admin_commission' => 12,
            ])
            ->assertStatus(200);

        $this->assertSame('Dawood Provision SG', BusinessSetting::getValue('business_name'));

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->get('/admin/business-settings/business-setup/order')
            ->assertStatus(200)
            ->assertSee('Settings\/Business');

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/business-settings/business-setup/order-update', [
                'order_delivery_verification' => '1',
                'dm_tips_status' => '1',
            ])
            ->assertStatus(200);

        // DM update MUST force all 9 DM-app-only settings to '0' even if submitted as '1'!
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->get('/admin/business-settings/business-setup/deliveryman')
            ->assertStatus(200)
            ->assertSee('Settings\/Business');

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/business-settings/business-setup/dm-update', [
                'dm_maximum_orders' => 8,
                'dm_max_cash_in_hand' => 600,
                'show_dm_earning' => '1',
                'dm_picture_upload_status' => '1',
                'dm_loyality_point_status' => '1',
                'dm_loyality_point_per_order' => '10',
                'dm_loyality_point_conversion_rate' => '5',
                'dm_min_loyality_point_to_convert' => '50',
                'dm_referal_status' => '1',
                'dm_referal_amount' => '25',
                'dm_referal_bonus' => '15',
            ])
            ->assertStatus(200);

        $this->assertSame('8', BusinessSetting::getValue('dm_maximum_orders'));
        foreach ([
            'show_dm_earning',
            'dm_picture_upload_status',
            'dm_loyality_point_status',
            'dm_loyality_point_per_order',
            'dm_loyality_point_conversion_rate',
            'dm_min_loyality_point_to_convert',
            'dm_referal_status',
            'dm_referal_amount',
            'dm_referal_bonus',
        ] as $forcedKey) {
            $this->assertSame('0', (string) BusinessSetting::getValue($forcedKey), "Failed enforcing {$forcedKey} === '0'");
        }

        // Offline Payment CRUD
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->get('/admin/business-settings/offline-payment')
            ->assertStatus(200)
            ->assertSee('Settings\/OfflinePayment');

        $opRes = $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/business-settings/offline-payment/store', [
                'method_name' => 'PayNow UEN',
                'method_fields' => [['input_name' => 'UEN', 'input_data' => '202600001A']],
                'method_informations' => [['customer_input' => 'Transaction Ref', 'customer_placeholder' => 'REF123', 'is_required' => true]],
            ]);
        $opRes->assertStatus(201);
        $opId = (int) $opRes->json('method.id');

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->putJson("/admin/business-settings/offline-payment/update/{$opId}", [
                'method_name' => 'PayNow Corporate',
                'method_fields' => [['input_name' => 'UEN', 'input_data' => '202600001A']],
                'method_informations' => [['customer_input' => 'Reference', 'customer_placeholder' => 'REF', 'is_required' => true]],
            ])
            ->assertStatus(200);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson("/admin/business-settings/offline-payment/status/{$opId}")
            ->assertStatus(200)
            ->assertJson(['status' => 0]);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->deleteJson("/admin/business-settings/offline-payment/delete/{$opId}")
            ->assertStatus(200);

        // Logo & Favicon upload + Business Setup reload renders cleanly with FileStorage::url()
        Storage::fake('public');
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->post('/admin/business-settings/business-setup', [
                'business_name' => 'Dawood Provision Pte Ltd',
                'logo' => UploadedFile::fake()->image('logo.png', 300, 100),
                'icon' => UploadedFile::fake()->image('favicon.png', 64, 64),
            ])
            ->assertStatus(302);

        $this->assertNotEmpty(BusinessSetting::getValue('logo'));
        $this->assertNotEmpty(BusinessSetting::getValue('icon'));

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->get('/admin/business-settings/business-setup')
            ->assertStatus(200)
            ->assertSee('Settings\/Business')
            ->assertSee('\/storage\/business\/');
    }

    public function test_system_config_languages_login_email_notifications_third_party_and_9_diagnostics(): void
    {
        // Languages
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->get('/admin/business-settings/language')
            ->assertStatus(200)
            ->assertSee('Settings\/SystemConfig');

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/business-settings/language/add', [
                'code' => 'ms',
                'label' => 'Bahasa Melayu',
                'direction' => 'ltr',
            ])
            ->assertStatus(201);

        // Cannot disable default 'en'
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/business-settings/language/status', ['code' => 'en'])
            ->assertStatus(422);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/business-settings/language/status', ['code' => 'ms'])
            ->assertStatus(200);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/business-settings/language/translate', [
                'lang' => 'ms',
                'key' => 'welcome',
                'value' => 'Selamat Datang',
            ])
            ->assertStatus(200);

        // App & WebSocket & Login URLs
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->get('/admin/business-settings/app-settings')
            ->assertStatus(200);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/business-settings/app-settings', [
                'app_minimum_version_android' => '2.5',
                'app_url_android' => 'https://play.google.com/store/apps/details?id=com.dawood',
            ])
            ->assertStatus(200);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/business-settings/websocket', [
                'websocket_status' => true,
                'websocket_url' => 'wss://ws.dawoodprovision.com',
                'websocket_port' => 6001,
            ])
            ->assertStatus(200);

        // Duplicate login URLs rejected
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/business-settings/login-url-setup', [
                'admin_login_url' => 'portal',
                'admin_employee_login_url' => 'portal',
                'store_login_url' => 'merchant',
                'store_employee_login_url' => 'merchant-staff',
            ])
            ->assertStatus(422);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/business-settings/login-url-setup', [
                'admin_login_url' => 'dp-admin',
                'admin_employee_login_url' => 'dp-staff',
                'store_login_url' => 'dp-vendor',
                'store_employee_login_url' => 'dp-vendor-staff',
            ])
            ->assertStatus(200);

        $this->assertSame('dp-admin', DataSetting::getValue('admin_login_url', 'login_admin'));

        // Email setup & send-mail diagnostic
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/business-settings/email-setup', [
                'status' => true,
                'host' => 'smtp.mailtrap.io',
                'port' => 587,
                'email_id' => 'noreply@dawoodprovision.com',
                'encryption' => 'tls',
            ])
            ->assertStatus(200);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->getJson('/admin/business-settings/third-party/send-mail?email=test@dawoodprovision.com')
            ->assertStatus(200)
            ->assertJsonStructure(['ok', 'service', 'message', 'checked_at'])
            ->assertJsonPath('ok', true);

        // Notification gate toggle & FCM
        $gate = NotificationSetting::query()->create([
            'title' => 'Order Placed',
            'key' => 'order_place',
            'type' => 'customer',
            'mail_status' => 'active',
            'sms_status' => 'inactive',
            'push_notification_status' => 'active',
        ]);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->get('/admin/business-settings/third-party/notification-setup')
            ->assertStatus(200)
            ->assertSee('Settings\/ThirdParty');

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/business-settings/third-party/notification-status-change', [
                'id' => $gate->id,
                'channel' => 'mail',
            ])
            ->assertStatus(200)
            ->assertJsonPath('notification_setting.mail_status', 'inactive');

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/business-settings/third-party/fcm-update', [
                'projectId' => 'dawood-sg-prod',
            ])
            ->assertStatus(200);

        // Third-party addon settings, OpenAI, Analytic
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/business-settings/third-party/addon-setting/update', [
                'key_name' => 'stripe',
                'settings_type' => 'payment_config',
                'mode' => 'test',
                'is_active' => true,
                'test_values' => ['published_key' => 'pk_test_123', 'api_key' => 'sk_test_123'],
            ])
            ->assertStatus(200);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/business-settings/open-ai', [
                'OPENAI_API_KEY' => 'sk-test-fake-key',
                'OPENAI_MODEL' => 'gpt-4o-mini',
                'status' => true,
            ])
            ->assertStatus(200);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/business-settings/marketing/analytic-store', [
                'name' => 'Google Analytics 4',
                'type' => 'google_analytics',
                'script_id' => 'G-SINGAPORE1',
                'is_active' => true,
            ])
            ->assertStatus(200);

        // All 9 diagnostic runners return structured JSON without crashing (even when blank/mocked!)
        $diagnosticEndpoints = [
            '/admin/business-settings/third-party/analytic-test-run',
            '/admin/business-settings/third-party/open-ai-test-run',
            '/admin/business-settings/third-party/sms-test-send',
            '/admin/business-settings/third-party/payment-method-test-run',
            '/admin/business-settings/third-party/config-test-run',
            '/admin/business-settings/third-party/social-login-test-run',
            '/admin/business-settings/third-party/recaptcha-test-run',
            '/admin/business-settings/third-party/firebase-otp-test-run',
            '/admin/business-settings/third-party/storage-connection-test-run',
        ];

        foreach ($diagnosticEndpoints as $endpoint) {
            $this->actingAs($this->superAdmin, 'admin')
                ->withSession($this->adminSession)
                ->postJson($endpoint)
                ->assertStatus(200)
                ->assertJsonStructure(['ok', 'service', 'message', 'checked_at']);
        }

        // Verify throttle:5,1 rate limiting triggers 429 on 6th call
        for ($i = 0; $i < 4; $i++) {
            $this->actingAs($this->superAdmin, 'admin')
                ->withSession($this->adminSession)
                ->postJson('/admin/business-settings/third-party/open-ai-test-run')
                ->assertStatus(200);
        }
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/business-settings/third-party/open-ai-test-run')
            ->assertStatus(429);
    }

    public function test_maps_storage_recaptcha_config_persistence_and_live_maps_diagnostic(): void
    {
        Http::fake([
            'maps.googleapis.com/*' => Http::sequence()
                ->push([
                    'status' => 'OK',
                    'results' => [['formatted_address' => '137 Potong Pasir Ave 3, Singapore 350137']],
                ], 200)
                ->push([
                    'status' => 'REQUEST_DENIED',
                    'error_message' => 'This IP, site or mobile application is not authorized to use this API key.',
                ], 200),
        ]);

        // 1. Save Google Maps client/server keys & map ID
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/business-settings/third-party/config-update', [
                'map_api_key' => 'fake-client-key-abc',
                'map_api_key_server' => 'fake-server-key-xyz',
                'map_id' => 'demo-map-id',
            ])
            ->assertStatus(200)
            ->assertJsonPath('ok', true)
            ->assertJsonPath('mapConfig.map_api_key', 'fake-client-key-abc')
            ->assertJsonPath('mapConfig.map_api_key_server', '********')
            ->assertJsonPath('mapConfig.has_server_key', true)
            ->assertJsonPath('mapConfig.map_id', 'demo-map-id');

        $this->assertSame('fake-client-key-abc', BusinessSetting::getValue('map_api_key'));
        $this->assertSame('fake-server-key-xyz', BusinessSetting::getValue('map_api_key_server'));
        $this->assertSame('demo-map-id', BusinessSetting::getValue('map_id'));

        // Re-saving with masked server key preserves existing server key in DB
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/business-settings/third-party/config-update', [
                'map_api_key' => 'fake-client-key-abc-2',
                'map_api_key_server' => '********',
                'map_id' => 'demo-map-id-2',
            ])
            ->assertStatus(200);

        $this->assertSame('fake-server-key-xyz', BusinessSetting::getValue('map_api_key_server'));

        // 2. Direct config-setup page renders with masked mapConfig props
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->get('/admin/business-settings/third-party/config-setup')
            ->assertStatus(200)
            ->assertSee('Settings\/ThirdParty')
            ->assertSee('fake-client-key-abc-2')
            ->assertDontSee('fake-server-key-xyz');

        // 3. Diagnostic runner succeeds when Geocoding API returns OK, and surfaces Google error on REQUEST_DENIED
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/business-settings/third-party/config-test-run')
            ->assertStatus(200)
            ->assertJsonPath('ok', true)
            ->assertJsonPath('service', 'google_maps')
            ->assertJsonPath('details.status', 'OK');

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/business-settings/third-party/config-test-run')
            ->assertStatus(200)
            ->assertJsonPath('ok', false)
            ->assertJsonPath('service', 'google_maps')
            ->assertJsonPath('details.status', 'REQUEST_DENIED');

        // 4. Storage and reCAPTCHA dedicated updates persist cleanly
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/business-settings/third-party/storage-update', [
                'local_storage' => 1,
                '3rd_party_storage' => 0,
                's3_credential' => ['region' => 'ap-southeast-1', 'bucket' => ''],
            ])
            ->assertStatus(200)
            ->assertJsonPath('ok', true);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/business-settings/third-party/recaptcha-update', [
                'recaptcha' => [
                    'status' => 1,
                    'site_key' => 'fake-site-key',
                    'secret_key' => 'fake-secret-key',
                ],
            ])
            ->assertStatus(200)
            ->assertJsonPath('ok', true)
            ->assertJsonPath('recaptcha.secret_key', '********');
    }

    public function test_erp_integration_file_manager_maintenance_backup_and_db_clean(): void
    {
        Http::fake(['*' => Http::response(['received' => true], 200)]);

        // ERP Token Creation: returns plaintext secret ONCE, stores SHA-256 hash in DB
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->get('/admin/business-settings/third-party/integration')
            ->assertStatus(200)
            ->assertSee('Settings\/ErpIntegration');

        $tokenRes = $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/business-settings/third-party/integration/token', [
                'name' => 'SAP Singapore Sync',
                'webhook_url' => 'https://erp.example.com/webhook',
            ]);
        $tokenRes->assertStatus(201)
            ->assertJsonStructure(['ok', 'credentials' => ['id', 'name', 'api_key', 'api_secret', 'webhook_url']]);

        $tokenId = (int) $tokenRes->json('credentials.id');
        $plainSecret = (string) $tokenRes->json('credentials.api_secret');
        $stored = ErpApiToken::query()->findOrFail($tokenId);

        $this->assertNotSame($plainSecret, $stored->api_secret);
        $this->assertSame(hash('sha256', $plainSecret), $stored->api_secret);

        // Update & test webhook
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson("/admin/business-settings/third-party/integration/webhook/{$tokenId}", [
                'webhook_url' => 'https://erp.example.com/v2/webhook',
                'dispatch_test' => true,
            ])
            ->assertStatus(200)
            ->assertJsonPath('webhook_dispatch.ok', true);

        $this->assertNotNull($stored->fresh()->webhook_last_dispatched_at);

        // Revoke & Delete
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson("/admin/business-settings/third-party/integration/revoke/{$tokenId}")
            ->assertStatus(200);
        $this->assertFalse((bool) $stored->fresh()->is_active);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->deleteJson("/admin/business-settings/third-party/integration/delete/{$tokenId}")
            ->assertStatus(200);
        $this->assertDatabaseMissing('erp_api_tokens', ['id' => $tokenId]);

        // File Manager
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->get('/admin/business-settings/file-manager')
            ->assertStatus(200)
            ->assertSee('Settings\/FileManagerAndDb');

        $uploadRes = $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/business-settings/file-manager/upload', [
                'path' => 'banners',
                'file' => UploadedFile::fake()->image('promo.png', 100, 100),
            ]);
        $uploadRes->assertStatus(201);
        $uploadedPath = (string) $uploadRes->json('uploaded.0');
        Storage::disk('public')->assertExists($uploadedPath);

        // Traversal attempt blocked
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->deleteJson('/admin/business-settings/file-manager/delete', ['path' => '../../.env'])
            ->assertStatus(404);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->deleteJson('/admin/business-settings/file-manager/delete', ['path' => $uploadedPath])
            ->assertStatus(200);
        Storage::disk('public')->assertMissing($uploadedPath);

        // Database Backup + Maintenance Mode + Clean DB
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->get('/admin/business-settings/database/backup')
            ->assertStatus(200);

        $backupRes = $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/business-settings/database/backup/create', ['scope' => 'full', 'note' => 'Test snapshot']);
        $backupRes->assertStatus(201);
        $backupFile = (string) $backupRes->json('backup.file');
        $fullBackupPath = storage_path('app/backups/'.$backupFile);
        $this->assertFileExists($fullBackupPath);
        File::delete($fullBackupPath);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/business-settings/database/maintenance-mode', [
                'enabled' => true,
                'surfaces' => ['vendor_panel', 'react_website'],
                'message' => 'Scheduled SG maintenance',
            ])
            ->assertStatus(200)
            ->assertJsonPath('enabled', true);

        $this->assertSame('1', BusinessSetting::getValue('maintenance_mode'));

        // Protected table refused (422)
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/business-settings/db-clean', ['tables' => ['admins']])
            ->assertStatus(422);

        // Allowed transactional table cleaned
        Expense::query()->create(['type' => 'custom', 'amount' => 10.00, 'created_by' => 'admin']);
        $this->assertDatabaseCount('expenses', 1);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/business-settings/db-clean', ['tables' => ['expenses']])
            ->assertStatus(200);
        $this->assertDatabaseCount('expenses', 0);
    }

    public function test_rbac_permissions_are_strictly_enforced(): void
    {
        $adminRoutes = collect(Route::getRoutes())->filter(
            fn ($route) => str_starts_with($route->uri(), 'admin')
        );
        foreach ($adminRoutes as $route) {
            $middlewares = $route->gatherMiddleware();
            $this->assertContains('admin', $middlewares, "Missing 'admin' middleware on {$route->uri()}");
            $hasModule = collect($middlewares)->contains(fn ($m) => str_starts_with((string) $m, 'module:'));
            $this->assertTrue($hasModule, "Missing 'module:*' middleware on {$route->uri()}");
        }

        $finToken = Str::random(60);
        $finAdmin = Admin::query()->create([
            'f_name' => 'Fin',
            'l_name' => 'Officer',
            'phone' => '+6597770003',
            'email' => 'fin-reports@dawoodprovision.com',
            'password' => Hash::make('StrongPass@123'),
            'role_id' => 3, // Finance Officer: has reports, NOT settings/erp/backup/clean_db
            'is_logged_in' => 1,
            'login_remember_token' => $finToken,
        ]);

        // Permitted financial report
        $this->actingAs($finAdmin, 'admin')
            ->withSession(['login_remember_token' => $finToken])
            ->get('/admin/transactions/report/day-wise-report')
            ->assertStatus(200);

        $this->actingAs($finAdmin, 'admin')
            ->withSession(['login_remember_token' => $finToken])
            ->get('/admin/transactions/report/vendor-wise-taxes')
            ->assertStatus(200);

        // Forbidden settings / ERP / DB clean
        $this->actingAs($finAdmin, 'admin')
            ->withSession(['login_remember_token' => $finToken])
            ->getJson('/admin/business-settings/business-setup')
            ->assertStatus(403);

        $this->actingAs($finAdmin, 'admin')
            ->withSession(['login_remember_token' => $finToken])
            ->getJson('/admin/business-settings/third-party/integration')
            ->assertStatus(403);

        $this->actingAs($finAdmin, 'admin')
            ->withSession(['login_remember_token' => $finToken])
            ->postJson('/admin/business-settings/db-clean', ['tables' => ['expenses']])
            ->assertStatus(403);
    }
}
