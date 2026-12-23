<?php

use App\Http\Controllers\Admin\DashboardController;
use App\Http\Controllers\Admin\Employee\CustomRoleController;
use App\Http\Controllers\Admin\Employee\EmployeeController;
use App\Http\Controllers\Admin\Search\SearchRoutingController;
use App\Http\Controllers\Admin\SystemController;
use Illuminate\Support\Facades\Route;

Route::prefix('admin')
    ->name('admin.')
    ->middleware(['admin', 'current-module'])
    ->group(function () {
        // Dashboards & Global Search
        Route::get('/', [DashboardController::class, 'index'])->middleware('module:dashboard')->name('dashboard');
        Route::post('/dashboard-stats/{section}', [DashboardController::class, 'stats'])->middleware('module:dashboard')->name('dashboard.stats');
        Route::get('/users', [DashboardController::class, 'usersDashboard'])->middleware('module:user_overview')->name('users.overview');
        Route::get('/dispatch', [DashboardController::class, 'dispatchDashboard'])->middleware('module:dispatch')->name('dispatch.index');
        Route::get('/transactions', [DashboardController::class, 'transactionDashboard'])->middleware('module:dashboard')->name('transactions.dashboard');

        Route::post('/search-routing', [SearchRoutingController::class, 'search'])->middleware(['module:dashboard', 'throttle:120,1'])->name('search.routing');
        Route::get('/recent-search', [SearchRoutingController::class, 'recent'])->middleware('module:dashboard')->name('search.recent');
        Route::post('/store-clicked-route', [SearchRoutingController::class, 'storeClicked'])->middleware('module:dashboard')->name('search.clicked');

        // Polling & UI Direction
        Route::get('/get-store-data', [SystemController::class, 'storeData'])->middleware('module:dashboard')->name('store-data');
        Route::post('/business-settings/site_direction', [SystemController::class, 'setSiteDirection'])->middleware('module:dashboard')->name('site-direction');

        // Admin Self Profile
        Route::get('/settings', [SystemController::class, 'profile'])->middleware('module:profile')->name('settings');
        Route::post('/settings', [SystemController::class, 'updateProfile'])->middleware('module:profile')->name('settings.update');
        Route::post('/settings-password', [SystemController::class, 'updatePassword'])->middleware('module:profile')->name('settings.password');

        // Custom Roles & Admin Employees
        Route::prefix('users/custom-role')->name('users.custom-role.')->middleware('module:employee')->group(function () {
            Route::get('/create', [CustomRoleController::class, 'index'])->name('create');
            Route::post('/store', [CustomRoleController::class, 'store'])->name('store');
            Route::put('/update/{id}', [CustomRoleController::class, 'update'])->name('update');
            Route::delete('/delete/{id}', [CustomRoleController::class, 'destroy'])->name('delete');
        });

        Route::prefix('users/employee')->name('users.employee.')->middleware('module:employee')->group(function () {
            Route::get('/list', [EmployeeController::class, 'index'])->name('list');
            Route::post('/store', [EmployeeController::class, 'store'])->name('store');
            Route::post('/update/{id}', [EmployeeController::class, 'update'])->name('update');
            Route::delete('/delete/{id}', [EmployeeController::class, 'destroy'])->name('delete');
            Route::get('/export/{type}', [EmployeeController::class, 'export'])->name('export');
        });

        require __DIR__.'/admin_logistics.php';
        require __DIR__.'/admin_vendors_customers.php';
        require __DIR__.'/admin_catalog.php';
        require __DIR__.'/admin_orders.php';
        require __DIR__.'/admin_finance.php';
        require __DIR__.'/admin_marketing.php';
        require __DIR__.'/admin_reports_settings.php';
    });
