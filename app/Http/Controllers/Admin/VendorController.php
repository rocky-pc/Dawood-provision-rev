<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\AccountTransaction;
use App\Models\Area;
use App\Models\Discount;
use App\Models\Item;
use App\Models\Module;
use App\Models\Order;
use App\Models\OrderTransaction;
use App\Models\Review;
use App\Models\Store;
use App\Models\StoreConfig;
use App\Models\StoreSchedule;
use App\Models\StoreSubscription;
use App\Models\StoreWallet;
use App\Models\SubscriptionPackage;
use App\Models\Vendor;
use App\Models\VendorConfig;
use App\Models\WithdrawRequest;
use App\Models\ZipCode;
use App\Models\Zone;
use App\Rules\StrongPassword;
use App\Services\Store\StoreApprovalService;
use App\Services\Vendor\VendorCashLimitService;
use App\Support\FileStorage;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;
use Rap2hpoutre\FastExcel\FastExcel;

class VendorController extends Controller
{
    private const TOGGLEABLE_STORE_FIELDS = [
        'active',
        'featured',
        'delivery',
        'take_away',
        'schedule_order',
        'free_delivery',
        'veg',
        'non_veg',
        'self_delivery_system',
        'pos_system',
        'item_section',
        'reviews_section',
        'cutlery',
        'announcement',
        'prescription_order',
        'follows_vendor_schedule',
    ];

    private const TOGGLEABLE_CONFIG_FIELDS = [
        'is_recommended',
        'halal_tag_status',
        'extra_packaging_status',
        'can_edit_order',
        'repeat_order',
        'verified_seller',
    ];

    public function __construct(
        private readonly StoreApprovalService $storeApproval,
        private readonly VendorCashLimitService $cashLimitService,
    ) {
    }

    public function list(Request $request): Response
    {
        $search = trim((string) $request->query('search', ''));
        $zoneId = $request->query('zone_id') ? (int) $request->query('zone_id') : null;
        $moduleId = $request->query('module_id');
        $type = $request->query('type', 'all');
        $admin = Auth::guard('admin')->user();
        $scopedZoneId = $admin?->zone_id ? (int) $admin->zone_id : $zoneId;
        $currentModuleId = config('module.current_module_id');

        $stores = Store::withoutGlobalScopes()
            ->with([
                'vendor:id,f_name,l_name,phone,email,status,approval_status',
                'zone:id,name',
                'module:id,module_name,module_type',
                'storeConfig',
                'package:id,package_name',
            ])
            ->withCount(['orders', 'items'])
            ->where('approval_status', 'approved')
            ->when($scopedZoneId, fn ($q, $z) => $q->where('zone_id', $z))
            ->when($moduleId !== 'all', function ($q) use ($moduleId, $currentModuleId) {
                $target = $moduleId ? (int) $moduleId : $currentModuleId;
                if ($target) {
                    $q->where('module_id', $target);
                }
            })
            ->when($type === 'featured', fn ($q) => $q->where('featured', true))
            ->when($type === 'suspended', fn ($q) => $q->where('suspended_for_cash', true))
            ->when($type === 'recommended', fn ($q) => $q->whereHas('storeConfig', fn ($c) => $c->where('is_recommended', true)))
            ->when($search !== '', function ($q) use ($search) {
                $q->where(function ($sub) use ($search) {
                    $sub->where('name', 'like', "%{$search}%")
                        ->orWhere('phone', 'like', "%{$search}%")
                        ->orWhere('email', 'like', "%{$search}%");
                });
            })
            ->orderByDesc('id')
            ->paginate(20)
            ->withQueryString();

        return Inertia::render('Stores/Index', [
            'stores' => $stores,
            'zones' => Zone::query()
                ->when($admin && $admin->zone_id !== null, fn ($q) => $q->whereKey($admin->zone_id))
                ->orderBy('name')
                ->get(['id', 'name']),
            'modules' => Module::query()->where('status', 1)->orderBy('id')->get(['id', 'module_name', 'module_type']),
            'filters' => [
                'search' => $search,
                'zone_id' => $zoneId,
                'module_id' => $moduleId,
                'type' => $type,
            ],
        ]);
    }

