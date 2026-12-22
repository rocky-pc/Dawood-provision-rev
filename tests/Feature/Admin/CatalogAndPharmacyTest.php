<?php

namespace Tests\Feature\Admin;

use App\Models\AddOn;
use App\Models\AddonCategory;
use App\Models\Admin;
use App\Models\AdminRole;
use App\Models\Allergy;
use App\Models\Attribute;
use App\Models\Brand;
use App\Models\BusinessSetting;
use App\Models\Category;
use App\Models\CommonCondition;
use App\Models\Item;
use App\Models\ItemSeoData;
use App\Models\MedicineForm;
use App\Models\Module;
use App\Models\Nutrition;
use App\Models\PharmacyItemDetails;
use App\Models\PharmacyStoreItem;
use App\Models\Review;
use App\Models\Store;
use App\Models\StoreCategory;
use App\Models\Tag;
use App\Models\TempProduct;
use App\Models\Translation;
use App\Models\Unit;
use App\Models\User;
use App\Models\Vendor;
use App\Models\Zone;
use App\Services\Item\PharmacyItemService;
use App\Services\Item\VariationService;
use Database\Seeders\AdminRoleSeeder;
use Database\Seeders\BusinessSettingSeeder;
use Database\Seeders\ModuleSeeder;
use Database\Seeders\SingaporeZone2Seeder;
use Database\Seeders\SuperAdminSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Str;
use Tests\TestCase;

class CatalogAndPharmacyTest extends TestCase
{
    use RefreshDatabase;

    private Admin $superAdmin;

    private array $adminSession;

    protected function setUp(): void
    {
        parent::setUp();

        if (! Route::has('admin.item.list')) {
            Route::prefix('admin')
                ->name('admin.')
                ->middleware(['web', 'admin', 'current-module'])
                ->group(base_path('routes/admin_catalog.php'));
        }

        $this->seed([
            AdminRoleSeeder::class,
            ModuleSeeder::class,
            BusinessSettingSeeder::class,
            SingaporeZone2Seeder::class,
            SuperAdminSeeder::class,
        ]);

        $this->superAdmin = Admin::query()->where('role_id', 1)->firstOrFail();
        $this->superAdmin->login_remember_token = Str::random(60);
        $this->superAdmin->save();
        $this->adminSession = ['login_remember_token' => $this->superAdmin->login_remember_token];
    }

