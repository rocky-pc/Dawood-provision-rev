<?php

use App\Http\Controllers\Admin\OrderCancelReasonController;
use App\Http\Controllers\Admin\OrderController;
use App\Http\Controllers\Admin\Parcel\WeightDimensionController;
use App\Http\Controllers\Admin\ParcelCategoryController;
use App\Http\Controllers\Admin\ParcelController;
use App\Http\Controllers\Admin\POSController;
use App\Http\Controllers\Admin\Prescription\PrescriptionRequestController;
use App\Http\Controllers\Admin\RefundController;
use Illuminate\Support\Facades\Route;

Route::middleware(['admin', 'current-module'])->group(function () {
    // 1. Orders (module:order)
    Route::prefix('order')
        ->name('order.')
        ->middleware('module:order')
        ->group(function () {
            Route::get('/list/{status?}', [OrderController::class, 'list'])->name('list');
            Route::get('/details/{id}', [OrderController::class, 'details'])->name('details');
            Route::post('/status/{id}', [OrderController::class, 'status'])->name('status');
            Route::post('/add-delivery-man/{orderId}/{dmId}', [OrderController::class, 'addDeliveryMan'])->name('add-delivery-man');
            Route::post('/update-shipping/{id}', [OrderController::class, 'updateShipping'])->name('update-shipping');
            Route::post('/proof/{id}', [OrderController::class, 'addProof'])->name('proof');
            Route::delete('/proof/{id}', [OrderController::class, 'removeProof'])->name('proof.delete');
            Route::post('/payment-ref/{id}', [OrderController::class, 'addPaymentRef'])->name('payment-ref');
            Route::get('/offline/payment/list/{status?}', [OrderController::class, 'offlineList'])->name('offline.list');
            Route::post('/offline/payment/verify/{id}', [OrderController::class, 'offlineVerify'])->name('offline.verify');
            Route::get('/invoice/{id}/{type?}', [OrderController::class, 'invoice'])->name('invoice');
            Route::get('/edit/{id}', [OrderController::class, 'edit'])->name('edit');
            Route::post('/edit/{id}/update', [OrderController::class, 'updateEdit'])->name('edit.update');
            Route::get('/repeat/{id}', [OrderController::class, 'repeatShow'])->name('repeat.show');
            Route::post('/repeat/{id}/reschedule', [OrderController::class, 'repeatReschedule'])->name('repeat.reschedule');
            Route::post('/repeat/{id}/cancel', [OrderController::class, 'repeatCancel'])->name('repeat.cancel');
            Route::get('/export/{status}/{type}', [OrderController::class, 'export'])->name('export');
        });

    // 2. Refunds (module:order)
    Route::prefix('refund')
        ->name('refund.')
        ->middleware('module:order')
        ->group(function () {
            Route::post('/approve/{id}', [RefundController::class, 'approve'])->name('approve');
            Route::post('/reject/{id}', [RefundController::class, 'reject'])->name('reject');
            Route::post('/reason/store', [RefundController::class, 'storeReason'])->name('reason.store');
            Route::delete('/reason/delete/{id}', [RefundController::class, 'destroyReason'])->name('reason.delete');
            Route::post('/mode', [RefundController::class, 'toggleMode'])->name('mode');
            Route::get('/{status?}', [RefundController::class, 'index'])->name('list');
        });

    // 3. Order Cancel Reasons (module:settings)
    Route::prefix('business-settings/order-cancel-reasons')
        ->name('business-settings.order-cancel-reasons.')
        ->middleware('module:settings')
        ->group(function () {
            Route::get('/', [OrderCancelReasonController::class, 'index'])->name('index');
            Route::post('/store', [OrderCancelReasonController::class, 'store'])->name('store');
            Route::match(['put', 'post'], '/update/{id}', [OrderCancelReasonController::class, 'update'])->name('update');
            Route::post('/status/{id}', [OrderCancelReasonController::class, 'status'])->name('status');
            Route::delete('/delete/{id}', [OrderCancelReasonController::class, 'destroy'])->name('delete');
        });

    // 4. POS Terminal (module:pos)
    Route::prefix('pos')
        ->name('pos.')
        ->middleware('module:pos')
        ->group(function () {
            Route::get('/', [POSController::class, 'index'])->name('index');
            Route::get('/items', [POSController::class, 'items'])->name('items');
            Route::post('/quote', [POSController::class, 'quote'])->name('quote');
            Route::post('/customer-store', [POSController::class, 'customerStore'])->name('customer-store');
            Route::post('/place-order', [POSController::class, 'placeOrder'])->name('place-order');
        });

    // 5. Parcel Management (module:parcel)
    Route::prefix('parcel')
        ->name('parcel.')
        ->middleware('module:parcel')
        ->group(function () {
            Route::get('/orders/{status?}', [ParcelController::class, 'orders'])->name('orders');
            Route::post('/cancel/{id}', [ParcelController::class, 'cancel'])->name('cancel');
            Route::post('/return/{id}', [ParcelController::class, 'returnOrder'])->name('return');

            Route::prefix('category')->name('category.')->group(function () {
                Route::get('/', [ParcelCategoryController::class, 'index'])->name('index');
                Route::post('/store', [ParcelCategoryController::class, 'store'])->name('store');
                Route::match(['put', 'post'], '/update/{id}', [ParcelCategoryController::class, 'update'])->name('update');
                Route::post('/status/{id}', [ParcelCategoryController::class, 'status'])->name('status');
                Route::delete('/delete/{id}', [ParcelCategoryController::class, 'destroy'])->name('delete');
            });

            Route::get('/settings', [ParcelController::class, 'settings'])->name('settings');
            Route::post('/settings', [ParcelController::class, 'updateSettings'])->name('settings.update');
            Route::post('/instruction/store', [ParcelController::class, 'storeInstruction'])->name('instruction.store');
            Route::delete('/instruction/delete/{id}', [ParcelController::class, 'destroyInstruction'])->name('instruction.delete');
            Route::post('/cancellation-reason/store', [ParcelController::class, 'storeCancellationReason'])->name('cancellation-reason.store');
            Route::delete('/cancellation-reason/delete/{id}', [ParcelController::class, 'destroyCancellationReason'])->name('cancellation-reason.delete');
        });

    // 6. Parcel Weight & Dimension Tiers (module:settings)
    Route::prefix('delivery-management')
        ->name('delivery-management.')
        ->middleware('module:settings')
        ->group(function () {
            Route::get('/weight-dimension', [WeightDimensionController::class, 'index'])->name('weight-dimension');
            Route::post('/weight/store', [WeightDimensionController::class, 'storeWeight'])->name('weight.store');
            Route::delete('/weight/delete/{id}', [WeightDimensionController::class, 'destroyWeight'])->name('weight.delete');
            Route::post('/dimension/store', [WeightDimensionController::class, 'storeDimension'])->name('dimension.store');
            Route::delete('/dimension/delete/{id}', [WeightDimensionController::class, 'destroyDimension'])->name('dimension.delete');
        });

    // 7. Prescription Requests (module:prescription_request)
    Route::prefix('prescription-request')
        ->name('prescription-request.')
        ->middleware('module:prescription_request')
        ->group(function () {
            Route::get('/', [PrescriptionRequestController::class, 'index'])->name('index');
            Route::get('/show/{id}', [PrescriptionRequestController::class, 'show'])->name('show');
            Route::post('/assign/{id}', [PrescriptionRequestController::class, 'assign'])->name('assign');
            Route::post('/offer/{id}', [PrescriptionRequestController::class, 'offer'])->name('offer');
            Route::post('/cancel/{id}', [PrescriptionRequestController::class, 'cancel'])->name('cancel');
        });
});
