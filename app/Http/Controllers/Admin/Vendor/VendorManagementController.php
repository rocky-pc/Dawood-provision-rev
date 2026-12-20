<?php

namespace App\Http\Controllers\Admin\Vendor;

use App\Http\Controllers\Controller;
use App\Models\Module;
use App\Models\Order;
use App\Models\OrderTransaction;
use App\Models\Store;
use App\Models\StoreConfig;
use App\Models\StoreSchedule;
use App\Models\StoreSubscription;
use App\Models\StoreWallet;
use App\Models\Vendor;
use App\Models\VendorConfig;
use App\Models\VendorEmployee;
use App\Models\VendorSchedule;
use App\Models\Zone;
use App\Rules\StrongPassword;
use App\Services\Store\StoreApprovalService;
use App\Services\Vendor\VendorApprovalService;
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

class VendorManagementController extends Controller
{
    public function __construct(
        private readonly VendorApprovalService $vendorApproval,
        private readonly StoreApprovalService $storeApproval,
        private readonly VendorCashLimitService $cashLimitService,
    ) {
    }

    public function index(Request $request): Response
    {
        $search = trim((string) $request->query('search', ''));
        $approvalStatus = $request->query('approval_status', 'all');
        $zoneId = $request->query('zone_id') ? (int) $request->query('zone_id') : null;
        $status = $request->query('status');
        $admin = Auth::guard('admin')->user();
        $scopedZoneId = $admin?->zone_id ? (int) $admin->zone_id : $zoneId;

        $vendors = Vendor::query()
            ->with(['zone:id,name', 'wallet'])
            ->withCount('stores')
            ->when($scopedZoneId, fn ($q, $z) => $q->where('zone_id', $z))
            ->when(in_array($approvalStatus, [Vendor::APPROVAL_APPROVED, Vendor::APPROVAL_PENDING, Vendor::APPROVAL_DENIED], true), fn ($q) => $q->where('approval_status', $approvalStatus))
            ->when($status !== null && $status !== '', fn ($q) => $q->where('status', (bool) $status))
            ->when($search !== '', function ($q) use ($search) {
                $q->where(function ($sub) use ($search) {
                    $sub->where('f_name', 'like', "%{$search}%")
                        ->orWhere('l_name', 'like', "%{$search}%")
                        ->orWhere('phone', 'like', "%{$search}%")
                        ->orWhere('email', 'like', "%{$search}%");
                });
            })
            ->orderByDesc('id')
            ->paginate(20)
            ->withQueryString();

        $baseCountQuery = Vendor::query()->when($scopedZoneId, fn ($q, $z) => $q->where('zone_id', $z));

        return Inertia::render('Vendors/Index', [
            'vendors' => $vendors,
            'zones' => Zone::query()
                ->when($admin && $admin->zone_id !== null, fn ($q) => $q->whereKey($admin->zone_id))
                ->orderBy('name')
                ->get(['id', 'name']),
            'modules' => Module::query()->where('status', 1)->orderBy('id')->get(['id', 'module_name', 'module_type']),
            'counts' => [
                'all' => (clone $baseCountQuery)->count(),
                'approved' => (clone $baseCountQuery)->where('approval_status', Vendor::APPROVAL_APPROVED)->count(),
                'pending' => (clone $baseCountQuery)->where('approval_status', Vendor::APPROVAL_PENDING)->count(),
                'denied' => (clone $baseCountQuery)->where('approval_status', Vendor::APPROVAL_DENIED)->count(),
            ],
            'filters' => [
                'search' => $search,
                'approval_status' => $approvalStatus,
                'zone_id' => $zoneId,
                'status' => $status,
            ],
        ]);
    }