    public function test_modules_categories_and_catalog_taxonomies_crud_import_export(): void
    {
        // 1. Business Modules
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->get('/admin/business-settings/module')
            ->assertStatus(200)
            ->assertSee('Catalog\/Modules');

        $modCreate = $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/business-settings/module/store', [
                'module_name' => 'Specialty Mart',
                'module_type' => 'grocery',
                'short_description' => 'Specialty groceries',
                'all_zone_service' => true,
            ])
            ->assertStatus(201);

        $modId = (int) $modCreate->json('module.id');
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->putJson("/admin/business-settings/module/update/{$modId}", [
                'module_name' => 'Specialty Mart SG',
                'all_zone_service' => false,
            ])
            ->assertStatus(200)
            ->assertJsonPath('module.module_name', 'Specialty Mart SG');

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson("/admin/business-settings/module/status/{$modId}", ['status' => false])
            ->assertStatus(200)
            ->assertJson(['ok' => true, 'status' => false]);

        // 2. Categories hierarchy, priority, featured, delete guard, export, bulk import
        $groceryModId = (int) Module::query()->where('module_type', 'grocery')->value('id');

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->get('/admin/category/add')
            ->assertStatus(200)
            ->assertSee('Catalog\/Categories');

        $rootRes = $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/category/store', [
                'name' => 'Rice & Grains',
                'module_id' => $groceryModId,
                'priority' => 5,
                'featured' => true,
            ])
            ->assertStatus(201);
        $rootCatId = (int) $rootRes->json('category.id');
        $this->assertDatabaseHas('categories', ['id' => $rootCatId, 'position' => 0, 'featured' => 1]);

        $subRes = $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/category/store', [
                'name' => 'Basmati Rice',
                'parent_id' => $rootCatId,
                'module_id' => $groceryModId,
                'priority' => 3,
            ])
            ->assertStatus(201);
        $subCatId = (int) $subRes->json('category.id');
        $this->assertDatabaseHas('categories', ['id' => $subCatId, 'parent_id' => $rootCatId, 'position' => 1]);

        // Cannot delete root while sub-category exists
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->deleteJson("/admin/category/delete/{$rootCatId}")
            ->assertStatus(422);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson("/admin/category/priority/{$subCatId}", ['priority' => 9])
            ->assertStatus(200)
            ->assertJson(['ok' => true, 'priority' => 9]);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson("/admin/category/featured/{$subCatId}", ['featured' => true])
            ->assertStatus(200)
            ->assertJson(['ok' => true, 'featured' => true]);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson("/admin/category/status/{$subCatId}", ['status' => false])
            ->assertStatus(200)
            ->assertJson(['ok' => true, 'status' => false]);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->get('/admin/category/export/csv')
            ->assertStatus(200);

        $csvContent = "Name,ModuleId,ParentId,Priority,Status\nImported Spices,{$groceryModId},0,2,active\n";
        $csvFile = UploadedFile::fake()->createWithContent('categories.csv', $csvContent);
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/category/bulk-import', ['file' => $csvFile])
            ->assertStatus(200)
            ->assertJson(['imported' => 1]);

        $this->assertDatabaseHas('categories', ['name' => 'Imported Spices']);

        // Delete sub then root cleanly
        $this->actingAs($this->superAdmin, 'admin')->withSession($this->adminSession)->deleteJson("/admin/category/delete/{$subCatId}")->assertStatus(200);
        $this->actingAs($this->superAdmin, 'admin')->withSession($this->adminSession)->deleteJson("/admin/category/delete/{$rootCatId}")->assertStatus(200);

        // 3. Store Categories, Attributes, Units, Brands, Common Conditions, Medicine Forms
        $store = $this->createStore($groceryModId, 2, 'Potong Pasir Grocer');

        $scRes = $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/store-category/store', [
                'name' => 'Organic Aisle',
                'store_id' => $store->id,
                'module_id' => $groceryModId,
                'priority' => 4,
            ])
            ->assertStatus(201);
        $scId = (int) $scRes->json('storeCategory.id');
        $this->actingAs($this->superAdmin, 'admin')->withSession($this->adminSession)->get('/admin/store-category')->assertStatus(200)->assertSee('Catalog\/StoreCategories');
        $this->actingAs($this->superAdmin, 'admin')->withSession($this->adminSession)->postJson("/admin/store-category/status/{$scId}", ['status' => false])->assertStatus(200);
        $this->actingAs($this->superAdmin, 'admin')->withSession($this->adminSession)->deleteJson("/admin/store-category/delete/{$scId}")->assertStatus(200);

        $attrRes = $this->actingAs($this->superAdmin, 'admin')->withSession($this->adminSession)->postJson('/admin/attribute/store', ['name' => 'Weight'])->assertStatus(201);
        $attrId = (int) $attrRes->json('attribute.id');
        $this->actingAs($this->superAdmin, 'admin')->withSession($this->adminSession)->get('/admin/attribute')->assertStatus(200)->assertSee('Catalog\/Attributes');
        $this->actingAs($this->superAdmin, 'admin')->withSession($this->adminSession)->putJson("/admin/attribute/update/{$attrId}", ['name' => 'Pack Size'])->assertStatus(200);
        $this->actingAs($this->superAdmin, 'admin')->withSession($this->adminSession)->get('/admin/attribute/export/csv')->assertStatus(200);
        $this->actingAs($this->superAdmin, 'admin')->withSession($this->adminSession)->deleteJson("/admin/attribute/delete/{$attrId}")->assertStatus(200);

        $unitRes = $this->actingAs($this->superAdmin, 'admin')->withSession($this->adminSession)->postJson('/admin/unit/store', ['unit' => 'kg'])->assertStatus(201);
        $unitId = (int) $unitRes->json('unit.id');
        $this->actingAs($this->superAdmin, 'admin')->withSession($this->adminSession)->get('/admin/unit')->assertStatus(200)->assertSee('Catalog\/Units');
        $this->actingAs($this->superAdmin, 'admin')->withSession($this->adminSession)->putJson("/admin/unit/update/{$unitId}", ['unit' => 'kilogram'])->assertStatus(200);
        $this->actingAs($this->superAdmin, 'admin')->withSession($this->adminSession)->get('/admin/unit/export/csv')->assertStatus(200);
        $this->actingAs($this->superAdmin, 'admin')->withSession($this->adminSession)->deleteJson("/admin/unit/delete/{$unitId}")->assertStatus(200);

        $brandRes = $this->actingAs($this->superAdmin, 'admin')->withSession($this->adminSession)->postJson('/admin/brand/store', ['name' => 'Dawood Select', 'module_id' => $groceryModId])->assertStatus(201);
        $brandId = (int) $brandRes->json('brand.id');
        $this->actingAs($this->superAdmin, 'admin')->withSession($this->adminSession)->get('/admin/brand')->assertStatus(200)->assertSee('Catalog\/Brands');
        $this->actingAs($this->superAdmin, 'admin')->withSession($this->adminSession)->postJson("/admin/brand/status/{$brandId}", ['status' => false])->assertStatus(200);
        $this->actingAs($this->superAdmin, 'admin')->withSession($this->adminSession)->deleteJson("/admin/brand/delete/{$brandId}")->assertStatus(200);

        $condRes = $this->actingAs($this->superAdmin, 'admin')->withSession($this->adminSession)->postJson('/admin/common-condition/store', ['name' => 'Fever & Pain'])->assertStatus(201);
        $condId = (int) $condRes->json('condition.id');
        $this->actingAs($this->superAdmin, 'admin')->withSession($this->adminSession)->get('/admin/common-condition')->assertStatus(200)->assertSee('Pharmacy\/CommonConditions');
        $this->actingAs($this->superAdmin, 'admin')->withSession($this->adminSession)->postJson("/admin/common-condition/status/{$condId}", ['status' => false])->assertStatus(200);
        $this->actingAs($this->superAdmin, 'admin')->withSession($this->adminSession)->deleteJson("/admin/common-condition/delete/{$condId}")->assertStatus(200);

        $formRes = $this->actingAs($this->superAdmin, 'admin')->withSession($this->adminSession)->postJson('/admin/medicine-form/store', ['name' => 'Tablet'])->assertStatus(201);
        $formId = (int) $formRes->json('form.id');
        $this->actingAs($this->superAdmin, 'admin')->withSession($this->adminSession)->get('/admin/medicine-form')->assertStatus(200)->assertSee('Pharmacy\/MedicineForms');
        $this->actingAs($this->superAdmin, 'admin')->withSession($this->adminSession)->postJson("/admin/medicine-form/status/{$formId}", ['status' => false])->assertStatus(200);
        $this->actingAs($this->superAdmin, 'admin')->withSession($this->adminSession)->deleteJson("/admin/medicine-form/delete/{$formId}")->assertStatus(200);

        // 4. Food Addons & Addon Categories
        $foodModId = (int) Module::query()->where('module_type', 'food')->value('id');
        $foodStore = $this->createStore($foodModId, 2, 'Bidadari Kitchen');

        $acRes = $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/addon/category/store', [
                'name' => 'Sauces',
                'module_id' => $foodModId,
            ])
            ->assertStatus(201);
        $addonCatId = (int) $acRes->json('addonCategory.id');

        $addonRes = $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/addon/store', [
                'name' => 'Extra Sambal',
                'price' => 1.20,
                'store_id' => $foodStore->id,
                'addon_category_id' => $addonCatId,
            ])
            ->assertStatus(201);
        $addonId = (int) $addonRes->json('addon.id');

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->get('/admin/addon')
            ->assertStatus(200)
            ->assertSee('Catalog\/Addons')
            ->assertSee('Extra Sambal')
            ->assertSee('Sauces');

        $this->actingAs($this->superAdmin, 'admin')->withSession($this->adminSession)->get('/admin/addon/export/csv')->assertStatus(200);
        $this->actingAs($this->superAdmin, 'admin')->withSession($this->adminSession)->postJson("/admin/addon/status/{$addonId}", ['status' => false])->assertStatus(200);
        $this->actingAs($this->superAdmin, 'admin')->withSession($this->adminSession)->deleteJson("/admin/addon/category/delete/{$addonCatId}")->assertStatus(200);
        $this->assertDatabaseHas('add_ons', ['id' => $addonId, 'addon_category_id' => null]);
        $this->actingAs($this->superAdmin, 'admin')->withSession($this->adminSession)->deleteJson("/admin/addon/delete/{$addonId}")->assertStatus(200);
    }

    public function test_items_variations_stock_approvals_gallery_reviews_and_bulk_import_export(): void
    {
        $groceryModId = (int) Module::query()->where('module_type', 'grocery')->value('id');
        $pharmacyModId = (int) Module::query()->where('module_type', 'pharmacy')->value('id');
        $store = $this->createStore($groceryModId, 2, 'Toa Payoh Market');
        $cat = Category::query()->create([
            'name' => 'Pantry Staples',
            'parent_id' => 0,
            'position' => 0,
            'module_id' => $groceryModId,
            'status' => true,
        ]);
        $unit = Unit::query()->create(['unit' => 'g']);
        $attrSize = Attribute::query()->create(['name' => 'Size']);
        $attrPack = Attribute::query()->create(['name' => 'Pack']);
        $brand = Brand::query()->create(['name' => 'India Gate', 'module_id' => $groceryModId, 'status' => true]);

        // 1. Cartesian variant combination endpoint
        $comboRes = $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/item/variant-combination', [
                'price' => 10.00,
                'choice_no' => [$attrSize->id, $attrPack->id],
                'choice_options_' . $attrSize->id => ['1kg, 5kg'],
                'choice_options_' . $attrPack->id => ['Pouch, Box'],
            ])
            ->assertStatus(200);

        $this->assertEquals(4, $comboRes->json('length'));
        $names = collect($comboRes->json('rows'))->pluck('name')->all();
        $this->assertEquals(['1kg-Pouch', '1kg-Box', '5kg-Pouch', '5kg-Box'], $names);

        // 2. Food variation generator endpoint
        $foodGenRes = $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/item/food-variation-generate', [
                'options' => [
                    [
                        'name' => 'Portion',
                        'type' => 'single',
                        'min' => 1,
                        'max' => 1,
                        'required' => 'on',
                        'values' => [
                            ['label' => 'Regular', 'optionPrice' => 0],
                            ['label' => 'Large', 'optionPrice' => 3.00],
                        ],
                    ],
                ],
            ])
            ->assertStatus(200);
        $this->assertCount(1, $foodGenRes->json('variations'));

        // Rejects invalid food variation (min > max)
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/item/food-variation-generate', [
                'options' => [
                    [
                        'name' => 'Bad Group',
                        'type' => 'single',
                        'min' => 3,
                        'max' => 1,
                        'values' => [['label' => 'A', 'optionPrice' => 1]],
                    ],
                ],
            ])
            ->assertStatus(422);

        // 3. Create item with variations & discount guard
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/item/store', [
                'name' => 'Invalid Discount Rice',
                'category_id' => $cat->id,
                'store_id' => $store->id,
                'price' => 10,
                'discount' => 10,
                'discount_type' => 'amount',
            ])
            ->assertStatus(422);

        $itemCreate = $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/item/store', [
                'name' => 'Sona Masoori Rice',
                'description' => 'Premium aged South Indian rice',
                'category_id' => $cat->id,
                'store_id' => $store->id,
                'unit_id' => $unit->id,
                'brand_id' => $brand->id,
                'module_id' => $groceryModId,
                'price' => 15.00,
                'discount' => 10,
                'discount_type' => 'percent',
                'current_stock' => 60,
                'choice_no' => [$attrSize->id],
                'choice' => ['Size'],
                'choice_options_' . $attrSize->id => ['1kg,5kg'],
                'price_1kg' => 4.50,
                'stock_1kg' => 25,
                'price_5kg' => 18.90,
                'stock_5kg' => 35,
                'tags' => ['Rice', 'Staple'],
                'meta_title' => 'Buy Sona Masoori Rice',
            ])
            ->assertStatus(201);

        $itemId = (int) $itemCreate->json('item.id');
        $item = Item::query()->findOrFail($itemId);
        $this->assertEquals(2, $item->tags()->count());
        $this->assertDatabaseHas('ecommerce_item_details', ['item_id' => $itemId, 'brand_id' => $brand->id]);
        $this->assertDatabaseHas('item_seo_data', ['item_id' => $itemId, 'title' => 'Buy Sona Masoori Rice']);

        // 4. Stock update via VariationService::updateItemStock + adjustStock delta
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/item/stock-update', [
                'product_id' => $itemId,
                'current_stock' => 80,
                'variations' => [
                    ['type' => '1kg', 'price' => 4.50, 'stock' => 30],
                    ['type' => '5kg', 'price' => 18.90, 'stock' => 50],
                ],
            ])
            ->assertStatus(200);

        $item->refresh();
        $this->assertEquals(80, $item->stock);
        $vars = json_decode((string) $item->variations, true);
        $this->assertEquals(30, $vars[0]['stock']);

        app(VariationService::class)->adjustStock($item, 5, '1kg');
        $item->refresh();
        $this->assertEquals(75, $item->stock);
        $vars = json_decode((string) $item->variations, true);
        $this->assertEquals(25, $vars[0]['stock']);

        // 5. Status & is-new toggles + GET pages
        $this->actingAs($this->superAdmin, 'admin')->withSession($this->adminSession)->postJson("/admin/item/is-new/{$itemId}", ['new_tag' => true])->assertStatus(200)->assertJson(['new_tag' => true]);
        $this->actingAs($this->superAdmin, 'admin')->withSession($this->adminSession)->postJson("/admin/item/status/{$itemId}", ['status' => false])->assertStatus(200)->assertJson(['status' => false]);
        $this->actingAs($this->superAdmin, 'admin')->withSession($this->adminSession)->get('/admin/item/list')->assertStatus(200)->assertSee('Items\/Index');
        $this->actingAs($this->superAdmin, 'admin')->withSession($this->adminSession)->get('/admin/item/add-new')->assertStatus(200)->assertSee('Items\/Form');
        $this->actingAs($this->superAdmin, 'admin')->withSession($this->adminSession)->get("/admin/item/edit/{$itemId}")->assertStatus(200)->assertSee('Items\/Form');
        $this->actingAs($this->superAdmin, 'admin')->withSession($this->adminSession)->get("/admin/item/view/{$itemId}")->assertStatus(200)->assertSee('Items\/Show');

        // Gallery visible for grocery, hidden (404) for pharmacy
        $this->actingAs($this->superAdmin, 'admin')->withSession($this->adminSession)->get("/admin/item/product-gallery?module_id={$groceryModId}")->assertStatus(200)->assertSee('Items\/Gallery');
        $this->actingAs($this->superAdmin, 'admin')->withSession($this->adminSession)->get("/admin/item/product-gallery?module_id={$pharmacyModId}")->assertStatus(404);

        // 6. Reviews & visibility toggle
        $customer = User::query()->create([
            'f_name' => 'Priya',
            'l_name' => 'Nair',
            'phone' => '+6593330001',
            'email' => 'priya@dawoodprovision.com',
            'password' => Hash::make('StrongPass@123'),
            'status' => true,
        ]);
        $review = Review::query()->create([
            'item_id' => $itemId,
            'user_id' => $customer->id,
            'store_id' => $store->id,
            'module_id' => $groceryModId,
            'rating' => 5,
            'comment' => 'Great rice quality!',
            'status' => true,
        ]);
        $this->actingAs($this->superAdmin, 'admin')->withSession($this->adminSession)->get("/admin/item/reviews?module_id={$groceryModId}")->assertStatus(200)->assertSee('Items\/Reviews');
        $this->actingAs($this->superAdmin, 'admin')->withSession($this->adminSession)->postJson("/admin/item/reviews/status/{$review->id}", ['status' => false])->assertStatus(200)->assertJson(['status' => false]);

        // 7. TempProduct diff, approve, and deny workflow
        $tag = Tag::query()->create(['tag' => 'Festive']);
        $nut = Nutrition::query()->create(['nutrition' => 'Carbohydrates']);
        $allergy = Allergy::query()->create(['allergy' => 'None']);

        $tempEdit = TempProduct::query()->create([
            'item_id' => $itemId,
            'name' => 'Sona Masoori Aged Rice 2026',
            'description' => 'Updated festive batch',
            'store_id' => $store->id,
            'module_id' => $groceryModId,
            'category_id' => $cat->id,
            'category_ids' => json_encode([['id' => $cat->id, 'position' => 1]]),
            'unit_id' => $unit->id,
            'price' => 16.50,
            'discount' => 5,
            'discount_type' => 'percent',
            'stock' => 90,
            'status' => true,
            'tag_ids' => json_encode([$tag->id]),
            'nutrition_ids' => json_encode([$nut->id]),
            'allergy_ids' => json_encode([$allergy->id]),
            'is_rejected' => false,
        ]);

        Translation::query()->create([
            'translationable_type' => TempProduct::class,
            'translationable_id' => $tempEdit->id,
            'locale' => 'ta',
            'key' => 'name',
            'value' => 'சோனா மசூரி அரிசி',
        ]);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->get("/admin/item/requested/item/view?module_id={$groceryModId}&id={$tempEdit->id}")
            ->assertStatus(200)
            ->assertSee('Items\/Approvals')
            ->assertSee('Sona Masoori Aged Rice 2026');

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson("/admin/item/approved/{$tempEdit->id}")
            ->assertStatus(200)
            ->assertJson(['ok' => true]);

        $item->refresh();
        $this->assertEquals('Sona Masoori Aged Rice 2026', $item->name);
        $this->assertEquals(16.50, $item->price);
        $this->assertEquals(90, $item->stock);
        $this->assertDatabaseMissing('temp_products', ['id' => $tempEdit->id]);
        $this->assertDatabaseHas('translations', [
            'translationable_type' => Item::class,
            'translationable_id' => $item->id,
            'locale' => 'ta',
        ]);

        // TempProduct deny
        $tempDeny = TempProduct::query()->create([
            'name' => 'Unverified Snack',
            'store_id' => $store->id,
            'module_id' => $groceryModId,
            'category_id' => $cat->id,
            'price' => 5.00,
            'stock' => 10,
            'status' => true,
            'is_rejected' => false,
        ]);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson("/admin/item/deny/{$tempDeny->id}", ['note' => 'Missing nutrition label'])
            ->assertStatus(200)
            ->assertJson(['ok' => true]);

        $this->assertDatabaseHas('temp_products', [
            'id' => $tempDeny->id,
            'is_rejected' => 1,
            'note' => 'Missing nutrition label',
        ]);

        // 8. Bulk import & export
        $this->actingAs($this->superAdmin, 'admin')->withSession($this->adminSession)->get('/admin/item/bulk-import')->assertStatus(200)->assertSee('Items\/BulkImportExport');
        $csv = "Name,CategoryId,StoreId,Price,Stock,Status\nGhee 500ml,{$cat->id},{$store->id},9.50,40,active\n";
        $file = UploadedFile::fake()->createWithContent('items.csv', $csv);
        $this->actingAs($this->superAdmin, 'admin')->withSession($this->adminSession)->postJson('/admin/item/bulk-import', ['file' => $file])->assertStatus(200)->assertJson(['imported' => 1]);
        $this->assertDatabaseHas('items', ['name' => 'Ghee 500ml']);
        $this->actingAs($this->superAdmin, 'admin')->withSession($this->adminSession)->get('/admin/item/export/csv')->assertStatus(200);
    }

    public function test_pharmacy_master_items_sold_outside_zone_guard_store_items_and_stock(): void
    {
        $pharmacyModId = (int) Module::query()->where('module_type', 'pharmacy')->value('id');
        $pharmCat = Category::query()->create([
            'name' => 'Pain Relief',
            'parent_id' => 0,
            'position' => 0,
            'module_id' => $pharmacyModId,
            'status' => true,
        ]);
        $condition = CommonCondition::query()->create(['name' => 'Headache', 'status' => true]);
        $form = MedicineForm::query()->create(['name' => 'Capsule', 'status' => true]);
        $unit = Unit::query()->create(['unit' => 'strip']);

        // Create second zone (Zone 3) so we can test soldOutsideZone()
        Zone::query()->create([
            'id' => 3,
            'name' => 'Singapore East Tampines',
            'display_name' => 'East Zone',
            'coordinates' => json_encode(['type' => 'Polygon', 'coordinates' => [[[103.90, 1.32], [103.97, 1.32], [103.97, 1.38], [103.90, 1.38], [103.90, 1.32]]]]),
            'status' => true,
        ]);

        $storeZone2 = $this->createStore($pharmacyModId, 2, 'Potong Pasir Pharmacy');
        $storeZone3 = $this->createStore($pharmacyModId, 3, 'Tampines Pharmacy');

        // 1. Create master medicine via admin
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->get("/admin/pharmacy-item/list?module_id={$pharmacyModId}")
            ->assertStatus(200)
            ->assertSee('Pharmacy\/MasterItems');

        $masterRes = $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson("/admin/pharmacy-item/store?module_id={$pharmacyModId}", [
                'name' => 'Paracetamol 500mg',
                'short_description' => 'Fast fever & pain relief',
                'category_id' => $pharmCat->id,
                'unit_id' => $unit->id,
                'price' => 4.20,
                'strength' => '500mg',
                'common_condition_id' => $condition->id,
                'medicine_form_id' => $form->id,
                'manufacturer' => 'GSK Singapore',
                'generic_name' => 'Acetaminophen',
                'is_basic' => true,
                'is_prescription_required' => false,
            ])
            ->assertStatus(201);

        $masterId = (int) $masterRes->json('item.id');
        $this->assertDatabaseHas('items', ['id' => $masterId, 'store_id' => null, 'is_approved' => 1]);
        $this->assertDatabaseHas('pharmacy_item_details', ['item_id' => $masterId, 'strength' => '500mg', 'manufacturer' => 'GSK Singapore']);

        // 2. Search alternatives
        $altSearch = $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->getJson("/admin/pharmacy-item/search-alternatives?module_id={$pharmacyModId}&search=Paracetamol")
            ->assertStatus(200);
        $this->assertCount(1, $altSearch->json('items'));

        // 3. Save store item & update stock
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->get("/admin/pharmacy-item/store-items?module_id={$pharmacyModId}")
            ->assertStatus(200)
            ->assertSee('Pharmacy\/StoreItems');

        $siRes = $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson("/admin/pharmacy-item/store-item/save?module_id={$pharmacyModId}", [
                'item_id' => $masterId,
                'store_id' => $storeZone2->id,
                'price' => 4.50,
                'discount' => 0,
                'discount_type' => 'percent',
                'stock' => 12,
                'variations' => [['type' => '10Tabs', 'price' => 4.50, 'stock' => 12]],
            ])
            ->assertStatus(201);

        $storeItemId = (int) $siRes->json('storeItem.id');

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->get("/admin/pharmacy-item/stock?module_id={$pharmacyModId}")
            ->assertStatus(200)
            ->assertSee('Pharmacy\/Stock');

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson("/admin/pharmacy-item/stock/update?module_id={$pharmacyModId}", [
                'store_item_id' => $storeItemId,
                'stock' => 45,
                'variation_stock' => ['10Tabs' => 45],
            ])
            ->assertStatus(200)
            ->assertJson(['ok' => true]);

        $this->assertDatabaseHas('pharmacy_store_items', ['id' => $storeItemId, 'stock' => 45]);

        // 4. Pharmacy Approval + soldOutsideZone() guard!
        $pendingMed = Item::query()->create([
            'name' => 'Amoxicillin 250mg',
            'category_id' => $pharmCat->id,
            'top_category_id' => $pharmCat->id,
            'module_id' => $pharmacyModId,
            'store_id' => null,
            'price' => 8.90,
            'status' => true,
            'is_approved' => false,
        ]);
        PharmacyItemDetails::query()->create([
            'item_id' => $pendingMed->id,
            'strength' => '250mg',
            'is_prescription_required' => true,
            'is_rejected' => false,
        ]);
        // Sold in BOTH Zone 2 and Zone 3
        PharmacyStoreItem::query()->create([
            'item_id' => $pendingMed->id,
            'store_id' => $storeZone2->id,
            'price' => 8.90,
            'stock' => 20,
        ]);
        PharmacyStoreItem::query()->create([
            'item_id' => $pendingMed->id,
            'store_id' => $storeZone3->id,
            'price' => 9.10,
            'stock' => 15,
        ]);

        // Zone 2 scoped admin (with item permission)
        $itemRole = AdminRole::query()->create([
            'name' => 'Catalog Manager',
            'modules' => json_encode(['dashboard', 'item', 'category', 'addon']),
            'status' => 1,
        ]);
        $zone2Admin = Admin::query()->where('role_id', '>', 1)->firstOrFail();
        $zone2Admin->role_id = $itemRole->id;
        $zone2Admin->zone_id = 2;
        $zone2Admin->login_remember_token = Str::random(60);
        $zone2Admin->save();
        $zone2Session = ['login_remember_token' => $zone2Admin->login_remember_token];

        $this->assertTrue(app(PharmacyItemService::class)->soldOutsideZone($pendingMed, $zone2Admin));
        $this->assertFalse(app(PharmacyItemService::class)->soldOutsideZone($pendingMed, $this->superAdmin));

        // Zone 2 admin is BLOCKED with 403 when approving or updating medicine sold in Zone 3
        $this->actingAs($zone2Admin, 'admin')
            ->withSession($zone2Session)
            ->postJson("/admin/pharmacy-item/approve/{$pendingMed->id}?module_id={$pharmacyModId}")
            ->assertStatus(403);

        $this->actingAs($zone2Admin, 'admin')
            ->withSession($zone2Session)
            ->putJson("/admin/pharmacy-item/update/{$pendingMed->id}?module_id={$pharmacyModId}", [
                'name' => 'Tampered Name',
            ])
            ->assertStatus(403);

        // Super admin (all zones: zone_id = null) CAN approve
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->get("/admin/pharmacy-item/requests?module_id={$pharmacyModId}")
            ->assertStatus(200)
            ->assertSee('Pharmacy\/Approvals');

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson("/admin/pharmacy-item/approve/{$pendingMed->id}?module_id={$pharmacyModId}")
            ->assertStatus(200)
            ->assertJson(['ok' => true]);

        $this->assertDatabaseHas('items', ['id' => $pendingMed->id, 'is_approved' => 1]);
    }

    public function test_ai_autofill_9_endpoints_offline_and_openai_http_and_rbac(): void
    {
        $groceryModId = (int) Module::query()->where('module_type', 'grocery')->value('id');
        Category::query()->create([
            'name' => 'Dairy & Eggs',
            'parent_id' => 0,
            'position' => 0,
            'module_id' => $groceryModId,
            'status' => true,
        ]);

        // Ensure no API key so offline synthesizer runs cleanly
        config(['openai.api_key' => null]);

        // 1. title-auto-fill
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->getJson('/admin/product/title-auto-fill?name=Fresh+Milk&module_type=grocery')
            ->assertStatus(200)
            ->assertJsonStructure(['data' => ['title']]);

        // 2. description-auto-fill
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->getJson('/admin/product/description-auto-fill?name=Fresh+Milk&module_type=grocery')
            ->assertStatus(200)
            ->assertJsonStructure(['data' => ['description']]);

        // 3. general-setup-auto-fill
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->getJson('/admin/product/general-setup-auto-fill?name=Fresh+Milk&description=Farm+dairy+milk&module_type=grocery')
            ->assertStatus(200)
            ->assertJsonStructure(['data' => ['category_id', 'category_name', 'product_type', 'search_tags']]);

        // 4. price-others-auto-fill
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->getJson('/admin/product/price-others-auto-fill?name=Fresh+Milk')
            ->assertStatus(200)
            ->assertJsonStructure(['data' => ['unit_price', 'minimum_order_quantity', 'discount_amount', 'current_stock']]);

        // 5. seo-section-auto-fill
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->getJson('/admin/product/seo-section-auto-fill?name=Fresh+Milk&description=Pasteurized+milk')
            ->assertStatus(200)
            ->assertJsonStructure(['data' => ['meta_title', 'meta_description', 'meta_index']]);

        // 6. generate-other-variation-data
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->getJson('/admin/product/generate-other-variation-data?name=Biryani&description=Spiced+rice&module_type=food')
            ->assertStatus(200)
            ->assertJsonPath('status', 'success')
            ->assertJsonStructure(['data']);

        // 7. variation-setup-auto-fill
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->getJson('/admin/product/variation-setup-auto-fill?name=Fresh+Milk&description=Farm+dairy')
            ->assertStatus(200)
            ->assertJsonPath('status', 'success')
            ->assertJsonStructure(['data' => ['attributes', 'choice_options', 'variations']]);

        // 8. analyze-image-auto-fill
        $img = UploadedFile::fake()->image('organic_basmati_rice.png', 100, 100);
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/product/analyze-image-auto-fill', ['image' => $img])
            ->assertStatus(200)
            ->assertJsonStructure(['data' => ['title']]);

        // 9. generate-title-suggestions
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/product/generate-title-suggestions', ['keywords' => 'basmati, aged, organic'])
            ->assertStatus(200)
            ->assertJsonStructure(['data' => ['titles']]);

        // Verify OpenAI Http::fake() integration when API key is configured
        config(['openai.api_key' => 'sk-test-key']);
        Http::fake([
            'https://api.openai.com/v1/chat/completions' => Http::response([
                'choices' => [
                    ['message' => ['content' => 'Dawood Royal Aged Basmati 5kg']],
                ],
            ], 200),
        ]);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->getJson('/admin/product/title-auto-fill?name=Basmati&module_type=grocery')
            ->assertStatus(200)
            ->assertJsonPath('data.title', 'Dawood Royal Aged Basmati 5kg');

        // Verify quota gating when vendor store request exceeds section_wise_ai_limit
        $store = $this->createStore($groceryModId, 2, 'AI Metered Store');
        BusinessSetting::query()->updateOrCreate(['key' => 'section_wise_ai_limit'], ['value' => '1']);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->getJson("/admin/product/title-auto-fill?name=Coffee&requestType=vendor&store_id={$store->id}")
            ->assertStatus(200);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->getJson("/admin/product/title-auto-fill?name=Tea&requestType=vendor&store_id={$store->id}")
            ->assertStatus(403);

        // RBAC check: dashboard-only employee cannot access catalog, addon, item, pharmacy, or AI routes
        $dashRole = AdminRole::query()->create([
            'name' => 'Dashboard Only',
            'modules' => json_encode(['dashboard']),
            'status' => 1,
        ]);
        $emp = Admin::query()->where('role_id', '>', 1)->firstOrFail();
        $emp->role_id = $dashRole->id;
        $emp->login_remember_token = Str::random(60);
        $emp->save();
        $empSession = ['login_remember_token' => $emp->login_remember_token];

        foreach ([
            '/admin/business-settings/module',
            '/admin/category/add',
            '/admin/store-category',
            '/admin/attribute',
            '/admin/unit',
            '/admin/brand',
            '/admin/common-condition',
            '/admin/medicine-form',
            '/admin/addon',
            '/admin/item/list',
            '/admin/pharmacy-item/list',
            '/admin/product/title-auto-fill?name=Test',
        ] as $url) {
            $this->actingAs($emp, 'admin')->withSession($empSession)->getJson($url)->assertStatus(403);
        }
    }

    private function createStore(int $moduleId, int $zoneId, string $name): Store
    {
        $suffix = Str::lower(Str::random(6));
        $vendor = Vendor::query()->create([
            'f_name' => 'Vendor',
            'l_name' => $suffix,
            'phone' => '+6599' . random_int(100000, 999999),
            'email' => "vendor.{$suffix}@dawoodprovision.com",
            'password' => Hash::make('StrongPass@123'),
            'status' => true,
            'approval_status' => Vendor::APPROVAL_APPROVED,
            'zone_id' => $zoneId,
        ]);

        return Store::query()->create([
            'name' => $name,
            'phone' => '+6568' . random_int(100000, 999999),
            'email' => "store.{$suffix}@dawoodprovision.com",
            'vendor_id' => $vendor->id,
            'zone_id' => $zoneId,
            'module_id' => $moduleId,
            'status' => true,
            'active' => true,
            'approval_status' => 'approved',
            'slug' => Str::slug($name) . '-' . $suffix,
        ]);
    }
}
