<?php

use Illuminate\Support\Facades\Route;
use Modules\TaxModule\Http\Controllers\SystemTaxVatSetupController;
use Modules\TaxModule\Http\Controllers\TaxVatController;

Route::middleware(['web', 'admin', 'current-module', 'module:system_tax'])
    ->prefix('taxvat')
    ->name('taxvat.')
    ->group(function () {
        Route::get('/get-taxvat-data', [TaxVatController::class, 'index'])->name('index');
        Route::post('/add-taxvat-data', [TaxVatController::class, 'store'])->name('store');
        Route::put('/update-taxvat-data/{id}', [TaxVatController::class, 'update'])->name('update');
        Route::post('/update-taxvat-status/{id}', [TaxVatController::class, 'status'])->name('status');
        Route::delete('/delete-taxvat-data/{id}', [TaxVatController::class, 'destroy'])->name('delete');
        Route::get('/export-taxvat/{type}', [TaxVatController::class, 'export'])->name('export');

        Route::get('/system-taxvat', [SystemTaxVatSetupController::class, 'index'])->name('system.index');
        Route::put('/system-taxvat', [SystemTaxVatSetupController::class, 'store'])->name('system.store');
        Route::post('/system-taxvat-vendor-status', [SystemTaxVatSetupController::class, 'vendorStatus'])->name('system.vendor-status');
    });
