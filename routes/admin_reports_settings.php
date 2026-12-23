<?php

use App\Http\Controllers\Admin\BusinessSettingsController;
use App\Http\Controllers\Admin\CmsController;
use App\Http\Controllers\Admin\DatabaseMaintenanceController;
use App\Http\Controllers\Admin\EarningReportController;
use App\Http\Controllers\Admin\Erp\ErpIntegrationController;
use App\Http\Controllers\Admin\FileManagerController;
use App\Http\Controllers\Admin\LanguageController;
use App\Http\Controllers\Admin\OfflinePaymentMethodController;
use App\Http\Controllers\Admin\ReportController;
use App\Http\Controllers\Admin\SocialMediaController;
use App\Http\Controllers\Admin\TaxReportController;
use Illuminate\Support\Facades\Route;

Route::middleware(['admin', 'current-module'])->group(function () {
    // ------------------------------------------------------------------
    // 1. 15 Active Reports + Exports + Day-Wise Statement PDF
    // ------------------------------------------------------------------
    Route::prefix('transactions/report')->name('transactions.report.')->group(function () {
        Route::middleware('module:report')->group(function () {
            Route::get('/day-wise-report', [ReportController::class, 'dayWiseReport'])->name('day-wise');
            Route::get('/day-wise-report/export/{type}', [ReportController::class, 'dayWiseExport'])->name('day-wise.export');
            Route::get('/day-wise-statement-pdf/{id?}', [ReportController::class, 'dayWiseStatementPdf'])->name('day-wise.statement-pdf');

            Route::get('/parcel-transaction-report', [ReportController::class, 'parcelTransactionReport'])->name('parcel-transaction');
            Route::get('/parcel-transaction-report/export/{type}', [ReportController::class, 'parcelTransactionExport'])->name('parcel-transaction.export');

            Route::get('/stock-report', [ReportController::class, 'stockReport'])->name('stock');
            Route::get('/stock-report/export/{type}', [ReportController::class, 'stockExport'])->name('stock.export');

            Route::get('/low-stock-report', [ReportController::class, 'lowStockReport'])->name('low-stock');
            Route::get('/low-stock-report/export/{type}', [ReportController::class, 'lowStockExport'])->name('low-stock.export');
        });

        Route::middleware('module:earning_report')->group(function () {
            Route::get('/admin-earning-report', [EarningReportController::class, 'adminEarningReport'])->name('admin-earning');
            Route::get('/admin-earning-report/export/{type}', [EarningReportController::class, 'adminEarningExport'])->name('admin-earning.export');

            Route::get('/store-earning-report', [EarningReportController::class, 'storeEarningReport'])->name('store-earning');
            Route::get('/store-earning-report/export/{type}', [EarningReportController::class, 'storeEarningExport'])->name('store-earning.export');

            Route::get('/deliveryman-earning-report', [EarningReportController::class, 'deliverymanEarningReport'])->name('deliveryman-earning');
            Route::get('/deliveryman-earning-report/export/{type}', [EarningReportController::class, 'deliverymanEarningExport'])->name('deliveryman-earning.export');
        });

        Route::middleware('module:sales_report')->group(function () {
            Route::get('/order-report', [ReportController::class, 'orderReport'])->name('order');
            Route::get('/order-report/export/{type}', [ReportController::class, 'orderExport'])->name('order.export');

            Route::get('/parcel-report', [ReportController::class, 'parcelReport'])->name('parcel');
            Route::get('/parcel-report/export/{type}', [ReportController::class, 'parcelExport'])->name('parcel.export');
        });

        Route::middleware('module:performance_report')->group(function () {
            Route::get('/store-summary-report', [ReportController::class, 'storeSummaryReport'])->name('store-summary');
            Route::get('/store-summary-report/export/{type}', [ReportController::class, 'storeSummaryExport'])->name('store-summary.export');

            Route::get('/store-wise-report', [ReportController::class, 'storeWiseReport'])->name('store-wise');
            Route::get('/store-wise-report/export/{type}', [ReportController::class, 'storeWiseExport'])->name('store-wise.export');

            Route::get('/item-wise-report', [ReportController::class, 'itemWiseReport'])->name('item-wise');
            Route::get('/item-wise-report/export/{type}', [ReportController::class, 'itemWiseExport'])->name('item-wise.export');
        });

        Route::middleware('module:expense_report')->group(function () {
            Route::get('/expense-report', [ReportController::class, 'expenseReport'])->name('expense');
            Route::get('/expense-report/export/{type}', [ReportController::class, 'expenseExport'])->name('expense.export');
        });

        Route::middleware('module:disbursement_report')->group(function () {
            Route::get('/disbursement-report', [ReportController::class, 'disbursementReport'])->name('disbursement');
            Route::get('/disbursement-report/export/{type}', [ReportController::class, 'disbursementExport'])->name('disbursement.export');
        });

        Route::middleware('module:admin_text_module')->group(function () {
            Route::get('/get-tax-report', [TaxReportController::class, 'adminTaxReport'])->name('admin-tax');
            Route::get('/get-tax-report/export/{type}', [TaxReportController::class, 'adminTaxExport'])->name('admin-tax.export');
        });

        Route::middleware('module:vendor_vat_report')->group(function () {
            Route::get('/vendor-wise-taxes', [TaxReportController::class, 'vendorWiseTaxes'])->name('vendor-tax');
            Route::get('/vendor-wise-taxes/export/{type}', [TaxReportController::class, 'vendorWiseTaxesExport'])->name('vendor-tax.export');
        });
    });

    // ------------------------------------------------------------------
    // 2. CMS, Legal Pages, Landing Pages, SEO & Social Media
    // ------------------------------------------------------------------
    Route::middleware('module:landing_pages')->prefix('landing-page')->name('landing-page.')->group(function () {
        Route::get('/', [CmsController::class, 'landingPage'])->name('index');
        Route::post('/update', [CmsController::class, 'updateLandingPage'])->name('update');
    });

    Route::prefix('business-settings')->name('business-settings.')->group(function () {
        Route::middleware('module:business_pages')->group(function () {
            Route::get('/pages/business-page', [CmsController::class, 'businessPage'])->name('business-page');
            Route::post('/pages/business-page', [CmsController::class, 'updateBusinessPage'])->name('business-page.update');
        });

        Route::middleware('module:seo')->group(function () {
            Route::get('/seo-settings', [CmsController::class, 'seoSettings'])->name('seo-settings');
            Route::post('/seo-settings/update', [CmsController::class, 'updateSeoSettings'])->name('seo-settings.update');
        });

        Route::middleware('module:social_media')->prefix('pages/social-media')->name('social-media.')->group(function () {
            Route::get('/', [SocialMediaController::class, 'index'])->name('index');
            Route::post('/store', [SocialMediaController::class, 'store'])->name('store');
            Route::put('/update/{id}', [SocialMediaController::class, 'update'])->name('update');
            Route::post('/status/{id}', [SocialMediaController::class, 'status'])->name('status');
            Route::delete('/delete/{id}', [SocialMediaController::class, 'destroy'])->name('delete');
        });

        // ------------------------------------------------------------------
        // 3. Business Settings & Offline Payment Methods (module:settings)
        // ------------------------------------------------------------------
        Route::middleware('module:settings')->group(function () {
            Route::get('/business-setup', [BusinessSettingsController::class, 'businessSetup'])->name('business-setup');
            Route::post('/business-setup', [BusinessSettingsController::class, 'updateBusinessSetup'])->name('business-setup.update');
            Route::get('/business-setup/order', [BusinessSettingsController::class, 'orderSetup'])->name('order-setup');
            Route::post('/business-setup/order-update', [BusinessSettingsController::class, 'updateOrderSetup'])->name('order-setup.update');
            Route::get('/business-setup/deliveryman', [BusinessSettingsController::class, 'deliverymanSetup'])->name('dm-setup');
            Route::post('/business-setup/dm-update', [BusinessSettingsController::class, 'updateDeliverymanSetup'])->name('dm-setup.update');

            Route::post('/business-setup/payment-update', [BusinessSettingsController::class, 'updatePaymentSetup'])->name('payment-setup.update');
            Route::post('/business-setup/vendor-update', [BusinessSettingsController::class, 'updateVendorSetup'])->name('vendor-setup.update');
            Route::post('/business-setup/store-update', [BusinessSettingsController::class, 'updateStoreSetup'])->name('store-setup.update');
            Route::post('/business-setup/customer-update', [BusinessSettingsController::class, 'updateCustomerSetup'])->name('customer-setup.update');
            Route::post('/business-setup/priority-update', [BusinessSettingsController::class, 'updatePrioritySetup'])->name('priority-setup.update');
            Route::post('/business-setup/disbursement-update', [BusinessSettingsController::class, 'updateDisbursementSetup'])->name('disbursement-setup.update');

            Route::post('/refund-reason/store', [\App\Http\Controllers\Admin\RefundController::class, 'storeReason'])->name('refund-reason.store');
            Route::match(['put', 'post'], '/refund-reason/update/{id}', [\App\Http\Controllers\Admin\RefundController::class, 'updateReason'])->name('refund-reason.update');
            Route::post('/refund-reason/status/{id}', [\App\Http\Controllers\Admin\RefundController::class, 'statusReason'])->name('refund-reason.status');
            Route::delete('/refund-reason/delete/{id}', [\App\Http\Controllers\Admin\RefundController::class, 'destroyReason'])->name('refund-reason.delete');
            Route::post('/refund-mode', [\App\Http\Controllers\Admin\RefundController::class, 'toggleMode'])->name('refund-mode.toggle');

            Route::get('/business-setup/{tab}', [BusinessSettingsController::class, 'businessTab'])
                ->where('tab', 'payment|vendor|store|refund-settings|customer|priority|disbursement|automated-message')
                ->name('business-setup.tab');

            Route::prefix('offline-payment')->name('offline-payment.')->group(function () {
                Route::get('/', [OfflinePaymentMethodController::class, 'index'])->name('index');
                Route::post('/store', [OfflinePaymentMethodController::class, 'store'])->name('store');
                Route::put('/update/{id}', [OfflinePaymentMethodController::class, 'update'])->name('update');
                Route::post('/status/{id}', [OfflinePaymentMethodController::class, 'status'])->name('status');
                Route::delete('/delete/{id}', [OfflinePaymentMethodController::class, 'destroy'])->name('delete');
            });
        });

        // ------------------------------------------------------------------
        // 4. System Config, Languages, Login URLs, Email, Notification, Third-Party & ERP
        // ------------------------------------------------------------------
        Route::middleware('module:system_config')->group(function () {
            Route::prefix('language')->name('language.')->group(function () {
                Route::get('/', [LanguageController::class, 'index'])->name('index');
                Route::post('/add', [LanguageController::class, 'add'])->name('add');
                Route::post('/status', [LanguageController::class, 'status'])->name('status');
                Route::post('/translate', [LanguageController::class, 'translate'])->name('translate');
            });

            Route::get('/app-settings', [BusinessSettingsController::class, 'appSettings'])->name('app-settings');
            Route::post('/app-settings', [BusinessSettingsController::class, 'updateAppSettings'])->name('app-settings.update');
            Route::get('/websocket', [BusinessSettingsController::class, 'websocket'])->name('websocket');
            Route::post('/websocket', [BusinessSettingsController::class, 'updateWebsocket'])->name('websocket.update');

            Route::post('/database/maintenance-mode', [DatabaseMaintenanceController::class, 'maintenanceMode'])->name('database.maintenance-mode');
            Route::post('/maintenance-mode', [DatabaseMaintenanceController::class, 'maintenanceMode'])->name('maintenance-mode');
        });

        Route::middleware('module:login_setup')->group(function () {
            Route::get('/login-url-setup', [BusinessSettingsController::class, 'loginUrlSetup'])->name('login-url-setup');
            Route::post('/login-url-setup', [BusinessSettingsController::class, 'updateLoginUrlSetup'])->name('login-url-setup.update');
        });

        Route::middleware('module:email_setups')->group(function () {
            Route::get('/email-setup', [BusinessSettingsController::class, 'emailSetup'])->name('email-setup');
            Route::post('/email-setup', [BusinessSettingsController::class, 'updateEmailSetup'])->name('email-setup.update');
            Route::get('/third-party/send-mail', [BusinessSettingsController::class, 'sendTestMail'])->name('third-party.send-mail');
        });

        Route::middleware('module:notification_setup')->prefix('third-party')->name('third-party.')->group(function () {
            Route::get('/notification-setup', [BusinessSettingsController::class, 'notificationSetup'])->name('notification-setup');
            Route::post('/notification-status-change', [BusinessSettingsController::class, 'notificationStatusChange'])->name('notification-status-change');
            Route::post('/fcm-update', [BusinessSettingsController::class, 'fcmUpdate'])->name('fcm-update');
        });

        Route::middleware('module:third_party-ms')->group(function () {
            Route::get('/third-party/payment-method', [BusinessSettingsController::class, 'paymentMethod'])->name('third-party.payment-method');
            Route::post('/third-party/addon-setting/update', [BusinessSettingsController::class, 'addonSettingUpdate'])->name('third-party.addon-setting.update');
            Route::get('/third-party/config-setup', [BusinessSettingsController::class, 'configSetup'])->name('third-party.config-setup');
            Route::post('/third-party/config-update', [BusinessSettingsController::class, 'updateMapConfig'])->name('third-party.config-update');
            Route::post('/third-party/storage-update', [BusinessSettingsController::class, 'updateStorageConfig'])->name('third-party.storage-update');
            Route::post('/third-party/recaptcha-update', [BusinessSettingsController::class, 'updateRecaptchaConfig'])->name('third-party.recaptcha-update');
            Route::get('/open-ai', [BusinessSettingsController::class, 'openAi'])->name('open-ai');
            Route::post('/open-ai', [BusinessSettingsController::class, 'updateOpenAi'])->name('open-ai.update');
            Route::post('/marketing/analytic-store', [BusinessSettingsController::class, 'analyticStore'])->name('marketing.analytic-store');

            // 9 Rate-Limited Diagnostic Test Runners
            Route::prefix('third-party')->name('third-party.diagnostics.')->group(function () {
                Route::post('/analytic-test-run', [BusinessSettingsController::class, 'analyticTestRun'])->middleware('throttle:5,1,diag_analytic')->name('analytic');
                Route::post('/open-ai-test-run', [BusinessSettingsController::class, 'openAiTestRun'])->middleware('throttle:5,1,diag_openai')->name('open-ai');
                Route::post('/sms-test-send', [BusinessSettingsController::class, 'smsTestSend'])->middleware('throttle:5,1,diag_sms')->name('sms');
                Route::post('/payment-method-test-run', [BusinessSettingsController::class, 'paymentMethodTestRun'])->middleware('throttle:5,1,diag_payment')->name('payment-method');
                Route::post('/config-test-run', [BusinessSettingsController::class, 'configTestRun'])->middleware('throttle:5,1,diag_config')->name('config');
                Route::post('/social-login-test-run', [BusinessSettingsController::class, 'socialLoginTestRun'])->middleware('throttle:5,1,diag_social')->name('social-login');
                Route::post('/recaptcha-test-run', [BusinessSettingsController::class, 'recaptchaTestRun'])->middleware('throttle:5,1,diag_recaptcha')->name('recaptcha');
                Route::post('/firebase-otp-test-run', [BusinessSettingsController::class, 'firebaseOtpTestRun'])->middleware('throttle:5,1,diag_firebase')->name('firebase-otp');
                Route::post('/storage-connection-test-run', [BusinessSettingsController::class, 'storageConnectionTestRun'])->middleware('throttle:5,1,diag_storage')->name('storage');
            });

            // ERP Integration & Tokens
            Route::prefix('third-party/integration')->name('third-party.integration.')->group(function () {
                Route::get('/', [ErpIntegrationController::class, 'index'])->name('index');
                Route::post('/token', [ErpIntegrationController::class, 'store'])->name('token');
                Route::post('/webhook/{id}', [ErpIntegrationController::class, 'updateWebhook'])->name('webhook');
                Route::post('/revoke/{id}', [ErpIntegrationController::class, 'revoke'])->name('revoke');
                Route::delete('/delete/{id}', [ErpIntegrationController::class, 'destroy'])->name('delete');
            });
        });

        // File Manager (module:gallery)
        Route::middleware('module:gallery')->prefix('file-manager')->name('file-manager.')->group(function () {
            Route::get('/', [FileManagerController::class, 'index'])->name('index');
            Route::post('/upload', [FileManagerController::class, 'upload'])->name('upload');
            Route::delete('/delete', [FileManagerController::class, 'destroy'])->name('delete');
        });

        // Database Backup (module:database_backup) & Clean DB (module:clean_database)
        Route::middleware('module:database_backup')->prefix('database')->name('database.')->group(function () {
            Route::get('/backup', [DatabaseMaintenanceController::class, 'index'])->name('backup');
            Route::post('/backup/create', [DatabaseMaintenanceController::class, 'createBackup'])->name('backup.create');
        });

        Route::post('/db-clean', [DatabaseMaintenanceController::class, 'cleanDb'])->middleware('module:clean_database')->name('db-clean');
    });
});
