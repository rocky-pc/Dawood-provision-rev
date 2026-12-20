<?php

use App\Http\Controllers\Admin\DeliveryMan\DeliveryManController;
use App\Http\Controllers\Admin\Zone\AdditionalDeliveryChargeController;
use App\Http\Controllers\Admin\Zone\AreaController;
use App\Http\Controllers\Admin\Zone\DeliveryRuleController;
use App\Http\Controllers\Admin\Zone\EtaConfigurationController;
use App\Http\Controllers\Admin\Zone\FreeDeliveryController;
use App\Http\Controllers\Admin\Zone\SurgePriceController;
use App\Http\Controllers\Admin\Zone\VehicleCategoryController;
use App\Http\Controllers\Admin\Zone\ZipCodeController;
use App\Http\Controllers\Admin\Zone\ZoneController;
use Illuminate\Support\Facades\Route;

Route::middleware(['admin', 'current-module'])->group(function () {
    // 1. Zones & Logistics Configuration (module:settings)
    Route::middleware('module:settings')->group(function () {
        Route::prefix('business-settings/zone')->name('zone.')->group(function () {
            Route::get('/', [ZoneController::class, 'index'])->name('index');
            Route::post('/store', [ZoneController::class, 'store'])->name('store');
            Route::match(['put', 'post'], '/update/{id}', [ZoneController::class, 'update'])->name('update');
            Route::post('/edit/{id}', [ZoneController::class, 'update'])->name('edit');
            Route::delete('/delete/{id}', [ZoneController::class, 'destroy'])->name('delete');
            Route::post('/status/{id}', [ZoneController::class, 'status'])->name('status');
            Route::post('/connect-module/{id}', [ZoneController::class, 'connectModule'])->name('connect-module');
            Route::get('/export/{type}', [ZoneController::class, 'export'])->name('export');
        });

        // Authenticated Zone Geometry Endpoints (moved inside admin + module:settings)
        Route::get('/zone/get-coordinates/{id}', [ZoneController::class, 'getCoordinates'])->name('zone.get-coordinates');
        Route::get('/zone/check-location', [ZoneController::class, 'checkLocation'])->name('zone.check-location');
        Route::get('/get-all-zone-coordinates/{id?}', [ZoneController::class, 'allCoordinates'])->name('zone.all-coordinates');

        // 2. Delivery Management Suite
        Route::prefix('delivery-management')->name('delivery-management.')->group(function () {
            Route::prefix('area')->name('area.')->group(function () {
                Route::get('/', [AreaController::class, 'index'])->name('index');
                Route::post('/store', [AreaController::class, 'store'])->name('store');
                Route::match(['put', 'post'], '/update/{id}', [AreaController::class, 'update'])->name('update');
                Route::post('/status/{id}', [AreaController::class, 'status'])->name('status');
                Route::delete('/delete/{id}', [AreaController::class, 'destroy'])->name('delete');
                Route::get('/export/{type}', [AreaController::class, 'export'])->name('export');
            });

            Route::prefix('zip-code')->name('zip-code.')->group(function () {
                Route::get('/', [ZipCodeController::class, 'index'])->name('index');
                Route::post('/store', [ZipCodeController::class, 'store'])->name('store');
                Route::match(['put', 'post'], '/update/{id}', [ZipCodeController::class, 'update'])->name('update');
                Route::post('/status/{id}', [ZipCodeController::class, 'status'])->name('status');
                Route::delete('/delete/{id}', [ZipCodeController::class, 'destroy'])->name('delete');
                Route::get('/export/{type}', [ZipCodeController::class, 'export'])->name('export');
            });

            Route::prefix('delivery-rule')->name('delivery-rule.')->group(function () {
                Route::get('/', [DeliveryRuleController::class, 'index'])->name('index');
                Route::post('/store', [DeliveryRuleController::class, 'store'])->name('store');
                Route::match(['put', 'post'], '/update/{id}', [DeliveryRuleController::class, 'update'])->name('update');
                Route::post('/status/{id}', [DeliveryRuleController::class, 'status'])->name('status');
                Route::delete('/delete/{id}', [DeliveryRuleController::class, 'destroy'])->name('delete');
                Route::post('/quote', [DeliveryRuleController::class, 'quote'])->name('quote');
            });

            Route::prefix('eta')->name('eta.')->group(function () {
                Route::get('/', [EtaConfigurationController::class, 'index'])->name('index');
                Route::post('/store', [EtaConfigurationController::class, 'store'])->name('store');
                Route::match(['put', 'post'], '/update/{id}', [EtaConfigurationController::class, 'update'])->name('update');
                Route::post('/status/{id}', [EtaConfigurationController::class, 'status'])->name('status');
                Route::delete('/delete/{id}', [EtaConfigurationController::class, 'destroy'])->name('delete');
            });

            Route::prefix('surge-price')->name('surge-price.')->group(function () {
                Route::get('/', [SurgePriceController::class, 'index'])->name('index');
                Route::post('/store', [SurgePriceController::class, 'store'])->name('store');
                Route::match(['put', 'post'], '/update/{id}', [SurgePriceController::class, 'update'])->name('update');
                Route::post('/status/{id}', [SurgePriceController::class, 'status'])->name('status');
                Route::delete('/delete/{id}', [SurgePriceController::class, 'destroy'])->name('delete');
            });

            Route::prefix('free-delivery')->name('free-delivery.')->group(function () {
                Route::get('/', [FreeDeliveryController::class, 'index'])->name('index');
                Route::post('/store', [FreeDeliveryController::class, 'store'])->name('store');
                Route::match(['put', 'post'], '/update/{id}', [FreeDeliveryController::class, 'update'])->name('update');
                Route::post('/status/{id}', [FreeDeliveryController::class, 'status'])->name('status');
                Route::delete('/delete/{id}', [FreeDeliveryController::class, 'destroy'])->name('delete');
            });

            Route::prefix('additional-charge')->name('additional-charge.')->group(function () {
                Route::get('/', [AdditionalDeliveryChargeController::class, 'index'])->name('index');
                Route::post('/store', [AdditionalDeliveryChargeController::class, 'store'])->name('store');
                Route::match(['put', 'post'], '/update/{id}', [AdditionalDeliveryChargeController::class, 'update'])->name('update');
                Route::post('/status/{id}', [AdditionalDeliveryChargeController::class, 'status'])->name('status');
                Route::delete('/delete/{id}', [AdditionalDeliveryChargeController::class, 'destroy'])->name('delete');
            });

            Route::prefix('vehicle')->name('vehicle.')->group(function () {
                Route::get('/', [VehicleCategoryController::class, 'index'])->name('index');
                Route::post('/store', [VehicleCategoryController::class, 'store'])->name('store');
                Route::match(['put', 'post'], '/update/{id}', [VehicleCategoryController::class, 'update'])->name('update');
                Route::post('/status/{id}', [VehicleCategoryController::class, 'status'])->name('status');
                Route::delete('/delete/{id}', [VehicleCategoryController::class, 'destroy'])->name('delete');
            });
        });
    });

    // 3. Panel-Managed Deliverymen (module:deliveryman)
    Route::prefix('users/delivery-man')
        ->name('users.delivery-man.')
        ->middleware('module:deliveryman')
        ->group(function () {
            Route::get('/list', [DeliveryManController::class, 'index'])->name('list');
            Route::get('/add', [DeliveryManController::class, 'create'])->name('add');
            Route::post('/store', [DeliveryManController::class, 'store'])->name('store');
            Route::get('/edit/{id}', [DeliveryManController::class, 'edit'])->name('edit');
            Route::match(['post', 'put'], '/update/{id}', [DeliveryManController::class, 'update'])->name('update');
            Route::delete('/delete/{id}', [DeliveryManController::class, 'destroy'])->name('delete');
            Route::match(['get', 'post'], '/active/{id}/{status?}', [DeliveryManController::class, 'active'])->name('active');
            Route::post('/status/{id}', [DeliveryManController::class, 'status'])->name('status');
            Route::get('/new', [DeliveryManController::class, 'applications'])->name('new');
            Route::post('/application/{id}/{status}', [DeliveryManController::class, 'applicationStatus'])->name('application');
            Route::get('/preview/{id}', [DeliveryManController::class, 'show'])->name('preview');
            Route::get('/reviews/list', [DeliveryManController::class, 'reviews'])->name('reviews.list');
            Route::get('/export/{type}', [DeliveryManController::class, 'export'])->name('export');
        });
});
