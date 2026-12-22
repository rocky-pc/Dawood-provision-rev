<?php

use App\Http\Controllers\Admin\Item\AddonCategoryController;
use App\Http\Controllers\Admin\Item\AddonController;
use App\Http\Controllers\Admin\Item\AttributeController;
use App\Http\Controllers\Admin\Item\BrandController;
use App\Http\Controllers\Admin\Item\CategoryController;
use App\Http\Controllers\Admin\Item\CommonConditionController;
use App\Http\Controllers\Admin\Item\MedicineFormController;
use App\Http\Controllers\Admin\Item\ModuleController;
use App\Http\Controllers\Admin\Item\PharmacyItemController;
use App\Http\Controllers\Admin\Item\StoreCategoryController;
use App\Http\Controllers\Admin\Item\UnitController;
use App\Http\Controllers\Admin\ItemController;
use Illuminate\Support\Facades\Route;
use Modules\AI\Http\Controllers\ProductAutoFillController;

Route::middleware(['admin', 'current-module'])->group(function () {
    // 1. Business Modules (module:module)
    Route::prefix('business-settings/module')
        ->name('business-settings.module.')
        ->middleware('module:module')
        ->group(function () {
            Route::get('/', [ModuleController::class, 'index'])->name('index');
            Route::post('/store', [ModuleController::class, 'store'])->name('store');
            Route::match(['put', 'post'], '/update/{id}', [ModuleController::class, 'update'])->name('update');
            Route::post('/status/{id}', [ModuleController::class, 'status'])->name('status');
        });

    // 2. Categories, StoreCategories, Attributes, Units, Brands, CommonConditions, MedicineForms (module:category)
    Route::middleware('module:category')->group(function () {
        Route::prefix('category')->name('category.')->group(function () {
            Route::get('/add', [CategoryController::class, 'index'])->name('add');
            Route::post('/store', [CategoryController::class, 'store'])->name('store');
            Route::match(['put', 'post'], '/update/{id}', [CategoryController::class, 'update'])->name('update');
            Route::post('/status/{id}', [CategoryController::class, 'status'])->name('status');
            Route::post('/featured/{id}', [CategoryController::class, 'featured'])->name('featured');
            Route::post('/priority/{id}', [CategoryController::class, 'priority'])->name('priority');
            Route::delete('/delete/{id}', [CategoryController::class, 'destroy'])->name('delete');
            Route::get('/export/{type}', [CategoryController::class, 'export'])->name('export');
            Route::post('/bulk-import', [CategoryController::class, 'bulkImport'])->name('bulk-import');
        });

        Route::prefix('store-category')->name('store-category.')->group(function () {
            Route::get('/', [StoreCategoryController::class, 'index'])->name('index');
            Route::post('/store', [StoreCategoryController::class, 'store'])->name('store');
            Route::match(['put', 'post'], '/update/{id}', [StoreCategoryController::class, 'update'])->name('update');
            Route::post('/status/{id}', [StoreCategoryController::class, 'status'])->name('status');
            Route::delete('/delete/{id}', [StoreCategoryController::class, 'destroy'])->name('delete');
        });

        Route::prefix('attribute')->name('attribute.')->group(function () {
            Route::get('/', [AttributeController::class, 'index'])->name('index');
            Route::post('/store', [AttributeController::class, 'store'])->name('store');
            Route::match(['put', 'post'], '/update/{id}', [AttributeController::class, 'update'])->name('update');
            Route::delete('/delete/{id}', [AttributeController::class, 'destroy'])->name('delete');
            Route::get('/export/{type}', [AttributeController::class, 'export'])->name('export');
        });

        Route::prefix('unit')->name('unit.')->group(function () {
            Route::get('/', [UnitController::class, 'index'])->name('index');
            Route::post('/store', [UnitController::class, 'store'])->name('store');
            Route::match(['put', 'post'], '/update/{id}', [UnitController::class, 'update'])->name('update');
            Route::delete('/delete/{id}', [UnitController::class, 'destroy'])->name('delete');
            Route::get('/export/{type}', [UnitController::class, 'export'])->name('export');
        });

        Route::prefix('brand')->name('brand.')->group(function () {
            Route::get('/', [BrandController::class, 'index'])->name('index');
            Route::post('/store', [BrandController::class, 'store'])->name('store');
            Route::match(['put', 'post'], '/update/{id}', [BrandController::class, 'update'])->name('update');
            Route::post('/status/{id}', [BrandController::class, 'status'])->name('status');
            Route::delete('/delete/{id}', [BrandController::class, 'destroy'])->name('delete');
        });

        Route::prefix('common-condition')->name('common-condition.')->group(function () {
            Route::get('/', [CommonConditionController::class, 'index'])->name('index');
            Route::post('/store', [CommonConditionController::class, 'store'])->name('store');
            Route::match(['put', 'post'], '/update/{id}', [CommonConditionController::class, 'update'])->name('update');
            Route::post('/status/{id}', [CommonConditionController::class, 'status'])->name('status');
            Route::delete('/delete/{id}', [CommonConditionController::class, 'destroy'])->name('delete');
        });

        Route::prefix('medicine-form')->name('medicine-form.')->group(function () {
            Route::get('/', [MedicineFormController::class, 'index'])->name('index');
            Route::post('/store', [MedicineFormController::class, 'store'])->name('store');
            Route::match(['put', 'post'], '/update/{id}', [MedicineFormController::class, 'update'])->name('update');
            Route::post('/status/{id}', [MedicineFormController::class, 'status'])->name('status');
            Route::delete('/delete/{id}', [MedicineFormController::class, 'destroy'])->name('delete');
        });
    });

    // 3. Food Addons & Categories (module:addon)
    Route::prefix('addon')
        ->name('addon.')
        ->middleware('module:addon')
        ->group(function () {
            Route::get('/', [AddonController::class, 'index'])->name('index');
            Route::post('/store', [AddonController::class, 'store'])->name('store');
            Route::match(['put', 'post'], '/update/{id}', [AddonController::class, 'update'])->name('update');
            Route::post('/status/{id}', [AddonController::class, 'status'])->name('status');
            Route::delete('/delete/{id}', [AddonController::class, 'destroy'])->name('delete');
            Route::get('/export/{type}', [AddonController::class, 'export'])->name('export');

            Route::post('/category/store', [AddonCategoryController::class, 'store'])->name('category.store');
            Route::match(['put', 'post'], '/category/update/{id}', [AddonCategoryController::class, 'update'])->name('category.update');
            Route::delete('/category/delete/{id}', [AddonCategoryController::class, 'destroy'])->name('category.delete');
        });

    // 4. Items (module:item)
    Route::prefix('item')
        ->name('item.')
        ->middleware('module:item')
        ->group(function () {
            Route::get('/list', [ItemController::class, 'list'])->name('list');
            Route::get('/add-new', [ItemController::class, 'create'])->name('add-new');
            Route::post('/store', [ItemController::class, 'store'])->name('store');
            Route::get('/edit/{id}', [ItemController::class, 'edit'])->name('edit');
            Route::match(['post', 'put'], '/update/{id}', [ItemController::class, 'update'])->name('update');
            Route::delete('/delete/{id}', [ItemController::class, 'destroy'])->name('delete');
            Route::get('/view/{id}', [ItemController::class, 'show'])->name('view');
            Route::post('/status/{id}', [ItemController::class, 'status'])->name('status');
            Route::post('/is-new/{id}', [ItemController::class, 'isNew'])->name('is-new');
            Route::post('/stock-update', [ItemController::class, 'stockUpdate'])->name('stock-update');
            Route::post('/variant-combination', [ItemController::class, 'variantCombination'])->name('variant-combination');
            Route::post('/food-variation-generate', [ItemController::class, 'foodVariationGenerate'])->name('food-variation-generate');
            Route::get('/requested/item/view', [ItemController::class, 'requestedItemView'])->name('requested-item-view');
            Route::post('/approved/{tempId}', [ItemController::class, 'approve'])->name('approved');
            Route::post('/deny/{tempId}', [ItemController::class, 'deny'])->name('deny');
            Route::get('/product-gallery', [ItemController::class, 'gallery'])->name('product-gallery');
            Route::get('/reviews', [ItemController::class, 'reviews'])->name('reviews');
            Route::post('/reviews/status/{id}', [ItemController::class, 'reviewStatus'])->name('reviews.status');
            Route::get('/bulk-import', [ItemController::class, 'bulkImportIndex'])->name('bulk-import');
            Route::post('/bulk-import', [ItemController::class, 'bulkImportStore'])->name('bulk-import.store');
            Route::get('/export/{type}', [ItemController::class, 'export'])->name('export');
        });

    // 5. Pharmacy Catalog, Approvals, Store Items & Stock (module:item)
    Route::prefix('pharmacy-item')
        ->name('pharmacy-item.')
        ->middleware('module:item')
        ->group(function () {
            Route::get('/list', [PharmacyItemController::class, 'index'])->name('list');
            Route::post('/store', [PharmacyItemController::class, 'store'])->name('store');
            Route::match(['put', 'post'], '/update/{id}', [PharmacyItemController::class, 'update'])->name('update');
            Route::get('/requests', [PharmacyItemController::class, 'requests'])->name('requests');
            Route::post('/approve/{id}', [PharmacyItemController::class, 'approve'])->name('approve');
            Route::post('/deny/{id}', [PharmacyItemController::class, 'deny'])->name('deny');
            Route::get('/store-items', [PharmacyItemController::class, 'storeItems'])->name('store-items');
            Route::post('/store-item/save', [PharmacyItemController::class, 'saveStoreItem'])->name('store-item.save');
            Route::get('/stock', [PharmacyItemController::class, 'stock'])->name('stock');
            Route::post('/stock/update', [PharmacyItemController::class, 'updateStock'])->name('stock.update');
            Route::get('/search-alternatives', [PharmacyItemController::class, 'searchAlternatives'])->name('search-alternatives');
        });

    // 6. AI Auto-Fill Endpoints (module:item,shared)
    Route::prefix('product')
        ->name('product.')
        ->middleware('module:item,shared')
        ->controller(ProductAutoFillController::class)
        ->group(function () {
            Route::get('/title-auto-fill', 'titleAutoFill')->name('title-auto-fill');
            Route::get('/description-auto-fill', 'descriptionAutoFill')->name('description-auto-fill');
            Route::get('/general-setup-auto-fill', 'generalSetupAutoFill')->name('general-setup-auto-fill');
            Route::get('/price-others-auto-fill', 'priceOthersAutoFill')->name('price-others-auto-fill');
            Route::get('/seo-section-auto-fill', 'seoSectionAutoFill')->name('seo-section-auto-fill');
            Route::get('/generate-other-variation-data', 'generateOtherVariationData')->name('generate-other-variation-data');
            Route::get('/variation-setup-auto-fill', 'variationSetupAutoFill')->name('variation-setup-auto-fill');
            Route::post('/analyze-image-auto-fill', 'analyzeImageAutoFill')->name('analyze-image-auto-fill');
            Route::post('/generate-title-suggestions', 'generateTitleSuggestions')->name('generate-title-suggestions');
        });
});
