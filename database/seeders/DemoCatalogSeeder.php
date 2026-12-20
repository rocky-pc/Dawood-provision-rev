<?php

namespace Database\Seeders;

use App\Models\AdminWallet;
use App\Models\Area;
use App\Models\Attribute;
use App\Models\Brand;
use App\Models\Category;
use App\Models\DeliveryMan;
use App\Models\DeliveryManWallet;
use App\Models\Item;
use App\Models\Module;
use App\Models\Order;
use App\Models\OrderDetail;
use App\Models\OrderTransaction;
use App\Models\Store;
use App\Models\StoreConfig;
use App\Models\StoreWallet;
use App\Models\Unit;
use App\Models\User;
use App\Models\Vendor;
use App\Models\VendorConfig;
use App\Models\ZipCode;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

class DemoCatalogSeeder extends Seeder
{
    public function run(): void
    {
        $now = now();
        $potongPasirAreaId = Area::query()->where('zone_id', 2)->where('name', 'Potong Pasir')->value('id');
        $toaPayohAreaId = Area::query()->where('zone_id', 2)->where('name', 'Toa Payoh')->value('id');
        $zip35Id = ZipCode::query()->where('zone_id', 2)->where('zip_code', '35')->value('id');
        $zip31Id = ZipCode::query()->where('zone_id', 2)->where('zip_code', '31')->value('id');

        // 1. Vendors (2 approved vendors in Zone 2)
        $vendors = [
            [
                'id' => 1,
                'f_name' => 'Karthik',
                'l_name' => 'Sundaram',
                'phone' => '+6591110001',
                'email' => 'vendor1@dawoodprovision.com',
                'address' => '137 Potong Pasir Avenue 3, #01-146, Singapore 350137',
                'latitude' => '1.3318',
                'longitude' => '103.8673',
            ],
            [
                'id' => 2,
                'f_name' => 'Meenakshi',
                'l_name' => 'Rajan',
                'phone' => '+6591110002',
                'email' => 'vendor2@dawoodprovision.com',
                'address' => '190 Lorong 6 Toa Payoh, #01-512, Singapore 310190',
                'latitude' => '1.3326',
                'longitude' => '103.8485',
            ],
        ];

        foreach ($vendors as $v) {
            Vendor::query()->updateOrCreate(
                ['id' => $v['id']],
                [
                    'f_name' => $v['f_name'],
                    'l_name' => $v['l_name'],
                    'phone' => $v['phone'],
                    'email' => $v['email'],
                    'email_verified_at' => $now,
                    'password' => Hash::make('Vendor@12345'),
                    'status' => true,
                    'approval_status' => Vendor::APPROVAL_APPROVED,
                    'zone_id' => 2,
                    'address' => $v['address'],
                    'latitude' => $v['latitude'],
                    'longitude' => $v['longitude'],
                ]
            );

            VendorConfig::query()->updateOrCreate(
                ['vendor_id' => $v['id']],
                [
                    'website_builder_status' => false,
                    'store_specific_hours' => false,
                    'item_section' => true,
                    'reviews_section' => true,
                    'pos_system' => true,
                    'self_delivery_system' => false,
                    'can_edit_order' => true,
                ]
            );
        }

        // 2. Stores: 1st Store & 2nd Store in Zone 2, Grocery Module 1
        $stores = [
            [
                'id' => 1,
                'vendor_id' => 1,
                'name' => '1st Store',
                'slug' => '1st-store',
                'phone' => '+6562801101',
                'email' => 'store1@dawoodprovision.com',
                'latitude' => '1.3318',
                'longitude' => '103.8673',
                'address' => '137 Potong Pasir Avenue 3, #01-146, Singapore 350137',
                'area_id' => $potongPasirAreaId,
                'zip_code_id' => $zip35Id,
                'earning' => 27.72,
            ],
            [
                'id' => 2,
                'vendor_id' => 2,
                'name' => '2nd Store',
                'slug' => '2nd-store',
                'phone' => '+6562801102',
                'email' => 'store2@dawoodprovision.com',
                'latitude' => '1.3326',
                'longitude' => '103.8485',
                'address' => '190 Lorong 6 Toa Payoh, #01-512, Singapore 310190',
                'area_id' => $toaPayohAreaId,
                'zip_code_id' => $zip31Id,
                'earning' => 0.00,
            ],
        ];

        foreach ($stores as $s) {
            Store::query()->updateOrCreate(
                ['id' => $s['id']],
                [
                    'name' => $s['name'],
                    'slug' => $s['slug'],
                    'phone' => $s['phone'],
                    'email' => $s['email'],
                    'latitude' => $s['latitude'],
                    'longitude' => $s['longitude'],
                    'address' => $s['address'],
                    'minimum_order' => 10.00,
                    'comission' => 10.00,
                    'schedule_order' => true,
                    'status' => true,
                    'vendor_id' => $s['vendor_id'],
                    'free_delivery' => false,
                    'delivery' => true,
                    'take_away' => true,
                    'item_section' => true,
                    'tax' => 9.00,
                    'zone_id' => 2,
                    'reviews_section' => true,
                    'active' => true,
                    'off_day' => ' ',
                    'self_delivery_system' => false,
                    'pos_system' => true,
                    'minimum_shipping_charge' => 3.00,
                    'delivery_time' => '30-45',
                    'veg' => true,
                    'non_veg' => true,
                    'module_id' => 1,
                    'per_km_shipping_charge' => 1.20,
                    'maximum_shipping_charge' => 15.00,
                    'store_business_model' => 'commission',
                    'area_id' => $s['area_id'],
                    'zip_code_id' => $s['zip_code_id'],
                    'approval_status' => 'approved',
                    'approved_at' => $now,
                    'follows_vendor_schedule' => true,
                ]
            );

            StoreConfig::query()->updateOrCreate(
                ['store_id' => $s['id']],
                [
                    'halal_tag_status' => true,
                    'extra_packaging_status' => false,
                    'minimum_stock_for_warning' => 5,
                    'show_low_stock_count' => true,
                    'verified_seller' => true,
                    'can_edit_order' => true,
                    'repeat_order' => true,
                ]
            );

            StoreWallet::query()->updateOrCreate(
                ['vendor_id' => $s['vendor_id']],
                [
                    'total_earning' => $s['earning'],
                    'total_withdrawn' => 0.00,
                    'pending_withdraw' => 0.00,
                    'collected_cash' => 0.00,
                ]
            );
        }

        Module::query()->whereKey(1)->update(['stores_count' => 2]);

        // 3. Categories & Subcategories (Grocery module_id = 1)
        $parentCategories = [
            ['id' => 1, 'name' => 'Rice & Grains', 'slug' => 'rice-and-grains', 'priority' => 4, 'featured' => true],
            ['id' => 2, 'name' => 'Spices & Masalas', 'slug' => 'spices-and-masalas', 'priority' => 3, 'featured' => true],
            ['id' => 3, 'name' => 'Cooking Oils & Ghee', 'slug' => 'cooking-oils-and-ghee', 'priority' => 2, 'featured' => false],
            ['id' => 4, 'name' => 'Pulses & Lentils', 'slug' => 'pulses-and-lentils', 'priority' => 1, 'featured' => false],
        ];

        foreach ($parentCategories as $cat) {
            Category::query()->updateOrCreate(
                ['id' => $cat['id']],
                [
                    'name' => $cat['name'],
                    'image' => 'def.png',
                    'parent_id' => 0,
                    'position' => 0,
                    'status' => true,
                    'priority' => $cat['priority'],
                    'module_id' => 1,
                    'slug' => $cat['slug'],
                    'featured' => $cat['featured'],
                ]
            );
        }

        $subCategories = [
            ['id' => 5, 'parent_id' => 1, 'name' => 'Ponni & Basmati Rice', 'slug' => 'ponni-and-basmati-rice'],
            ['id' => 6, 'parent_id' => 2, 'name' => 'Ground Spices & Curry Powder', 'slug' => 'ground-spices-and-curry-powder'],
            ['id' => 7, 'parent_id' => 3, 'name' => 'Gingelly & Cow Ghee', 'slug' => 'gingelly-and-cow-ghee'],
            ['id' => 8, 'parent_id' => 4, 'name' => 'Toor & Urad Dal', 'slug' => 'toor-and-urad-dal'],
        ];

        foreach ($subCategories as $sub) {
            Category::query()->updateOrCreate(
                ['id' => $sub['id']],
                [
                    'name' => $sub['name'],
                    'image' => 'def.png',
                    'parent_id' => $sub['parent_id'],
                    'position' => 1,
                    'status' => true,
                    'priority' => 0,
                    'module_id' => 1,
                    'slug' => $sub['slug'],
                    'featured' => false,
                ]
            );
        }

        // 4. Units, Attributes, Brands
        $units = [
            1 => 'kg',
            2 => 'g',
            3 => 'L',
            4 => 'ml',
            5 => 'pkt',
        ];
        foreach ($units as $id => $unitName) {
            Unit::query()->updateOrCreate(['id' => $id], ['unit' => $unitName]);
        }

        $attributes = [
            1 => 'Pack Size',
            2 => 'Origin',
        ];
        foreach ($attributes as $id => $attrName) {
            Attribute::query()->updateOrCreate(['id' => $id], ['name' => $attrName]);
        }

        $brands = [
            ['id' => 1, 'name' => 'Dawood Harvest', 'slug' => 'dawood-harvest'],
            ['id' => 2, 'name' => 'Aachi', 'slug' => 'aachi'],
            ['id' => 3, 'name' => 'Idhayam', 'slug' => 'idhayam'],
            ['id' => 4, 'name' => 'Udhaiyam', 'slug' => 'udhaiyam'],
        ];
        foreach ($brands as $brand) {
            Brand::query()->updateOrCreate(
                ['id' => $brand['id']],
                [
                    'name' => $brand['name'],
                    'slug' => $brand['slug'],
                    'image' => 'def.png',
                    'status' => true,
                    'module_id' => 1,
                ]
            );
        }

        // 5. 12 Grocery Items across 1st Store (6) & 2nd Store (6)
        $itemsData = [
            ['id' => 1, 'store_id' => 1, 'cat' => 5, 'top_cat' => 1, 'unit_id' => 1, 'name' => 'Dawood Harvest Ponni Boiled Rice 5kg', 'price' => 14.50, 'discount' => 0.50, 'stock' => 60],
            ['id' => 2, 'store_id' => 1, 'cat' => 5, 'top_cat' => 1, 'unit_id' => 1, 'name' => 'Seeraga Samba Fragrant Rice 2kg', 'price' => 9.80, 'discount' => 0.00, 'stock' => 45],
            ['id' => 3, 'store_id' => 1, 'cat' => 6, 'top_cat' => 2, 'unit_id' => 2, 'name' => 'Aachi Sambar Masala Powder 200g', 'price' => 2.60, 'discount' => 0.00, 'stock' => 120],
            ['id' => 4, 'store_id' => 1, 'cat' => 6, 'top_cat' => 2, 'unit_id' => 2, 'name' => 'Salem Turmeric Powder 250g', 'price' => 3.20, 'discount' => 0.20, 'stock' => 85],
            ['id' => 5, 'store_id' => 1, 'cat' => 7, 'top_cat' => 3, 'unit_id' => 3, 'name' => 'Idhayam Gingelly Sesame Oil 1L', 'price' => 8.90, 'discount' => 0.00, 'stock' => 50],
            ['id' => 6, 'store_id' => 1, 'cat' => 8, 'top_cat' => 4, 'unit_id' => 1, 'name' => 'Udhaiyam Toor Dal 1kg', 'price' => 4.40, 'discount' => 0.00, 'stock' => 70],
            ['id' => 7, 'store_id' => 2, 'cat' => 5, 'top_cat' => 1, 'unit_id' => 1, 'name' => 'Aged Basmati Royal Rice 5kg', 'price' => 18.90, 'discount' => 1.00, 'stock' => 40],
            ['id' => 8, 'store_id' => 2, 'cat' => 5, 'top_cat' => 1, 'unit_id' => 1, 'name' => 'Idli Parboiled Rice 2kg', 'price' => 5.60, 'discount' => 0.00, 'stock' => 65],
            ['id' => 9, 'store_id' => 2, 'cat' => 6, 'top_cat' => 2, 'unit_id' => 2, 'name' => 'Madras Curry Powder 500g', 'price' => 4.80, 'discount' => 0.00, 'stock' => 90],
            ['id' => 10, 'store_id' => 2, 'cat' => 6, 'top_cat' => 2, 'unit_id' => 2, 'name' => 'Tellicherry Black Peppercorns 200g', 'price' => 5.50, 'discount' => 0.50, 'stock' => 55],
            ['id' => 11, 'store_id' => 2, 'cat' => 7, 'top_cat' => 3, 'unit_id' => 4, 'name' => 'Pure Agmark Cow Ghee 500ml', 'price' => 11.20, 'discount' => 0.00, 'stock' => 35],
            ['id' => 12, 'store_id' => 2, 'cat' => 8, 'top_cat' => 4, 'unit_id' => 1, 'name' => 'Udhaiyam Whole White Urad Dal 1kg', 'price' => 4.90, 'discount' => 0.00, 'stock' => 75],
        ];

        foreach ($itemsData as $it) {
            $slug = strtolower(preg_replace('/[^a-zA-Z0-9]+/', '-', $it['name']));
            $catIdsJson = json_encode([
                ['id' => (string) $it['top_cat'], 'position' => 1],
                ['id' => (string) $it['cat'], 'position' => 2],
            ]);

            Item::query()->updateOrCreate(
                ['id' => $it['id']],
                [
                    'name' => $it['name'],
                    'description' => $it['name'] . ' — Authentic Singapore Tamil Nadu grocery selection.',
                    'short_description' => 'Fresh stock from Dawood Provision Zone 2 partner store.',
                    'image' => 'def.png',
                    'category_id' => $it['cat'],
                    'category_ids' => $catIdsJson,
                    'variations' => '[]',
                    'add_ons' => '[]',
                    'attributes' => '[]',
                    'choice_options' => '[]',
                    'price' => $it['price'],
                    'tax' => 9.00,
                    'tax_type' => 'percent',
                    'discount' => $it['discount'],
                    'discount_type' => 'amount',
                    'veg' => true,
                    'status' => true,
                    'store_id' => $it['store_id'],
                    'order_count' => 0,
                    'avg_rating' => 5.0,
                    'rating_count' => 1,
                    'module_id' => 1,
                    'stock' => $it['stock'],
                    'unit_id' => $it['unit_id'],
                    'images' => ['def.png'],
                    'food_variations' => '[]',
                    'slug' => trim($slug, '-'),
                    'recommended' => $it['id'] <= 4,
                    'new_tag' => $it['id'] >= 9,
                    'organic' => false,
                    'maximum_cart_quantity' => 10,
                    'is_approved' => true,
                    'is_halal' => true,
                    'top_category_id' => $it['top_cat'],
                    'zone_id' => 2,
                ]
            );
        }

        // 6. 2 Deliverymen (active=1 online in Zone 2)
        $deliverymen = [
            [
                'id' => 1,
                'f_name' => 'Arjun',
                'l_name' => 'Menon',
                'phone' => '+6592220001',
                'email' => 'dm1@dawoodprovision.com',
                'identity_number' => 'S8812345A',
                'area_id' => $potongPasirAreaId,
                'zip_code_id' => $zip35Id,
                'current_orders' => 1,
                'order_count' => 2,
                'assigned_order_count' => 2,
                'earning_total' => 4.20,
            ],
            [
                'id' => 2,
                'f_name' => 'Firdaus',
                'l_name' => 'Rahman',
                'phone' => '+6592220002',
                'email' => 'dm2@dawoodprovision.com',
                'identity_number' => 'S9054321B',
                'area_id' => $toaPayohAreaId,
                'zip_code_id' => $zip31Id,
                'current_orders' => 0,
                'order_count' => 0,
                'assigned_order_count' => 0,
                'earning_total' => 0.00,
            ],
        ];

        foreach ($deliverymen as $dm) {
            DeliveryMan::query()->updateOrCreate(
                ['id' => $dm['id']],
                [
                    'f_name' => $dm['f_name'],
                    'l_name' => $dm['l_name'],
                    'phone' => $dm['phone'],
                    'email' => $dm['email'],
                    'identity_number' => $dm['identity_number'],
                    'identity_type' => 'nric',
                    'identity_image' => '["def.png"]',
                    'image' => 'def.png',
                    'password' => Hash::make('Delivery@12345'),
                    'zone_id' => 2,
                    'status' => true,
                    'active' => true,
                    'earning' => true,
                    'current_orders' => $dm['current_orders'],
                    'type' => 'zone_wise',
                    'store_id' => null,
                    'vendor_id' => null,
                    'application_status' => 'approved',
                    'order_count' => $dm['order_count'],
                    'assigned_order_count' => $dm['assigned_order_count'],
                    'is_delivery' => true,
                    'is_ride' => false,
                    'area_id' => $dm['area_id'],
                    'zip_code_id' => $dm['zip_code_id'],
                ]
            );

            DeliveryManWallet::query()->updateOrCreate(
                ['delivery_man_id' => $dm['id']],
                [
                    'collected_cash' => 0.00,
                    'total_earning' => $dm['earning_total'],
                    'total_withdrawn' => 0.00,
                    'pending_withdraw' => 0.00,
                ]
            );
        }

        // 7. 2 Customers
        $customers = [
            [
                'id' => 1,
                'f_name' => 'Priya',
                'l_name' => 'Narayanan',
                'phone' => '+6593330001',
                'email' => 'customer1@dawoodprovision.com',
                'ref_code' => 'DP000001',
                'order_count' => 3,
            ],
            [
                'id' => 2,
                'f_name' => 'Daniel',
                'l_name' => 'Tan',
                'phone' => '+6593330002',
                'email' => 'customer2@dawoodprovision.com',
                'ref_code' => 'DP000002',
                'order_count' => 2,
            ],
        ];

        foreach ($customers as $c) {
            User::query()->updateOrCreate(
                ['id' => $c['id']],
                [
                    'tenant_id' => 0,
                    'sub_tenant_id' => 0,
                    'f_name' => $c['f_name'],
                    'l_name' => $c['l_name'],
                    'phone' => $c['phone'],
                    'email' => $c['email'],
                    'image' => 'def.png',
                    'is_phone_verified' => true,
                    'is_email_verified' => true,
                    'email_verified_at' => $now,
                    'password' => Hash::make('Customer@12345'),
                    'status' => true,
                    'pro_status' => false,
                    'order_count' => $c['order_count'],
                    'login_medium' => 'manual',
                    'zone_id' => 2,
                    'wallet_balance' => 50.00,
                    'loyalty_point' => 100.00,
                    'ref_code' => $c['ref_code'],
                    'current_language_key' => 'en',
                ]
            );
        }

        // 8. 5 Sample Orders across pending, confirmed, processing, picked_up, delivered
        $sgAddress1 = json_encode([
            'contact_person_name' => 'Priya Narayanan',
            'contact_person_number' => '+6593330001',
            'address_type' => 'Home',
            'address' => '137 Potong Pasir Avenue 3, #04-142, Singapore 350137',
            'latitude' => '1.3318',
            'longitude' => '103.8673',
        ]);
        $sgAddress2 = json_encode([
            'contact_person_name' => 'Daniel Tan',
            'contact_person_number' => '+6593330002',
            'address_type' => 'Office',
            'address' => '190 Lorong 6 Toa Payoh, #03-510, Singapore 310190',
            'latitude' => '1.3326',
            'longitude' => '103.8485',
        ]);

        $ordersSpec = [
            [
                'id' => 100001,
                'display_id' => '100001',
                'user_id' => 1,
                'store_id' => 1,
                'vendor_id' => 1,
                'delivery_man_id' => null,
                'order_status' => 'pending',
                'payment_status' => 'unpaid',
                'payment_method' => 'cash_on_delivery',
                'item_id' => 1,
                'qty' => 2,
                'delivery_charge' => 3.50,
                'distance' => 1.800,
                'address' => $sgAddress1,
                'area_id' => $potongPasirAreaId,
                'zip_code_id' => $zip35Id,
            ],
            [
                'id' => 100002,
                'display_id' => '100002',
                'user_id' => 2,
                'store_id' => 2,
                'vendor_id' => 2,
                'delivery_man_id' => null,
                'order_status' => 'confirmed',
                'payment_status' => 'paid',
                'payment_method' => 'digital_payment',
                'item_id' => 7,
                'qty' => 1,
                'delivery_charge' => 4.20,
                'distance' => 3.500,
                'address' => $sgAddress2,
                'area_id' => $toaPayohAreaId,
                'zip_code_id' => $zip31Id,
            ],
            [
                'id' => 100003,
                'display_id' => '100003',
                'user_id' => 1,
                'store_id' => 1,
                'vendor_id' => 1,
                'delivery_man_id' => 2,
                'order_status' => 'processing',
                'payment_status' => 'paid',
                'payment_method' => 'wallet',
                'item_id' => 5,
                'qty' => 2,
                'delivery_charge' => 3.60,
                'distance' => 2.500,
                'address' => $sgAddress1,
                'area_id' => $potongPasirAreaId,
                'zip_code_id' => $zip35Id,
            ],
            [
                'id' => 100004,
                'display_id' => '100004',
                'user_id' => 2,
                'store_id' => 2,
                'vendor_id' => 2,
                'delivery_man_id' => 1,
                'order_status' => 'picked_up',
                'payment_status' => 'unpaid',
                'payment_method' => 'cash_on_delivery',
                'item_id' => 11,
                'qty' => 2,
                'delivery_charge' => 4.80,
                'distance' => 4.000,
                'address' => $sgAddress2,
                'area_id' => $toaPayohAreaId,
                'zip_code_id' => $zip31Id,
            ],
            [
                'id' => 100005,
                'display_id' => '100005',
                'user_id' => 1,
                'store_id' => 1,
                'vendor_id' => 1,
                'delivery_man_id' => 1,
                'order_status' => 'delivered',
                'payment_status' => 'paid',
                'payment_method' => 'digital_payment',
                'item_id' => 1,
                'qty' => 2,
                'delivery_charge' => 4.20,
                'distance' => 3.200,
                'address' => $sgAddress1,
                'area_id' => $potongPasirAreaId,
                'zip_code_id' => $zip35Id,
            ],
        ];

        $itemsById = Item::query()->get()->keyBy('id');

        foreach ($ordersSpec as $spec) {
            $item = $itemsById->get($spec['item_id']);
            $unitPrice = (float) $item->price;
            $unitDiscount = (float) $item->discount;
            $subtotal = ($unitPrice - $unitDiscount) * $spec['qty'];
            $taxAmount = round($subtotal * 0.09, 2);
            $orderAmount = round($subtotal + $taxAmount + $spec['delivery_charge'], 2);

            Order::query()->updateOrCreate(
                ['id' => $spec['id']],
                [
                    'display_id' => $spec['display_id'],
                    'user_id' => $spec['user_id'],
                    'order_amount' => $orderAmount,
                    'coupon_discount_amount' => 0.00,
                    'payment_status' => $spec['payment_status'],
                    'order_status' => $spec['order_status'],
                    'total_tax_amount' => $taxAmount,
                    'payment_method' => $spec['payment_method'],
                    'delivery_man_id' => $spec['delivery_man_id'],
                    'order_type' => 'delivery',
                    'checked' => true,
                    'store_id' => $spec['store_id'],
                    'delivery_charge' => $spec['delivery_charge'],
                    'delivery_type' => 'standard',
                    'delivery_type_charge' => 0.00,
                    'schedule_at' => $now,
                    'otp' => '4589',
                    'pending' => $now->copy()->subMinutes(45),
                    'confirmed' => in_array($spec['order_status'], ['confirmed', 'processing', 'picked_up', 'delivered'], true) ? $now->copy()->subMinutes(40) : null,
                    'processing' => in_array($spec['order_status'], ['processing', 'picked_up', 'delivered'], true) ? $now->copy()->subMinutes(30) : null,
                    'handover' => in_array($spec['order_status'], ['picked_up', 'delivered'], true) ? $now->copy()->subMinutes(20) : null,
                    'picked_up' => in_array($spec['order_status'], ['picked_up', 'delivered'], true) ? $now->copy()->subMinutes(15) : null,
                    'delivered' => $spec['order_status'] === 'delivered' ? $now->copy()->subMinutes(2) : null,
                    'delivery_address' => $spec['address'],
                    'scheduled' => false,
                    'store_discount_amount' => $unitDiscount * $spec['qty'],
                    'original_delivery_charge' => $spec['delivery_charge'],
                    'delivery_time' => '30-45',
                    'zone_id' => 2,
                    'module_id' => 1,
                    'distance' => $spec['distance'],
                    'tax_status' => 'excluded',
                    'tax_percentage' => 9.00,
                    'area_id' => $spec['area_id'],
                    'zip_code_id' => $spec['zip_code_id'],
                    'delivery_duration' => 35,
                    'is_self_delivery' => false,
                ]
            );

            OrderDetail::query()->updateOrCreate(
                ['order_id' => $spec['id'], 'item_id' => $item->id],
                [
                    'price' => $unitPrice,
                    'item_details' => json_encode([
                        'id' => $item->id,
                        'name' => $item->name,
                        'price' => $unitPrice,
                        'discount' => $unitDiscount,
                        'tax' => 9.00,
                    ]),
                    'variation' => '[]',
                    'add_ons' => '[]',
                    'discount_on_item' => $unitDiscount,
                    'discount_type' => 'amount',
                    'quantity' => $spec['qty'],
                    'tax_amount' => $taxAmount,
                    'total_add_on_price' => 0.00,
                    'category_id' => $item->category_id,
                    'tax_status' => 'excluded',
                ]
            );

            if ($spec['order_status'] === 'delivered') {
                $adminCommission = round($subtotal * 0.10, 2);
                $deliveryFeeCommission = round($spec['delivery_charge'] * 0.15, 2);
                $storeAmount = round($subtotal - $adminCommission + $taxAmount, 2);

                OrderTransaction::query()->updateOrCreate(
                    ['order_id' => $spec['id']],
                    [
                        'vendor_id' => $spec['vendor_id'],
                        'delivery_man_id' => $spec['delivery_man_id'],
                        'order_amount' => $orderAmount,
                        'store_amount' => $storeAmount,
                        'admin_commission' => $adminCommission,
                        'received_by' => 'admin',
                        'status' => null,
                        'delivery_charge' => $spec['delivery_charge'],
                        'original_delivery_charge' => $spec['delivery_charge'],
                        'tax' => $taxAmount,
                        'zone_id' => 2,
                        'module_id' => 1,
                        'dm_tips' => 0.00,
                        'delivery_fee_comission' => $deliveryFeeCommission,
                        'commission_percentage' => 10.000,
                        'is_subscribed' => false,
                        'store_id' => $spec['store_id'],
                    ]
                );

                // 9. Admin Wallet row aligned with delivered order transaction
                AdminWallet::query()->updateOrCreate(
                    ['admin_id' => 1],
                    [
                        'total_commission_earning' => round($adminCommission + $deliveryFeeCommission, 2),
                        'digital_received' => $orderAmount,
                        'manual_received' => 0.00,
                        'delivery_charge' => $spec['delivery_charge'],
                    ]
                );
            }
        }
    }
}
