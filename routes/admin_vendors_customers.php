<?php

use App\Http\Controllers\Admin\AutomatedMessageController;
use App\Http\Controllers\Admin\ContactController;
use App\Http\Controllers\Admin\ConversationController;
use App\Http\Controllers\Admin\Customer\WalletBonusController;
use App\Http\Controllers\Admin\CustomerController;
use App\Http\Controllers\Admin\CustomerWalletController;
use App\Http\Controllers\Admin\LoyaltyPointController;
use App\Http\Controllers\Admin\ProCustomerController;
use App\Http\Controllers\Admin\Subscription\SubscriptionController;
use App\Http\Controllers\Admin\Vendor\VendorManagementController;
use App\Http\Controllers\Admin\VendorController;
use Illuminate\Support\Facades\Route;

Route::middleware(['admin', 'current-module'])->group(function () {
    // 1. Vendors & Stores (module:store / module:store_bulk)
    Route::prefix('users/vendor')
        ->name('users.vendor.')
        ->middleware('module:store')
        ->group(function () {
            Route::get('/list', [VendorManagementController::class, 'index'])->name('list');
            Route::post('/store', [VendorManagementController::class, 'store'])->name('store');
            Route::match(['put', 'post'], '/update/{id}', [VendorManagementController::class, 'update'])->name('update');
            Route::delete('/delete/{id}', [VendorManagementController::class, 'destroy'])->name('delete');
            Route::post('/status/{id}', [VendorManagementController::class, 'status'])->name('status');
            Route::post('/approve/{id}', [VendorManagementController::class, 'approve'])->name('approve');
            Route::post('/deny/{id}', [VendorManagementController::class, 'deny'])->name('deny');
            Route::post('/add-store/{vendorId}', [VendorManagementController::class, 'addStore'])->name('add-store');
            Route::get('/view/{id}', [VendorManagementController::class, 'show'])->name('view');
        });

    Route::prefix('store')
        ->name('store.')
        ->group(function () {
            Route::middleware('module:store')->group(function () {
                Route::get('/list', [VendorController::class, 'list'])->name('list');
                Route::get('/add', [VendorController::class, 'create'])->name('add');
                Route::post('/store', [VendorController::class, 'store'])->name('store');
                Route::get('/edit/{id}', [VendorController::class, 'edit'])->name('edit');
                Route::match(['post', 'put'], '/update/{id}', [VendorController::class, 'update'])->name('update');
                Route::delete('/delete/{id}', [VendorController::class, 'destroy'])->name('delete');
                Route::get('/pending-requests', [VendorController::class, 'pendingRequests'])->name('pending-requests');
                Route::post('/application/{id}/{status}', [VendorController::class, 'application'])->name('application');
                Route::post('/status/{id}', [VendorController::class, 'status'])->name('status');
                Route::post('/toggle/{id}/{field}', [VendorController::class, 'toggle'])->name('toggle');
                Route::post('/verified-seller/{id}', [VendorController::class, 'verifiedSeller'])->name('verified-seller');
                Route::post('/discount/{id}', [VendorController::class, 'discountStore'])->name('discount.store');
                Route::delete('/discount/{id}', [VendorController::class, 'discountDestroy'])->name('discount.delete');
                Route::post('/schedule/{id}', [VendorController::class, 'scheduleStore'])->name('schedule.store');
                Route::delete('/schedule/{scheduleId}', [VendorController::class, 'scheduleDestroy'])->name('schedule.delete');
                Route::get('/view/{id}', [VendorController::class, 'show'])->name('view');
                Route::get('/export/{type}', [VendorController::class, 'export'])->name('export');
            });

            Route::middleware('module:store_bulk')->group(function () {
                Route::get('/bulk-import', [VendorController::class, 'bulkImportIndex'])->name('bulk-import');
                Route::post('/bulk-import', [VendorController::class, 'bulkImportStore'])->name('bulk-import.store');
                Route::get('/bulk-export/{type}', [VendorController::class, 'bulkExport'])->name('bulk-export');
            });
        });

    // 2. Subscriptions (module:subscription)
    Route::prefix('business-settings/subscription')
        ->name('business-settings.subscription.')
        ->middleware('module:subscription')
        ->group(function () {
            Route::get('/subscription-package', [SubscriptionController::class, 'index'])->name('package.index');
            Route::post('/package/store', [SubscriptionController::class, 'packageStore'])->name('package.store');
            Route::match(['put', 'post'], '/package/update/{id}', [SubscriptionController::class, 'packageUpdate'])->name('package.update');
            Route::post('/package/status/{id}', [SubscriptionController::class, 'packageStatus'])->name('package.status');
            Route::delete('/package/delete/{id}', [SubscriptionController::class, 'packageDestroy'])->name('package.delete');
            Route::get('/package/show/{id}', [SubscriptionController::class, 'packageShow'])->name('package.show');
            Route::get('/invoice/{transactionId}', [SubscriptionController::class, 'invoice'])->name('invoice');
            Route::post('/settings', [SubscriptionController::class, 'settingsUpdate'])->name('settings');
        });

    // 3. Customers, Wallet, Bonuses, Loyalty Points
    Route::prefix('users/customer')
        ->name('users.customer.')
        ->group(function () {
            Route::middleware('module:customer_management')->group(function () {
                Route::get('/list', [CustomerController::class, 'index'])->name('list');
                Route::post('/status/{id}', [CustomerController::class, 'status'])->name('status');
                Route::get('/view/{id}', [CustomerController::class, 'show'])->name('view');
                Route::get('/export/{type}', [CustomerController::class, 'export'])->name('export');
                Route::get('/settings', [CustomerController::class, 'settings'])->name('settings');
                Route::post('/settings', [CustomerController::class, 'updateSettings'])->name('settings.update');
            });

            Route::middleware('module:customer_wallet')->group(function () {
                Route::get('/wallet/add-fund', [CustomerWalletController::class, 'addFundView'])->name('wallet.add-fund');
                Route::post('/wallet/add-fund', [CustomerWalletController::class, 'addFund'])->name('wallet.add-fund.store');
                Route::get('/wallet/report', [CustomerWalletController::class, 'report'])->name('wallet.report');
                Route::get('/wallet/export/{type}', [CustomerWalletController::class, 'export'])->name('wallet.export');

                Route::get('/wallet/bonus', [WalletBonusController::class, 'index'])->name('wallet.bonus');
                Route::post('/wallet/bonus/store', [WalletBonusController::class, 'store'])->name('wallet.bonus.store');
                Route::match(['put', 'post'], '/wallet/bonus/update/{id}', [WalletBonusController::class, 'update'])->name('wallet.bonus.update');
                Route::post('/wallet/bonus/status/{id}', [WalletBonusController::class, 'status'])->name('wallet.bonus.status');
                Route::delete('/wallet/bonus/delete/{id}', [WalletBonusController::class, 'destroy'])->name('wallet.bonus.delete');
            });

            Route::middleware('module:customer_loyalty_point')->group(function () {
                Route::get('/loyalty-point/report', [LoyaltyPointController::class, 'report'])->name('loyalty-point.report');
                Route::get('/loyalty-point/export/{type}', [LoyaltyPointController::class, 'export'])->name('loyalty-point.export');
            });
        });

    // 4. ProCustomer (module:pro_customer_subscription)
    Route::prefix('pro-customer')
        ->name('pro-customer.')
        ->middleware('module:pro_customer_subscription')
        ->group(function () {
            Route::get('/plan', [ProCustomerController::class, 'plans'])->name('plan');
            Route::post('/plan/store', [ProCustomerController::class, 'planStore'])->name('plan.store');
            Route::match(['put', 'post'], '/plan/update/{id}', [ProCustomerController::class, 'planUpdate'])->name('plan.update');
            Route::post('/plan/status/{id}', [ProCustomerController::class, 'planStatus'])->name('plan.status');
            Route::delete('/plan/delete/{id}', [ProCustomerController::class, 'planDestroy'])->name('plan.delete');
            Route::get('/list', [ProCustomerController::class, 'subscribers'])->name('list');
            Route::post('/subscriber/action', [ProCustomerController::class, 'subscriberAction'])->name('subscriber.action');
            Route::get('/benefits', [ProCustomerController::class, 'benefits'])->name('benefits');
            Route::post('/benefits', [ProCustomerController::class, 'benefitsUpdate'])->name('benefits.update');
            Route::get('/transactions', [ProCustomerController::class, 'transactions'])->name('transactions');
            Route::get('/additional-setup', [ProCustomerController::class, 'additionalSetup'])->name('additional-setup');
            Route::post('/faq/store', [ProCustomerController::class, 'faqStore'])->name('faq.store');
            Route::delete('/faq/delete/{id}', [ProCustomerController::class, 'faqDestroy'])->name('faq.delete');
            Route::post('/terms', [ProCustomerController::class, 'termsUpdate'])->name('terms');
        });

    // 5. Contacts, Live Chat & Automated Messages (module:customer_management)
    Route::middleware('module:customer_management')->group(function () {
        Route::prefix('users/contact')->name('users.contact.')->group(function () {
            Route::get('/contact-list', [ContactController::class, 'index'])->name('contact-list');
            Route::post('/reply/{id}', [ContactController::class, 'reply'])->name('reply');
            Route::delete('/delete/{id}', [ContactController::class, 'destroy'])->name('delete');
        });

        Route::prefix('message')->name('message.')->group(function () {
            Route::get('/list', [ConversationController::class, 'list'])->name('list');
            Route::get('/view/{conversationId}', [ConversationController::class, 'view'])->name('view');
            Route::post('/store/{conversationId}', [ConversationController::class, 'store'])->name('store');
        });

        Route::prefix('business-settings/automated-message')->name('business-settings.automated-message.')->group(function () {
            Route::get('/', [AutomatedMessageController::class, 'index'])->name('index');
            Route::post('/store', [AutomatedMessageController::class, 'store'])->name('store');
            Route::match(['put', 'post'], '/update/{id}', [AutomatedMessageController::class, 'update'])->name('update');
            Route::post('/status/{id}', [AutomatedMessageController::class, 'status'])->name('status');
            Route::delete('/delete/{id}', [AutomatedMessageController::class, 'destroy'])->name('delete');
        });
    });
});
