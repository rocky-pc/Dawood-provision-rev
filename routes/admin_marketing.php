<?php

use App\Http\Controllers\Admin\Banner\BannerController;
use App\Http\Controllers\Admin\CampaignController;
use App\Http\Controllers\Admin\Coupon\CouponController;
use App\Http\Controllers\Admin\FlashSaleController;
use App\Http\Controllers\Admin\Notification\NotificationController;
use App\Http\Controllers\Admin\OtherBannerController;
use App\Http\Controllers\Admin\Promotion\AdvertisementController;
use App\Http\Controllers\Admin\Promotion\BogoOfferController;
use App\Http\Controllers\Admin\Promotion\BundleController;
use App\Http\Controllers\Admin\Promotion\CashBackController;
use App\Http\Controllers\Admin\Promotion\HappyHourController;
use App\Http\Controllers\Admin\SmartBannerController;
use Illuminate\Support\Facades\Route;
use Modules\ReelsModule\Http\Controllers\Admin\ReelController;

Route::middleware(['admin', 'current-module'])->group(function () {
    // 1. Coupons, Advertisements, BOGO, Bundles, Happy Hours (module:coupon)
    Route::middleware('module:coupon')->group(function () {
        Route::prefix('coupon')->name('coupon.')->group(function () {
            Route::get('/add-new', [CouponController::class, 'index'])->name('add-new');
            Route::post('/store', [CouponController::class, 'store'])->name('store');
            Route::match(['put', 'post'], '/update/{id}', [CouponController::class, 'update'])->name('update');
            Route::post('/status/{id}', [CouponController::class, 'status'])->name('status');
            Route::delete('/delete/{id}', [CouponController::class, 'destroy'])->name('delete');
            Route::get('/generate-code', [CouponController::class, 'generateCode'])->name('generate-code');
            Route::get('/export/{type?}', [CouponController::class, 'export'])->name('export');
        });

        Route::prefix('advertisement')->name('advertisement.')->group(function () {
            Route::get('/', [AdvertisementController::class, 'index'])->name('index');
            Route::post('/store', [AdvertisementController::class, 'store'])->name('store');
            Route::match(['put', 'post'], '/update/{id}', [AdvertisementController::class, 'update'])->name('update');
            Route::post('/status/{id}', [AdvertisementController::class, 'status'])->name('status');
            Route::post('/paidStatus/{id}', [AdvertisementController::class, 'paidStatus'])->name('paid-status');
            Route::delete('/delete/{id}', [AdvertisementController::class, 'destroy'])->name('delete');
        });

        Route::prefix('bogo-offer')->name('bogo-offer.')->group(function () {
            Route::get('/', [BogoOfferController::class, 'index'])->name('index');
            Route::post('/store', [BogoOfferController::class, 'store'])->name('store');
            Route::match(['put', 'post'], '/update/{id}', [BogoOfferController::class, 'update'])->name('update');
            Route::post('/status/{id}', [BogoOfferController::class, 'status'])->name('status');
            Route::delete('/delete/{id}', [BogoOfferController::class, 'destroy'])->name('delete');
            Route::post('/add-store/{id}', [BogoOfferController::class, 'enrollStore'])->name('add-store');
            Route::post('/enroll-items/{enrollmentId}', [BogoOfferController::class, 'enrollItems'])->name('enroll-items');
        });

        Route::prefix('bundle')->name('bundle.')->group(function () {
            Route::get('/', [BundleController::class, 'index'])->name('index');
            Route::post('/store', [BundleController::class, 'store'])->name('store');
            Route::match(['put', 'post'], '/update/{id}', [BundleController::class, 'update'])->name('update');
            Route::post('/status/{id}', [BundleController::class, 'status'])->name('status');
            Route::delete('/delete/{id}', [BundleController::class, 'destroy'])->name('delete');
        });

        Route::prefix('happy-hour')->name('happy-hour.')->group(function () {
            Route::get('/', [HappyHourController::class, 'index'])->name('index');
            Route::post('/store', [HappyHourController::class, 'store'])->name('store');
            Route::match(['put', 'post'], '/update/{id}', [HappyHourController::class, 'update'])->name('update');
            Route::post('/status/{id}', [HappyHourController::class, 'status'])->name('status');
            Route::delete('/delete/{id}', [HappyHourController::class, 'destroy'])->name('delete');
            Route::post('/add-store/{id}', [HappyHourController::class, 'enrollStore'])->name('add-store');
        });
    });

    // 2. Basic Campaigns, Item Campaigns & Flash Sales (module:campaign)
    Route::middleware('module:campaign')->group(function () {
        Route::prefix('campaign')->name('campaign.')->group(function () {
            Route::get('/basic/list', [CampaignController::class, 'basicIndex'])->name('basic.list');
            Route::post('/store/basic', [CampaignController::class, 'basicStore'])->name('basic.store');
            Route::match(['put', 'post'], '/basic/update/{id}', [CampaignController::class, 'basicUpdate'])->name('basic.update');
            Route::post('/status/basic/{id}', [CampaignController::class, 'basicStatus'])->name('basic.status');
            Route::delete('/delete/{id}', [CampaignController::class, 'basicDestroy'])->name('basic.delete');
            Route::post('/add-store/{id}', [CampaignController::class, 'basicStoreJoin'])->name('basic.add-store');
            Route::delete('/remove-store/{id}/{storeId}', [CampaignController::class, 'basicStoreRemove'])->name('basic.remove-store');

            Route::get('/item/list', [CampaignController::class, 'itemIndex'])->name('item.list');
            Route::post('/store/item', [CampaignController::class, 'itemStore'])->name('item.store');
            Route::match(['put', 'post'], '/item/update/{id}', [CampaignController::class, 'itemUpdate'])->name('item.update');
            Route::post('/status/item/{id}', [CampaignController::class, 'itemStatus'])->name('item.status');
            Route::delete('/item/delete/{id}', [CampaignController::class, 'itemDestroy'])->name('item.delete');
            Route::get('/item-campaign-export/{type?}', [CampaignController::class, 'itemExport'])->name('item.export');
        });

        Route::prefix('flash-sale')->name('flash-sale.')->group(function () {
            Route::get('/add-new', [FlashSaleController::class, 'index'])->name('add-new');
            Route::post('/store', [FlashSaleController::class, 'store'])->name('store');
            Route::match(['put', 'post'], '/update/{id}', [FlashSaleController::class, 'update'])->name('update');
            Route::post('/publish/{id}', [FlashSaleController::class, 'status'])->name('publish');
            Route::post('/status/{id}', [FlashSaleController::class, 'status'])->name('status');
            Route::delete('/delete/{id}', [FlashSaleController::class, 'destroy'])->name('delete');
            Route::post('/add-product/{id}', [FlashSaleController::class, 'addProduct'])->name('add-product');
            Route::delete('/delete-product/{itemPivotId}', [FlashSaleController::class, 'removeProduct'])->name('delete-product');
        });
    });

    // 3. CashBack Offers (module:cashback)
    Route::prefix('users/cashback')
        ->name('users.cashback.')
        ->middleware('module:cashback')
        ->group(function () {
            Route::get('/', [CashBackController::class, 'index'])->name('index');
            Route::post('/store', [CashBackController::class, 'store'])->name('store');
            Route::match(['put', 'post'], '/update/{id}', [CashBackController::class, 'update'])->name('update');
            Route::post('/status/{id}', [CashBackController::class, 'status'])->name('status');
            Route::delete('/delete/{id}', [CashBackController::class, 'destroy'])->name('delete');
        });

    // 4. Banners, Zone Smart Banners & Promotional Other Banners (module:banner)
    Route::middleware('module:banner')->group(function () {
        Route::prefix('banner')->name('banner.')->group(function () {
            Route::get('/add-new', [BannerController::class, 'index'])->name('add-new');
            Route::post('/store', [BannerController::class, 'store'])->name('store');
            Route::match(['put', 'post'], '/update/{id}', [BannerController::class, 'update'])->name('update');
            Route::post('/featured/{id}', [BannerController::class, 'featured'])->name('featured');
            Route::post('/status/{id}', [BannerController::class, 'status'])->name('status');
            Route::delete('/delete/{id}', [BannerController::class, 'destroy'])->name('delete');
        });

        Route::prefix('business-settings/zone/smart-banner')->name('business-settings.zone.smart-banner.')->group(function () {
            Route::get('/', [SmartBannerController::class, 'index'])->name('index');
            Route::post('/store/{zoneId}', [SmartBannerController::class, 'store'])->name('store');
            Route::match(['put', 'post'], '/update/{id}', [SmartBannerController::class, 'update'])->name('update');
            Route::post('/status/{id}', [SmartBannerController::class, 'status'])->name('status');
            Route::delete('/delete/{id}', [SmartBannerController::class, 'destroy'])->name('delete');
        });

        Route::prefix('promotional-banner')->name('promotional-banner.')->group(function () {
            Route::get('/', [OtherBannerController::class, 'index'])->name('index');
            Route::post('/store', [OtherBannerController::class, 'store'])->name('store');
            Route::post('/update-status/{id}', [OtherBannerController::class, 'updateStatus'])->name('update-status');
            Route::delete('/delete/{id}', [OtherBannerController::class, 'destroy'])->name('delete');

            Route::post('/why-choose/store', [OtherBannerController::class, 'whyChooseStore'])->name('why-choose.store');
            Route::match(['put', 'post'], '/why-choose/update/{id}', [OtherBannerController::class, 'whyChooseUpdate'])->name('why-choose.update');
            Route::post('/why-choose/update-status/{id}', [OtherBannerController::class, 'whyChooseUpdateStatus'])->name('why-choose.update-status');
            Route::delete('/why-choose/delete/{id}', [OtherBannerController::class, 'whyChooseDestroy'])->name('why-choose.delete');
        });
    });

    // 5. Push Notifications (module:notification)
    Route::prefix('notification')
        ->name('notification.')
        ->middleware('module:notification')
        ->group(function () {
            Route::get('/add-new', [NotificationController::class, 'index'])->name('add-new');
            Route::post('/store', [NotificationController::class, 'store'])->name('store');
            Route::match(['put', 'post'], '/update/{id}', [NotificationController::class, 'update'])->name('update');
            Route::post('/status/{id}', [NotificationController::class, 'status'])->name('status');
            Route::delete('/delete/{id}', [NotificationController::class, 'destroy'])->name('delete');
            Route::get('/export/{type}', [NotificationController::class, 'export'])->name('export');
        });

    // 6. Shoppable Reels (module:reels)
    Route::prefix('reels')
        ->name('reels.')
        ->middleware('module:reels')
        ->group(function () {
            Route::get('/', [ReelController::class, 'index'])->name('index');
            Route::get('/items', [ReelController::class, 'items'])->name('items');
            Route::post('/store', [ReelController::class, 'store'])->name('store');
            Route::match(['put', 'post'], '/update/{id}', [ReelController::class, 'update'])->name('update');
            Route::post('/status/{id}', [ReelController::class, 'status'])->name('status');
            Route::delete('/delete/{id}', [ReelController::class, 'destroy'])->name('delete');
        });
});