    public function store(Request $request): RedirectResponse|JsonResponse
    {
        $admin = Auth::guard('admin')->user();

        $data = $request->validate([
            'f_name' => ['required', 'string', 'max:100'],
            'l_name' => ['nullable', 'string', 'max:100'],
            'phone' => ['required', 'string', 'max:20', 'unique:vendors,phone'],
            'email' => ['required', 'email', 'max:100', 'unique:vendors,email'],
            'password' => StrongPassword::rules('required'),
            'zone_id' => ['nullable', 'integer', 'exists:zones,id'],
            'address' => ['nullable', 'string', 'max:500'],
            'latitude' => ['nullable', 'string', 'max:50'],
            'longitude' => ['nullable', 'string', 'max:50'],
            'image' => ['nullable', 'image', 'max:2048'],
        ]);

        $zoneId = $admin?->zone_id ? (int) $admin->zone_id : (! empty($data['zone_id']) ? (int) $data['zone_id'] : null);

        $vendor = DB::transaction(function () use ($data, $zoneId, $request) {
            $image = $request->hasFile('image')
                ? FileStorage::uploadImage('vendor', $request->file('image'))
                : null;

            $vendor = Vendor::query()->create([
                'f_name' => $data['f_name'],
                'l_name' => $data['l_name'] ?? null,
                'phone' => $data['phone'],
                'email' => $data['email'],
                'email_verified_at' => now(),
                'password' => Hash::make($data['password']),
                'zone_id' => $zoneId,
                'address' => $data['address'] ?? null,
                'latitude' => $data['latitude'] ?? null,
                'longitude' => $data['longitude'] ?? null,
                'image' => $image,
                'status' => true,
                'approval_status' => Vendor::APPROVAL_APPROVED,
            ]);

            VendorConfig::query()->firstOrCreate(['vendor_id' => $vendor->id]);
            StoreWallet::query()->firstOrCreate(['vendor_id' => $vendor->id]);

            return $vendor;
        });

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'message' => 'Vendor created successfully.',
                'vendor' => $vendor->load('wallet'),
            ], 201);
        }

        return redirect()->route('admin.users.vendor.view', $vendor->id)
            ->with('success', 'Vendor created successfully.');
    }

    public function update(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $vendor = Vendor::query()->findOrFail($id);

        $data = $request->validate([
            'f_name' => ['required', 'string', 'max:100'],
            'l_name' => ['nullable', 'string', 'max:100'],
            'phone' => ['required', 'string', 'max:20', Rule::unique('vendors', 'phone')->ignore($vendor->id)],
            'email' => ['required', 'email', 'max:100', Rule::unique('vendors', 'email')->ignore($vendor->id)],
            'password' => ['nullable', ...StrongPassword::rules('nullable')],
            'zone_id' => ['nullable', 'integer', 'exists:zones,id'],
            'address' => ['nullable', 'string', 'max:500'],
            'latitude' => ['nullable', 'string', 'max:50'],
            'longitude' => ['nullable', 'string', 'max:50'],
            'image' => ['nullable', 'image', 'max:2048'],
            'approve' => ['nullable', 'boolean'],
        ]);

        if ($request->hasFile('image')) {
            $vendor->image = FileStorage::uploadImage('vendor', $request->file('image'), $vendor->image);
        }

        $vendor->f_name = $data['f_name'];
        $vendor->l_name = $data['l_name'] ?? null;
        $vendor->phone = $data['phone'];
        $vendor->email = $data['email'];
        $vendor->zone_id = array_key_exists('zone_id', $data)
            ? (! empty($data['zone_id']) ? (int) $data['zone_id'] : null)
            : $vendor->zone_id;
        $vendor->address = $data['address'] ?? $vendor->address;
        $vendor->latitude = $data['latitude'] ?? $vendor->latitude;
        $vendor->longitude = $data['longitude'] ?? $vendor->longitude;

        if (! empty($data['password'])) {
            $vendor->password = Hash::make($data['password']);
        }

        $vendor->save();

        if ($request->boolean('approve') && $vendor->approval_status !== Vendor::APPROVAL_APPROVED) {
            $this->vendorApproval->approve($vendor);
        }

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'message' => 'Vendor updated successfully.',
                'vendor' => $vendor->fresh(),
            ]);
        }

        return redirect()->route('admin.users.vendor.view', $vendor->id)
            ->with('success', 'Vendor updated successfully.');
    }

    public function destroy(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $vendor = Vendor::query()->findOrFail($id);
        $storeIds = Store::withoutGlobalScopes()->where('vendor_id', $vendor->id)->pluck('id');

        if ($storeIds->isNotEmpty() && Order::query()->whereIn('store_id', $storeIds)->exists()) {
            $message = 'Vendor has existing orders and cannot be deleted.';
            if ($this->wantsRawJson($request)) {
                return response()->json(['message' => $message], 422);
            }

            return back()->with('error', $message);
        }

        DB::transaction(function () use ($vendor, $storeIds) {
            if ($storeIds->isNotEmpty()) {
                StoreConfig::query()->whereIn('store_id', $storeIds)->delete();
                StoreSchedule::query()->whereIn('store_id', $storeIds)->delete();
                StoreSubscription::query()->whereIn('store_id', $storeIds)->delete();
                Store::withoutGlobalScopes()->whereIn('id', $storeIds)->delete();
            }

            VendorEmployee::query()->where('vendor_id', $vendor->id)->delete();
            VendorSchedule::query()->where('vendor_id', $vendor->id)->delete();
            VendorConfig::query()->where('vendor_id', $vendor->id)->delete();
            StoreWallet::query()->where('vendor_id', $vendor->id)->delete();
            $vendor->delete();
        });

        if ($this->wantsRawJson($request)) {
            return response()->json(['message' => 'Vendor deleted successfully.']);
        }

        return redirect()->route('admin.users.vendor.list')
            ->with('success', 'Vendor deleted successfully.');
    }

    public function status(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $vendor = Vendor::query()->findOrFail($id);

        $data = $request->validate([
            'status' => ['nullable', 'boolean'],
        ]);

        $active = array_key_exists('status', $data) ? (bool) $data['status'] : ! $vendor->status;

        if (! $this->vendorApproval->setActive($vendor, $active)) {
            $message = 'Approve the vendor before switching them on.';
            if ($this->wantsRawJson($request)) {
                return response()->json(['message' => $message], 422);
            }

            return back()->with('error', $message);
        }

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'ok' => true,
                'status' => (bool) $vendor->fresh()->status,
            ]);
        }

        return back()->with('success', 'Vendor status updated.');
    }

    public function approve(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $vendor = Vendor::query()->findOrFail($id);

        if ($vendor->approval_status === Vendor::APPROVAL_APPROVED) {
            if ($this->wantsRawJson($request)) {
                return response()->json(['message' => 'Vendor is already approved.'], 422);
            }

            return back()->with('warning', 'Vendor is already approved.');
        }

        $this->vendorApproval->approve($vendor);

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'ok' => true,
                'message' => 'Vendor approved.',
                'vendor' => $vendor->fresh(),
            ]);
        }

        return back()->with('success', 'Vendor approved successfully.');
    }

    public function deny(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $data = $request->validate([
            'rejection_note' => ['required', 'string', 'max:500'],
        ]);

        $vendor = Vendor::query()->findOrFail($id);

        if ($vendor->approval_status === Vendor::APPROVAL_APPROVED) {
            $message = 'Switch an approved vendor off instead of denying them.';
            if ($this->wantsRawJson($request)) {
                return response()->json(['message' => $message], 422);
            }

            return back()->with('error', $message);
        }

        $this->vendorApproval->deny($vendor, $data['rejection_note']);

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'ok' => true,
                'message' => 'Vendor denied.',
                'vendor' => $vendor->fresh(),
            ]);
        }

        return back()->with('success', 'Vendor request denied.');
    }

    public function addStore(Request $request, int $vendorId): RedirectResponse|JsonResponse
    {
        $vendor = Vendor::query()->findOrFail($vendorId);

        if ($vendor->approval_status !== Vendor::APPROVAL_APPROVED) {
            $message = 'Approve the vendor before adding stores.';
            if ($this->wantsRawJson($request)) {
                return response()->json(['message' => $message], 422);
            }

            return back()->with('error', $message);
        }

        $admin = Auth::guard('admin')->user();

        $data = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'phone' => ['required', 'string', 'max:20', 'unique:stores,phone'],
            'email' => ['nullable', 'email', 'max:100'],
            'zone_id' => ['required', 'integer', 'exists:zones,id'],
            'module_id' => ['required', 'integer', 'exists:modules,id'],
            'area_id' => ['nullable', 'integer', 'exists:areas,id'],
            'zip_code_id' => ['nullable', 'integer', 'exists:zip_codes,id'],
            'address' => ['nullable', 'string', 'max:500'],
            'latitude' => ['nullable', 'string', 'max:50'],
            'longitude' => ['nullable', 'string', 'max:50'],
            'comission' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'minimum_order' => ['nullable', 'numeric', 'min:0'],
            'delivery_time' => ['nullable', 'string', 'max:100'],
            'tax' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'store_business_model' => ['nullable', 'in:commission,subscription,none,unsubscribed'],
            'package_id' => ['nullable', 'integer', 'exists:subscription_packages,id'],
            'logo' => ['nullable', 'image', 'max:2048'],
            'cover_photo' => ['nullable', 'image', 'max:2048'],
        ]);

        $zoneId = $admin?->zone_id ? (int) $admin->zone_id : (int) $data['zone_id'];

        $store = DB::transaction(function () use ($vendor, $data, $zoneId, $request) {
            $logo = $request->hasFile('logo')
                ? FileStorage::uploadImage('store', $request->file('logo'))
                : null;
            $cover = $request->hasFile('cover_photo')
                ? FileStorage::uploadImage('store/cover', $request->file('cover_photo'))
                : null;

            $store = new Store([
                'name' => $data['name'],
                'phone' => $data['phone'],
                'email' => $data['email'] ?? $vendor->email,
                'logo' => $logo,
                'cover_photo' => $cover,
                'vendor_id' => $vendor->id,
                'zone_id' => $zoneId,
                'module_id' => (int) $data['module_id'],
                'area_id' => ! empty($data['area_id']) ? (int) $data['area_id'] : null,
                'zip_code_id' => ! empty($data['zip_code_id']) ? (int) $data['zip_code_id'] : null,
                'address' => $data['address'] ?? $vendor->address,
                'latitude' => $data['latitude'] ?? $vendor->latitude,
                'longitude' => $data['longitude'] ?? $vendor->longitude,
                'comission' => $data['comission'] ?? null,
                'minimum_order' => (float) ($data['minimum_order'] ?? 0),
                'delivery_time' => $data['delivery_time'] ?? '30-40',
                'tax' => (float) ($data['tax'] ?? 0),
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

        $this->cashLimitService->enforce($vendor);

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'message' => 'Store added successfully.',
                'store' => $store->fresh(['zone:id,name', 'module:id,module_name']),
            ], 201);
        }

        return redirect()->route('admin.users.vendor.view', $vendor->id)
            ->with('success', 'Store added successfully.');
    }

    public function show(Request $request, int $id): Response
    {
        $vendor = Vendor::query()
            ->with(['zone:id,name', 'wallet', 'config', 'employees', 'withdrawRequests'])
            ->findOrFail($id);

        $stores = Store::withoutGlobalScopes()
            ->where('vendor_id', $vendor->id)
            ->with(['zone:id,name', 'module:id,module_name,module_type', 'storeConfig'])
            ->withCount(['orders', 'items'])
            ->orderByDesc('id')
            ->get();

        $schedules = VendorSchedule::query()
            ->where('vendor_id', $vendor->id)
            ->orderBy('day')
            ->orderBy('opening_time')
            ->get();

        $transactions = OrderTransaction::query()
            ->where('vendor_id', $vendor->id)
            ->orderByDesc('id')
            ->paginate(15)
            ->withQueryString();

        return Inertia::render('Vendors/Show', [
            'vendor' => $vendor,
            'stores' => $stores,
            'schedules' => $schedules,
            'transactions' => $transactions,
            'overview' => [
                'total_stores' => $stores->count(),
                'active_stores' => $stores->where('status', true)->count(),
                'pending_stores' => $stores->where('approval_status', 'pending')->count(),
                'total_orders' => Order::query()->whereIn('store_id', $stores->pluck('id'))->count(),
                'over_cash_limit' => $this->cashLimitService->isOverLimit($vendor),
            ],
            'zones' => Zone::query()->orderBy('name')->get(['id', 'name']),
            'modules' => Module::query()->where('status', 1)->orderBy('id')->get(['id', 'module_name', 'module_type']),
            'tab' => $request->query('tab', 'stores'),
        ]);
    }

    private function wantsRawJson(Request $request): bool
    {
        return $request->expectsJson() && ! $request->header('X-Inertia');
    }
}