    public function create(): Response
    {
        $admin = Auth::guard('admin')->user();

        return Inertia::render('Stores/Form', [
            'store' => null,
            'vendors' => Vendor::query()->approved()->orderBy('f_name')->get(['id', 'f_name', 'l_name', 'phone', 'email']),
            'zones' => Zone::query()
                ->when($admin && $admin->zone_id !== null, fn ($q) => $q->whereKey($admin->zone_id))
                ->orderBy('name')
                ->get(['id', 'name']),
            'areas' => Area::query()->where('status', 1)->orderBy('name')->get(['id', 'zone_id', 'name']),
            'zipCodes' => ZipCode::query()->where('status', 1)->orderBy('zip_code')->get(['id', 'zone_id', 'zip_code']),
            'modules' => Module::query()->where('status', 1)->orderBy('id')->get(['id', 'module_name', 'module_type']),
            'packages' => SubscriptionPackage::query()->where('status', 1)->orderBy('id')->get(['id', 'package_name', 'price', 'validity', 'module_type']),
        ]);
    }

    public function store(Request $request): RedirectResponse|JsonResponse
    {
        $admin = Auth::guard('admin')->user();

        $rules = [
            'name' => ['required', 'string', 'max:255'],
            'phone' => ['required', 'string', 'max:20', 'unique:stores,phone'],
            'email' => ['nullable', 'email', 'max:100'],
            'vendor_id' => ['nullable', 'integer', 'exists:vendors,id'],
            'zone_id' => ['required', 'integer', 'exists:zones,id'],
            'module_id' => ['nullable', 'integer', 'exists:modules,id'],
            'area_id' => ['nullable', 'integer', 'exists:areas,id'],
            'zip_code_id' => ['nullable', 'integer', 'exists:zip_codes,id'],
            'address' => ['nullable', 'string', 'max:500'],
            'latitude' => ['nullable', 'string', 'max:50'],
            'longitude' => ['nullable', 'string', 'max:50'],
            'comission' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'minimum_order' => ['nullable', 'numeric', 'min:0'],
            'delivery_time' => ['nullable', 'string', 'max:100'],
            'tax' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'minimum_shipping_charge' => ['nullable', 'numeric', 'min:0'],
            'per_km_shipping_charge' => ['nullable', 'numeric', 'min:0'],
            'maximum_shipping_charge' => ['nullable', 'numeric', 'min:0'],
            'self_delivery_system' => ['nullable', 'boolean'],
            'pos_system' => ['nullable', 'boolean'],
            'store_business_model' => ['nullable', 'in:commission,subscription,none,unsubscribed'],
            'package_id' => ['nullable', 'integer', 'exists:subscription_packages,id'],
            'tin' => ['nullable', 'string', 'max:255'],
            'tin_expire_date' => ['nullable', 'date'],
            'logo' => ['nullable', 'image', 'max:2048'],
            'cover_photo' => ['nullable', 'image', 'max:2048'],
            'tin_certificate_image' => ['nullable', 'file', 'max:2048'],
        ];

        if (! $request->filled('vendor_id')) {
            $rules['f_name'] = ['required', 'string', 'max:100'];
            $rules['l_name'] = ['nullable', 'string', 'max:100'];
            $rules['vendor_email'] = ['required', 'email', 'max:100', 'unique:vendors,email'];
            $rules['vendor_phone'] = ['nullable', 'string', 'max:20', 'unique:vendors,phone'];
            $rules['password'] = StrongPassword::rules('required');
        }

        $data = $request->validate($rules);
        $zoneId = $admin?->zone_id ? (int) $admin->zone_id : (int) $data['zone_id'];
        $moduleId = (int) ($data['module_id'] ?? config('module.current_module_id') ?? Module::query()->value('id'));

        $store = DB::transaction(function () use ($data, $zoneId, $moduleId, $request) {
            if (! empty($data['vendor_id'])) {
                $vendor = Vendor::query()->findOrFail((int) $data['vendor_id']);
            } else {
                $vendor = Vendor::query()->create([
                    'f_name' => $data['f_name'],
                    'l_name' => $data['l_name'] ?? null,
                    'phone' => $data['vendor_phone'] ?? $data['phone'],
                    'email' => $data['vendor_email'],
                    'email_verified_at' => now(),
                    'password' => Hash::make($data['password']),
                    'zone_id' => $zoneId,
                    'address' => $data['address'] ?? null,
                    'status' => true,
                    'approval_status' => Vendor::APPROVAL_APPROVED,
                ]);
                VendorConfig::query()->firstOrCreate(['vendor_id' => $vendor->id]);
            }

            $logo = $request->hasFile('logo') ? FileStorage::uploadImage('store', $request->file('logo')) : null;
            $cover = $request->hasFile('cover_photo') ? FileStorage::uploadImage('store/cover', $request->file('cover_photo')) : null;
            $tinDoc = $request->hasFile('tin_certificate_image') ? FileStorage::uploadDocument('store', $request->file('tin_certificate_image')) : null;

            $store = new Store([
                'name' => $data['name'],
                'phone' => $data['phone'],
                'email' => $data['email'] ?? $vendor->email,
                'logo' => $logo,
                'cover_photo' => $cover,
                'tin_certificate_image' => $tinDoc,
                'tin' => $data['tin'] ?? null,
                'tin_expire_date' => $data['tin_expire_date'] ?? null,
                'vendor_id' => $vendor->id,
                'zone_id' => $zoneId,
                'module_id' => $moduleId,
                'area_id' => ! empty($data['area_id']) ? (int) $data['area_id'] : null,
                'zip_code_id' => ! empty($data['zip_code_id']) ? (int) $data['zip_code_id'] : null,
                'address' => $data['address'] ?? null,
                'latitude' => $data['latitude'] ?? null,
                'longitude' => $data['longitude'] ?? null,
                'comission' => $data['comission'] ?? null,
                'minimum_order' => (float) ($data['minimum_order'] ?? 0),
                'delivery_time' => $data['delivery_time'] ?? '30-40',
                'tax' => (float) ($data['tax'] ?? 0),
                'minimum_shipping_charge' => (float) ($data['minimum_shipping_charge'] ?? 0),
                'per_km_shipping_charge' => (float) ($data['per_km_shipping_charge'] ?? 0),
                'maximum_shipping_charge' => isset($data['maximum_shipping_charge']) ? (float) $data['maximum_shipping_charge'] : null,
                'self_delivery_system' => (bool) ($data['self_delivery_system'] ?? false),
                'pos_system' => (bool) ($data['pos_system'] ?? false),
                'store_business_model' => $data['store_business_model'] ?? 'commission',
                'package_id' => ! empty($data['package_id']) ? (int) $data['package_id'] : null,
                'status' => true,
                'active' => true,
            ]);

            $this->storeApproval->markCreatedByAdmin($store);
            $store->setRelation('vendor', $vendor);
            $this->storeApproval->holdIfVendorOff($store);
            $store->save();

            $store->slug = Str::slug($store->name).'-'.$store->id;
            $store->save();

            StoreConfig::query()->firstOrCreate(['store_id' => $store->id]);
            StoreWallet::query()->firstOrCreate(['vendor_id' => $vendor->id]);

            return $store;
        });

        if ($store->vendor) {
            $this->cashLimitService->enforce($store->vendor);
        }

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'message' => 'Store created successfully.',
                'store' => $store->fresh(['vendor', 'zone:id,name', 'module:id,module_name']),
            ], 201);
        }

        return redirect()->route('admin.store.list')->with('success', 'Store created successfully.');
    }

    public function edit(int $id): Response
    {
        $admin = Auth::guard('admin')->user();
        $store = Store::withoutGlobalScopes()
            ->with(['vendor:id,f_name,l_name,phone,email', 'zone:id,name', 'module:id,module_name', 'storeConfig', 'schedules'])
            ->findOrFail($id);

        return Inertia::render('Stores/Form', [
            'store' => $store,
            'vendors' => Vendor::query()->approved()->orderBy('f_name')->get(['id', 'f_name', 'l_name', 'phone', 'email']),
            'zones' => Zone::query()
                ->when($admin && $admin->zone_id !== null, fn ($q) => $q->whereKey($admin->zone_id))
                ->orderBy('name')
                ->get(['id', 'name']),
            'areas' => Area::query()->where('status', 1)->orderBy('name')->get(['id', 'zone_id', 'name']),
            'zipCodes' => ZipCode::query()->where('status', 1)->orderBy('zip_code')->get(['id', 'zone_id', 'zip_code']),
            'modules' => Module::query()->where('status', 1)->orderBy('id')->get(['id', 'module_name', 'module_type']),
            'packages' => SubscriptionPackage::query()->where('status', 1)->orderBy('id')->get(['id', 'package_name', 'price', 'validity', 'module_type']),
        ]);
    }

    public function update(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $store = Store::withoutGlobalScopes()->findOrFail($id);
        $admin = Auth::guard('admin')->user();

        $data = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'phone' => ['required', 'string', 'max:20', Rule::unique('stores', 'phone')->ignore($store->id)],
            'email' => ['nullable', 'email', 'max:100'],
            'zone_id' => ['required', 'integer', 'exists:zones,id'],
            'module_id' => ['nullable', 'integer', 'exists:modules,id'],
            'area_id' => ['nullable', 'integer', 'exists:areas,id'],
            'zip_code_id' => ['nullable', 'integer', 'exists:zip_codes,id'],
            'address' => ['nullable', 'string', 'max:500'],
            'latitude' => ['nullable', 'string', 'max:50'],
            'longitude' => ['nullable', 'string', 'max:50'],
            'comission' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'minimum_order' => ['nullable', 'numeric', 'min:0'],
            'delivery_time' => ['nullable', 'string', 'max:100'],
            'tax' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'minimum_shipping_charge' => ['nullable', 'numeric', 'min:0'],
            'per_km_shipping_charge' => ['nullable', 'numeric', 'min:0'],
            'maximum_shipping_charge' => ['nullable', 'numeric', 'min:0'],
            'tin' => ['nullable', 'string', 'max:255'],
            'tin_expire_date' => ['nullable', 'date'],
            'meta_title' => ['nullable', 'string', 'max:100'],
            'meta_description' => ['nullable', 'string'],
            'announcement_message' => ['nullable', 'string', 'max:255'],
            'logo' => ['nullable', 'image', 'max:2048'],
            'cover_photo' => ['nullable', 'image', 'max:2048'],
            'tin_certificate_image' => ['nullable', 'file', 'max:2048'],
        ]);

        if ($request->hasFile('logo')) {
            $store->logo = FileStorage::uploadImage('store', $request->file('logo'), $store->logo);
        }
        if ($request->hasFile('cover_photo')) {
            $store->cover_photo = FileStorage::uploadImage('store/cover', $request->file('cover_photo'), $store->cover_photo);
        }
        if ($request->hasFile('tin_certificate_image')) {
            $store->tin_certificate_image = FileStorage::uploadDocument('store', $request->file('tin_certificate_image'), $store->tin_certificate_image);
        }

        $store->fill([
            'name' => $data['name'],
            'phone' => $data['phone'],
            'email' => $data['email'] ?? $store->email,
            'zone_id' => $admin?->zone_id ? (int) $admin->zone_id : (int) $data['zone_id'],
            'module_id' => ! empty($data['module_id']) ? (int) $data['module_id'] : $store->module_id,
            'area_id' => array_key_exists('area_id', $data) ? (! empty($data['area_id']) ? (int) $data['area_id'] : null) : $store->area_id,
            'zip_code_id' => array_key_exists('zip_code_id', $data) ? (! empty($data['zip_code_id']) ? (int) $data['zip_code_id'] : null) : $store->zip_code_id,
            'address' => $data['address'] ?? $store->address,
            'latitude' => $data['latitude'] ?? $store->latitude,
            'longitude' => $data['longitude'] ?? $store->longitude,
            'comission' => array_key_exists('comission', $data) ? $data['comission'] : $store->comission,
            'minimum_order' => array_key_exists('minimum_order', $data) ? (float) ($data['minimum_order'] ?? 0) : $store->minimum_order,
            'delivery_time' => $data['delivery_time'] ?? $store->delivery_time,
            'tax' => array_key_exists('tax', $data) ? (float) ($data['tax'] ?? 0) : $store->tax,
            'minimum_shipping_charge' => array_key_exists('minimum_shipping_charge', $data) ? (float) ($data['minimum_shipping_charge'] ?? 0) : $store->minimum_shipping_charge,
            'per_km_shipping_charge' => array_key_exists('per_km_shipping_charge', $data) ? (float) ($data['per_km_shipping_charge'] ?? 0) : $store->per_km_shipping_charge,
            'maximum_shipping_charge' => array_key_exists('maximum_shipping_charge', $data) ? ($data['maximum_shipping_charge'] !== null ? (float) $data['maximum_shipping_charge'] : null) : $store->maximum_shipping_charge,
            'tin' => $data['tin'] ?? $store->tin,
            'tin_expire_date' => $data['tin_expire_date'] ?? $store->tin_expire_date,
            'meta_title' => $data['meta_title'] ?? $store->meta_title,
            'meta_description' => $data['meta_description'] ?? $store->meta_description,
            'announcement_message' => $data['announcement_message'] ?? $store->announcement_message,
        ]);

        if (! $store->slug) {
            $store->slug = Str::slug($store->name).'-'.$store->id;
        }
        $store->save();

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'message' => 'Store updated successfully.',
                'store' => $store->fresh(),
            ]);
        }

        return redirect()->route('admin.store.view', $store->id)
            ->with('success', 'Store updated successfully.');
    }

    public function destroy(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $store = Store::withoutGlobalScopes()->findOrFail($id);

        if (Order::query()->where('store_id', $store->id)->exists()) {
            $message = 'Store has existing orders and cannot be deleted.';
            if ($this->wantsRawJson($request)) {
                return response()->json(['message' => $message], 422);
            }

            return back()->with('error', $message);
        }

        DB::transaction(function () use ($store) {
            StoreConfig::query()->where('store_id', $store->id)->delete();
            StoreSchedule::query()->where('store_id', $store->id)->delete();
            StoreSubscription::query()->where('store_id', $store->id)->delete();
            Discount::query()->where('store_id', $store->id)->delete();
            $store->delete();
        });

        if ($this->wantsRawJson($request)) {
            return response()->json(['message' => 'Store deleted successfully.']);
        }

        return redirect()->route('admin.store.list')->with('success', 'Store deleted successfully.');
    }

    public function pendingRequests(Request $request): Response
    {
        $search = trim((string) $request->query('search', ''));
        $tab = in_array($request->query('tab'), ['pending', 'denied'], true) ? $request->query('tab') : 'all';
        $admin = Auth::guard('admin')->user();

        $statuses = match ($tab) {
            'pending' => ['pending'],
            'denied' => ['denied'],
            default => ['pending', 'denied'],
        };

        $stores = Store::withoutGlobalScopes()
            ->with(['vendor:id,f_name,l_name,phone,email,approval_status', 'zone:id,name', 'module:id,module_name', 'package:id,package_name'])
            ->whereIn('approval_status', $statuses)
            ->when($admin && $admin->zone_id !== null, fn ($q) => $q->where('zone_id', $admin->zone_id))
            ->when($search !== '', function ($q) use ($search) {
                $q->where(function ($sub) use ($search) {
                    $sub->where('name', 'like', "%{$search}%")
                        ->orWhere('phone', 'like', "%{$search}%")
                        ->orWhere('email', 'like', "%{$search}%");
                });
            })
            ->orderByDesc('id')
            ->paginate(20)
            ->withQueryString();

        return Inertia::render('Stores/Requests', [
            'stores' => $stores,
            'tab' => $tab,
            'filters' => ['search' => $search, 'tab' => $tab],
        ]);
    }

    public function application(Request $request, int $id, string $status): RedirectResponse|JsonResponse
    {
        $store = Store::withoutGlobalScopes()->with('vendor')->findOrFail($id);
        $normalized = strtolower($status);

        if (in_array($normalized, ['1', 'approve', 'approved'], true)) {
            $store = $this->storeApproval->approve($store);

            if ($this->wantsRawJson($request)) {
                return response()->json([
                    'ok' => true,
                    'message' => 'Store approved successfully.',
                    'store' => $store,
                ]);
            }

            return back()->with('success', 'Store approved successfully.');
        }

        if (in_array($normalized, ['0', 'deny', 'denied'], true)) {
            $data = $request->validate([
                'rejection_note' => ['nullable', 'string', 'max:500'],
            ]);

            $store = $this->storeApproval->deny($store, (string) ($data['rejection_note'] ?? 'Denied by admin'));

            if ($this->wantsRawJson($request)) {
                return response()->json([
                    'ok' => true,
                    'message' => 'Store denied successfully.',
                    'store' => $store,
                ]);
            }

            return back()->with('success', 'Store denied successfully.');
        }

        return response()->json(['message' => 'Invalid application status.'], 422);
    }

    public function status(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $store = Store::withoutGlobalScopes()->with('vendor')->findOrFail($id);

        $data = $request->validate([
            'status' => ['nullable', 'boolean'],
        ]);

        $target = array_key_exists('status', $data) ? (bool) $data['status'] : ! $store->status;

        if ($target && $store->approval_status !== 'approved') {
            $message = 'Store must be approved before activation.';
            if ($this->wantsRawJson($request)) {
                return response()->json(['message' => $message], 422);
            }

            return back()->with('error', $message);
        }

        if ($target && $store->vendor && ! $store->vendor->status) {
            $message = 'Cannot activate store while parent vendor is suspended.';
            if ($this->wantsRawJson($request)) {
                return response()->json(['message' => $message], 422);
            }

            return back()->with('error', $message);
        }

        if ($target && $store->suspended_for_cash) {
            $message = 'Store is suspended for cash-in-hand limit overflow.';
            if ($this->wantsRawJson($request)) {
                return response()->json(['message' => $message], 422);
            }

            return back()->with('error', $message);
        }

        $store->forceFill([
            'status' => $target,
            'paused_by_vendor' => false,
        ])->save();

        if ($this->wantsRawJson($request)) {
            return response()->json(['ok' => true, 'status' => (bool) $store->status]);
        }

        return back()->with('success', 'Store status updated.');
    }

    public function toggle(Request $request, int $id, string $field): RedirectResponse|JsonResponse
    {
        $store = Store::withoutGlobalScopes()->findOrFail($id);

        $data = $request->validate([
            'value' => ['nullable', 'boolean'],
            'status' => ['nullable', 'boolean'],
        ]);

        if (in_array($field, self::TOGGLEABLE_STORE_FIELDS, true)) {
            $newVal = array_key_exists('value', $data)
                ? (bool) $data['value']
                : (array_key_exists('status', $data) ? (bool) $data['status'] : ! $store->{$field});

            $store->{$field} = $newVal;
            $store->save();

            if ($this->wantsRawJson($request)) {
                return response()->json(['ok' => true, 'field' => $field, 'value' => (bool) $store->{$field}]);
            }

            return back()->with('success', 'Store setting updated.');
        }

        if (in_array($field, self::TOGGLEABLE_CONFIG_FIELDS, true)) {
            $config = StoreConfig::query()->firstOrCreate(['store_id' => $store->id]);
            $newVal = array_key_exists('value', $data)
                ? (bool) $data['value']
                : (array_key_exists('status', $data) ? (bool) $data['status'] : ! $config->{$field});

            $config->{$field} = $newVal;
            $config->save();

            if ($this->wantsRawJson($request)) {
                return response()->json(['ok' => true, 'field' => $field, 'value' => (bool) $config->{$field}]);
            }

            return back()->with('success', 'Store setting updated.');
        }

        if ($this->wantsRawJson($request)) {
            return response()->json(['message' => 'Unsupported toggle field.'], 422);
        }

        return back()->with('error', 'Unsupported toggle field.');
    }

    public function verifiedSeller(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $store = Store::withoutGlobalScopes()->findOrFail($id);
        $config = StoreConfig::query()->firstOrCreate(['store_id' => $store->id]);

        $data = $request->validate([
            'verified_seller' => ['nullable', 'boolean'],
        ]);

        $config->verified_seller = array_key_exists('verified_seller', $data)
            ? (bool) $data['verified_seller']
            : ! $config->verified_seller;
        $config->save();

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'ok' => true,
                'verified_seller' => (bool) $config->verified_seller,
            ]);
        }

        return back()->with('success', 'Verified seller badge updated.');
    }

    public function discountStore(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $store = Store::withoutGlobalScopes()->findOrFail($id);

        $data = $request->validate([
            'start_date' => ['required', 'date'],
            'end_date' => ['required', 'date', 'after_or_equal:start_date'],
            'start_time' => ['nullable', 'string'],
            'end_time' => ['nullable', 'string'],
            'min_purchase' => ['nullable', 'numeric', 'min:0'],
            'max_discount' => ['nullable', 'numeric', 'min:0'],
            'discount' => ['required', 'numeric', 'gt:0'],
            'discount_type' => ['nullable', 'in:percent,amount,percentage'],
        ]);

        $discount = Discount::query()->updateOrCreate(
            ['store_id' => $store->id],
            [
                'start_date' => $data['start_date'],
                'end_date' => $data['end_date'],
                'start_time' => $data['start_time'] ?? '00:00:00',
                'end_time' => $data['end_time'] ?? '23:59:59',
                'min_purchase' => (float) ($data['min_purchase'] ?? 0),
                'max_discount' => (float) ($data['max_discount'] ?? 0),
                'discount' => (float) $data['discount'],
                'discount_type' => $data['discount_type'] ?? 'percent',
            ]
        );

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'message' => 'Store discount saved.',
                'discount' => $discount,
            ], 201);
        }

        return back()->with('success', 'Store discount saved.');
    }

    public function discountDestroy(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $store = Store::withoutGlobalScopes()->findOrFail($id);
        Discount::query()->where('store_id', $store->id)->delete();

        if ($this->wantsRawJson($request)) {
            return response()->json(['message' => 'Store discount cleared.']);
        }

        return back()->with('success', 'Store discount cleared.');
    }

    public function scheduleStore(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $store = Store::withoutGlobalScopes()->findOrFail($id);

        $data = $request->validate([
            'day' => ['required', 'integer', 'between:0,6'],
            'opening_time' => ['required', 'date_format:H:i'],
            'closing_time' => ['required', 'date_format:H:i', 'after:opening_time'],
        ]);

        $overlap = StoreSchedule::query()
            ->where('store_id', $store->id)
            ->where('day', (int) $data['day'])
            ->where(function ($q) use ($data) {
                $q->where('opening_time', '<', $data['closing_time'].':00')
                    ->where('closing_time', '>', $data['opening_time'].':00');
            })
            ->exists();

        if ($overlap) {
            if ($this->wantsRawJson($request)) {
                return response()->json(['message' => 'Schedule slot overlaps an existing slot.'], 422);
            }

            return back()->with('error', 'Schedule slot overlaps an existing slot.');
        }

        $schedule = StoreSchedule::query()->create([
            'store_id' => $store->id,
            'day' => (int) $data['day'],
            'opening_time' => $data['opening_time'].':00',
            'closing_time' => $data['closing_time'].':00',
        ]);

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'message' => 'Schedule slot added.',
                'schedule' => $schedule,
            ], 201);
        }

        return back()->with('success', 'Schedule slot added.');
    }

    public function scheduleDestroy(Request $request, int $scheduleId): RedirectResponse|JsonResponse
    {
        $schedule = StoreSchedule::query()->findOrFail($scheduleId);
        $schedule->delete();

        if ($this->wantsRawJson($request)) {
            return response()->json(['message' => 'Schedule slot removed.']);
        }

        return back()->with('success', 'Schedule slot removed.');
    }

    public function show(Request $request, int $id): Response
    {
        $store = Store::withoutGlobalScopes()
            ->with(['vendor', 'zone:id,name', 'module:id,module_name,module_type', 'storeConfig', 'wallet', 'schedules', 'package'])
            ->findOrFail($id);

        $discount = Discount::query()->where('store_id', $store->id)->first();
        $subscriptions = StoreSubscription::query()->where('store_id', $store->id)->orderByDesc('id')->get();
        $orders = Order::query()->where('store_id', $store->id)->orderByDesc('id')->paginate(15)->withQueryString();
        $items = Item::withoutGlobalScopes()->where('store_id', $store->id)->orderByDesc('id')->paginate(15)->withQueryString();
        $reviews = Review::query()->where('store_id', $store->id)->orderByDesc('id')->paginate(15)->withQueryString();
        $transactions = OrderTransaction::query()->where('store_id', $store->id)->orderByDesc('id')->paginate(15)->withQueryString();
        $withdraws = WithdrawRequest::query()->where('vendor_id', $store->vendor_id)->orderByDesc('id')->paginate(15)->withQueryString();
        $cashTransactions = AccountTransaction::query()
            ->where('from_type', 'store')
            ->where('from_id', $store->vendor_id)
            ->orderByDesc('id')
            ->paginate(15)
            ->withQueryString();

        return Inertia::render('Stores/Show', [
            'store' => $store,
            'discount' => $discount,
            'subscriptions' => $subscriptions,
            'orders' => $orders,
            'items' => $items,
            'reviews' => $reviews,
            'transactions' => $transactions,
            'withdraws' => $withdraws,
            'cashTransactions' => $cashTransactions,
            'tab' => $request->query('tab', 'overview'),
            'stats' => [
                'total_orders' => Order::query()->where('store_id', $store->id)->count(),
                'delivered_orders' => Order::query()->where('store_id', $store->id)->where('order_status', 'delivered')->count(),
                'total_items' => Item::withoutGlobalScopes()->where('store_id', $store->id)->count(),
                'total_reviews' => Review::query()->where('store_id', $store->id)->count(),
            ],
        ]);
    }

    public function bulkImportIndex(): Response
    {
        return Inertia::render('Stores/BulkImportExport', [
            'zones' => Zone::query()->orderBy('name')->get(['id', 'name']),
            'modules' => Module::query()->where('status', 1)->orderBy('id')->get(['id', 'module_name', 'module_type']),
        ]);
    }

    public function bulkImportStore(Request $request): RedirectResponse|JsonResponse
    {
        $request->validate([
            'file' => ['required', 'file', 'mimes:csv,xlsx,xls'],
        ]);

        $rows = (new FastExcel())->import($request->file('file')->getRealPath());
        $imported = 0;

        DB::transaction(function () use ($rows, &$imported) {
            foreach ($rows as $row) {
                $name = trim((string) ($row['name'] ?? $row['Name'] ?? ''));
                $phone = trim((string) ($row['phone'] ?? $row['Phone'] ?? ''));
                $zoneId = (int) ($row['zone_id'] ?? $row['ZoneId'] ?? 2);
                $moduleId = (int) ($row['module_id'] ?? $row['ModuleId'] ?? (config('module.current_module_id') ?: 1));

                if ($name === '' || $phone === '') {
                    continue;
                }

                if (Store::withoutGlobalScopes()->where('phone', $phone)->exists()) {
                    continue;
                }

                $vendorEmail = trim((string) ($row['email'] ?? $row['Email'] ?? Str::slug($name).rand(100, 999).'@imported.local'));
                $vendor = Vendor::query()->where('email', $vendorEmail)->orWhere('phone', $phone)->first();

                if (! $vendor) {
                    $vendor = Vendor::query()->create([
                        'f_name' => $row['f_name'] ?? $name,
                        'l_name' => $row['l_name'] ?? 'Owner',
                        'phone' => $phone,
                        'email' => $vendorEmail,
                        'email_verified_at' => now(),
                        'password' => Hash::make('Import@12345'),
                        'zone_id' => $zoneId,
                        'status' => true,
                        'approval_status' => Vendor::APPROVAL_APPROVED,
                    ]);
                    VendorConfig::query()->firstOrCreate(['vendor_id' => $vendor->id]);
                }

                $store = Store::query()->create([
                    'name' => $name,
                    'phone' => $phone,
                    'email' => $vendorEmail,
                    'vendor_id' => $vendor->id,
                    'zone_id' => $zoneId,
                    'module_id' => $moduleId,
                    'address' => $row['address'] ?? $row['Address'] ?? null,
                    'latitude' => $row['latitude'] ?? null,
                    'longitude' => $row['longitude'] ?? null,
                    'minimum_order' => (float) ($row['minimum_order'] ?? 0),
                    'status' => true,
                    'active' => true,
                    'approval_status' => 'approved',
                    'approved_at' => now(),
                ]);

                $store->slug = Str::slug($store->name).'-'.$store->id;
                $store->save();

                StoreConfig::query()->firstOrCreate(['store_id' => $store->id]);
                StoreWallet::query()->firstOrCreate(['vendor_id' => $vendor->id]);
                $imported++;
            }
        });

        if ($this->wantsRawJson($request)) {
            return response()->json(['message' => 'Bulk import completed.', 'imported' => $imported]);
        }

        return back()->with('success', "Imported {$imported} stores successfully.");
    }

    public function bulkExport(Request $request, string $type)
    {
        return $this->export($request, $type);
    }

    public function export(Request $request, string $type)
    {
        $admin = Auth::guard('admin')->user();
        $zoneId = $request->query('zone_id') ? (int) $request->query('zone_id') : null;
        $scopedZoneId = $admin?->zone_id ? (int) $admin->zone_id : $zoneId;

        $rows = Store::withoutGlobalScopes()
            ->with(['vendor:id,f_name,l_name', 'zone:id,name', 'module:id,module_name'])
            ->when($scopedZoneId, fn ($q, $z) => $q->where('zone_id', $z))
            ->orderBy('id')
            ->get()
            ->map(fn (Store $s) => [
                'ID' => $s->id,
                'Name' => $s->name,
                'Phone' => $s->phone,
                'Email' => $s->email ?? '',
                'Vendor' => $s->vendor?->full_name ?? '',
                'Zone' => $s->zone?->name ?? '',
                'Module' => $s->module?->module_name ?? '',
                'Business Model' => $s->store_business_model,
                'Approval' => $s->approval_status ?? '',
                'Status' => $s->status ? 'Active' : 'Inactive',
            ]);

        $ext = $type === 'csv' ? 'csv' : 'xlsx';

        return (new FastExcel($rows))->download("stores.{$ext}");
    }

    private function wantsRawJson(Request $request): bool
    {
        return $request->expectsJson() && ! $request->header('X-Inertia');
    }
}
