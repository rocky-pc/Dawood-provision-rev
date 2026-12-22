<?php

use App\Http\Controllers\Admin\AccountTransactionController;
use App\Http\Controllers\Admin\DeliveryManDisbursementController;
use App\Http\Controllers\Admin\Finance\WithdrawController;
use App\Http\Controllers\Admin\ProvideDMEarningController;
use App\Http\Controllers\Admin\StoreDisbursementController;
use App\Http\Controllers\Admin\WithdrawalMethodController;
use Illuminate\Support\Facades\Route;

Route::middleware(['admin', 'current-module'])->prefix('transactions')->name('transactions.')->group(function () {
    // 1. Store Withdraw Requests (module:withdraw_list)
    Route::prefix('store/withdraw_list')
        ->name('store.withdraw_list.')
        ->middleware('module:withdraw_list')
        ->group(function () {
            Route::get('/', [WithdrawController::class, 'storeList'])->name('index');
            Route::get('/details/{id}', [WithdrawController::class, 'storeDetails'])->name('details');
            Route::post('/status/{id}', [WithdrawController::class, 'storeStatus'])->name('status');
            Route::get('/export/{type}', [WithdrawController::class, 'storeExport'])->name('export');
        });

    // 2. Deliveryman Withdraw Requests (module:withdraw_list)
    Route::prefix('delivery-man/withdraw_list')
        ->name('delivery-man.withdraw_list.')
        ->middleware('module:withdraw_list')
        ->group(function () {
            Route::get('/', [WithdrawController::class, 'dmList'])->name('index');
            Route::get('/details/{id}', [WithdrawController::class, 'dmDetails'])->name('details');
            Route::post('/status/{id}', [WithdrawController::class, 'dmStatus'])->name('status');
            Route::get('/export/{type}', [WithdrawController::class, 'dmExport'])->name('export');
        });

    // 3. Store Disbursements (module:disbursement)
    Route::prefix('store-disbursement')
        ->name('store-disbursement.')
        ->middleware('module:disbursement')
        ->group(function () {
            Route::get('/list', [StoreDisbursementController::class, 'list'])->name('list');
            Route::post('/generate', [StoreDisbursementController::class, 'generate'])->name('generate');
            Route::get('/view/{id}', [StoreDisbursementController::class, 'view'])->name('view');
            Route::post('/status/{detailId}', [StoreDisbursementController::class, 'status'])->name('status');
            Route::get('/export/{id}/{type}', [StoreDisbursementController::class, 'export'])->name('export');
        });

    // 4. Deliveryman Disbursements (module:disbursement)
    Route::prefix('dm-disbursement')
        ->name('dm-disbursement.')
        ->middleware('module:disbursement')
        ->group(function () {
            Route::get('/list', [DeliveryManDisbursementController::class, 'list'])->name('list');
            Route::post('/generate', [DeliveryManDisbursementController::class, 'generate'])->name('generate');
            Route::get('/view/{id}', [DeliveryManDisbursementController::class, 'view'])->name('view');
            Route::post('/status/{detailId}', [DeliveryManDisbursementController::class, 'status'])->name('status');
            Route::get('/export/{id}/{type}', [DeliveryManDisbursementController::class, 'export'])->name('export');
        });

    // 5. Collect Cash (module:collect_cash)
    Route::prefix('account-transaction')
        ->name('account-transaction.')
        ->middleware('module:collect_cash')
        ->group(function () {
            Route::get('/', [AccountTransactionController::class, 'index'])->name('index');
            Route::post('/store', [AccountTransactionController::class, 'store'])->name('store');
            Route::get('/show/{id}', [AccountTransactionController::class, 'show'])->name('show');
            Route::delete('/delete/{id}', [AccountTransactionController::class, 'destroy'])->name('delete');
            Route::get('/account-data/{type}/{id}', [AccountTransactionController::class, 'accountData'])->name('account-data');
        });

    // 6. Pay Deliveryman Earnings (module:provide_dm_earning)
    Route::prefix('provide-deliveryman-earnings')
        ->name('provide-deliveryman-earnings.')
        ->middleware('module:provide_dm_earning')
        ->group(function () {
            Route::get('/', [ProvideDMEarningController::class, 'index'])->name('index');
            Route::post('/store', [ProvideDMEarningController::class, 'store'])->name('store');
            Route::get('/show/{id}', [ProvideDMEarningController::class, 'show'])->name('show');
            Route::delete('/delete/{id}', [ProvideDMEarningController::class, 'destroy'])->name('delete');
            Route::get('/export/{type}', [ProvideDMEarningController::class, 'export'])->name('export');
        });

    // 7. Withdrawal Methods (module:withdraw_method)
    Route::prefix('withdraw-method')
        ->name('withdraw-method.')
        ->middleware('module:withdraw_method')
        ->group(function () {
            Route::get('/list', [WithdrawalMethodController::class, 'list'])->name('list');
            Route::post('/store', [WithdrawalMethodController::class, 'store'])->name('store');
            Route::put('/update/{id}', [WithdrawalMethodController::class, 'update'])->name('update');
            Route::post('/status/{id}', [WithdrawalMethodController::class, 'status'])->name('status');
            Route::post('/default/{id}', [WithdrawalMethodController::class, 'setDefault'])->name('default');
            Route::delete('/delete/{id}', [WithdrawalMethodController::class, 'destroy'])->name('delete');
        });
});
