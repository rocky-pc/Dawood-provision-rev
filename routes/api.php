<?php

use App\Http\Controllers\Api\V1\Erp\ErpController;
use Illuminate\Support\Facades\Route;

Route::prefix('v1/erp')->middleware('erp.api')->group(function () {
    Route::get('/ping', [ErpController::class, 'ping'])->name('api.v1.erp.ping');
    Route::get('/vendors-count', [ErpController::class, 'vendorsCount'])->name('api.v1.erp.vendors-count');
    Route::get('/vendors', [ErpController::class, 'vendors'])->name('api.v1.erp.vendors');
    Route::get('/vendors/{id}', [ErpController::class, 'vendorShow'])->name('api.v1.erp.vendors.show');
    Route::get('/delivery-men-count', [ErpController::class, 'deliveryMenCount'])->name('api.v1.erp.dm-count');
    Route::get('/delivery-men', [ErpController::class, 'deliveryMen'])->name('api.v1.erp.dm');
    Route::get('/delivery-men/{id}', [ErpController::class, 'deliveryManShow'])->name('api.v1.erp.dm.show');
    Route::get('/refunds-count', [ErpController::class, 'refundsCount'])->name('api.v1.erp.refunds-count');
    Route::get('/refunds', [ErpController::class, 'refunds'])->name('api.v1.erp.refunds');
    Route::get('/refunds/{id}', [ErpController::class, 'refundShow'])->name('api.v1.erp.refunds.show');
});
