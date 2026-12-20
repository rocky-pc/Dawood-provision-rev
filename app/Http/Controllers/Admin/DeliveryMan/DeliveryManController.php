<?php

namespace App\Http\Controllers\Admin\DeliveryMan;

use App\Http\Controllers\Controller;
use App\Models\DeliveryMan;
use App\Models\DMReview;
use App\Models\DMVehicle;
use App\Models\Order;
use App\Models\OrderTransaction;
use App\Models\User;
use App\Models\Zone;
use App\Rules\StrongPassword;
use App\Services\DeliveryMan\DeliveryManService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;
use Rap2hpoutre\FastExcel\FastExcel;

class DeliveryManController extends Controller
{
    public function __construct(private readonly DeliveryManService $deliveryManService)
    {
    }

    public function index(Request $request): Response
    {
        $search = trim((string) $request->query('search', ''));
        $zoneId = $request->query('zone_id') ? (int) $request->query('zone_id') : null;
        $active = $request->query('active');
        $status = $request->query('status');
        $admin = Auth::guard('admin')->user();
        $scopedZoneId = $admin?->zone_id ? (int) $admin->zone_id : $zoneId;

        $deliveryMen = DeliveryMan::query()
            ->approved()
            ->with(['zone:id,name', 'vehicle:id,type,name', 'wallet'])
            ->withCount(['orders', 'reviews'])
            ->withAvg('reviews', 'rating')
            ->when($scopedZoneId, fn ($q, $z) => $q->where('zone_id', $z))
            ->when($active !== null && $active !== '', fn ($q) => $q->where('active', (int) $active))
            ->when($status !== null && $status !== '', fn ($q) => $q->where('status', (int) $status))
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

        return Inertia::render('DeliveryMen/Index', [
            'deliveryMen' => $deliveryMen,
            'zones' => Zone::query()
                ->when($admin && $admin->zone_id !== null, fn ($q) => $q->whereKey($admin->zone_id))
                ->orderBy('name')
                ->get(['id', 'name']),
            'filters' => [
                'search' => $search,
                'zone_id' => $zoneId,
                'active' => $active,
                'status' => $status,
            ],
        ]);
    }

    public function create(): Response
    {
        $admin = Auth::guard('admin')->user();

        return Inertia::render('DeliveryMen/Form', [
            'zones' => Zone::query()
                ->when($admin && $admin->zone_id !== null, fn ($q) => $q->whereKey($admin->zone_id))
                ->orderBy('name')
                ->get(['id', 'name']),
            'vehicles' => DMVehicle::query()->where('status', 1)->orderBy('priority')->get(['id', 'type', 'name']),
            'deliveryMan' => null,
        ]);
    }

    public function store(Request $request): RedirectResponse|JsonResponse
    {
        $data = $request->validate([
            'f_name' => ['required', 'string', 'max:100'],
            'l_name' => ['nullable', 'string', 'max:100'],
            'phone' => ['required', 'string', 'max:20', 'unique:delivery_men,phone'],
            'email' => ['nullable', 'email', 'max:100', 'unique:delivery_men,email'],
            'zone_id' => ['required', 'integer', 'exists:zones,id'],
            'area_id' => ['nullable', 'integer', 'exists:areas,id'],
            'zip_code_id' => ['nullable', 'integer', 'exists:zip_codes,id'],
            'vehicle_id' => ['nullable', 'integer', 'exists:d_m_vehicles,id'],
            'identity_type' => ['nullable', 'string', 'max:50'],
            'identity_number' => ['nullable', 'string', 'max:30'],
            'type' => ['nullable', 'in:zone_wise,restaurant_wise'],
            'earning' => ['nullable', 'boolean'],
            'active' => ['nullable', 'boolean'],
            'status' => ['nullable', 'boolean'],
            'password' => StrongPassword::rules('required'),
            'image' => ['nullable', 'image', 'max:2048'],
            'identity_image' => ['nullable', 'array'],
            'identity_image.*' => ['image', 'max:2048'],
        ]);

        $identityFiles = $request->hasFile('identity_image')
            ? (array) $request->file('identity_image')
            : [];

        $dm = $this->deliveryManService->create(
            $data,
            $request->file('image'),
            $identityFiles
        );

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'message' => 'Deliveryman created successfully.',
                'deliveryMan' => $dm->load('wallet'),
            ], 201);
        }

        return redirect()->route('admin.users.delivery-man.list')
            ->with('success', 'Deliveryman created successfully.');
    }

    public function edit(int $id): Response
    {
        $admin = Auth::guard('admin')->user();
        $deliveryMan = DeliveryMan::query()->with(['zone:id,name', 'vehicle:id,type,name'])->findOrFail($id);

        return Inertia::render('DeliveryMen/Form', [
            'zones' => Zone::query()
                ->when($admin && $admin->zone_id !== null, fn ($q) => $q->whereKey($admin->zone_id))
                ->orderBy('name')
                ->get(['id', 'name']),
            'vehicles' => DMVehicle::query()->where('status', 1)->orderBy('priority')->get(['id', 'type', 'name']),
            'deliveryMan' => $deliveryMan,
        ]);
    }

    public function update(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $deliveryMan = DeliveryMan::query()->findOrFail($id);

        $data = $request->validate([
            'f_name' => ['required', 'string', 'max:100'],
            'l_name' => ['nullable', 'string', 'max:100'],
            'phone' => ['required', 'string', 'max:20', Rule::unique('delivery_men', 'phone')->ignore($deliveryMan->id)],
            'email' => ['nullable', 'email', 'max:100', Rule::unique('delivery_men', 'email')->ignore($deliveryMan->id)],
            'zone_id' => ['required', 'integer', 'exists:zones,id'],
            'area_id' => ['nullable', 'integer', 'exists:areas,id'],
            'zip_code_id' => ['nullable', 'integer', 'exists:zip_codes,id'],
            'vehicle_id' => ['nullable', 'integer', 'exists:d_m_vehicles,id'],
            'identity_type' => ['nullable', 'string', 'max:50'],
            'identity_number' => ['nullable', 'string', 'max:30'],
            'type' => ['nullable', 'in:zone_wise,restaurant_wise'],
            'earning' => ['nullable', 'boolean'],
            'active' => ['nullable', 'boolean'],
            'status' => ['nullable', 'boolean'],
            'password' => ['nullable', ...StrongPassword::rules('nullable')],
            'image' => ['nullable', 'image', 'max:2048'],
            'identity_image' => ['nullable', 'array'],
            'identity_image.*' => ['image', 'max:2048'],
        ]);

        $identityFiles = $request->hasFile('identity_image')
            ? (array) $request->file('identity_image')
            : [];

        $dm = $this->deliveryManService->update(
            $deliveryMan,
            $data,
            $request->file('image'),
            $identityFiles
        );

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'message' => 'Deliveryman updated successfully.',
                'deliveryMan' => $dm,
            ]);
        }

        return redirect()->route('admin.users.delivery-man.list')
            ->with('success', 'Deliveryman updated successfully.');
    }

    public function destroy(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $deliveryMan = DeliveryMan::query()->findOrFail($id);

        if (! $this->deliveryManService->delete($deliveryMan)) {
            $msg = 'Cannot delete deliveryman while active orders are assigned.';
            if ($this->wantsRawJson($request)) {
                return response()->json(['message' => $msg], 422);
            }

            return back()->with('error', $msg);
        }

        if ($this->wantsRawJson($request)) {
            return response()->json(['message' => 'Deliveryman deleted.']);
        }

        return back()->with('success', 'Deliveryman deleted.');
    }

    public function active(Request $request, int $id, mixed $status = null): RedirectResponse|JsonResponse
    {
        $deliveryMan = DeliveryMan::query()->findOrFail($id);

        $target = null;
        if ($status !== null) {
            $target = filter_var($status, FILTER_VALIDATE_BOOLEAN);
        } elseif ($request->has('active')) {
            $target = $request->boolean('active');
        } elseif ($request->has('status')) {
            $target = $request->boolean('status');
        }

        $isActive = $this->deliveryManService->toggleActive($deliveryMan, $target);

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'ok' => true,
                'active' => $isActive,
            ]);
        }

        return back()->with('success', $isActive ? 'Deliveryman is now Online.' : 'Deliveryman is now Offline.');
    }

    public function status(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $deliveryMan = DeliveryMan::query()->findOrFail($id);
        $target = $request->has('status') ? $request->boolean('status') : null;
        $isEnabled = $this->deliveryManService->toggleStatus($deliveryMan, $target);

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'ok' => true,
                'status' => $isEnabled,
            ]);
        }

        return back()->with('success', 'Deliveryman status updated.');
    }

    public function applications(Request $request): Response
    {
        $admin = Auth::guard('admin')->user();
        $zoneId = $request->query('zone_id') ? (int) $request->query('zone_id') : null;
        $scopedZoneId = $admin?->zone_id ? (int) $admin->zone_id : $zoneId;

        $applications = DeliveryMan::query()
            ->whereIn('application_status', ['pending', 'denied'])
            ->with(['zone:id,name', 'vehicle:id,type,name'])
            ->when($scopedZoneId, fn ($q, $z) => $q->where('zone_id', $z))
            ->orderByDesc('id')
            ->paginate(20)
            ->withQueryString();

        return Inertia::render('DeliveryMen/Applications', [
            'applications' => $applications,
            'zones' => Zone::query()
                ->when($admin && $admin->zone_id !== null, fn ($q) => $q->whereKey($admin->zone_id))
                ->orderBy('name')
                ->get(['id', 'name']),
        ]);
    }

    public function applicationStatus(Request $request, int $id, string $status): RedirectResponse|JsonResponse
    {
        if (! in_array($status, ['approved', 'denied'], true)) {
            abort(422, 'Invalid application status.');
        }

        $deliveryMan = DeliveryMan::query()->findOrFail($id);
        $this->deliveryManService->updateApplicationStatus($deliveryMan, $status);

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'ok' => true,
                'application_status' => $deliveryMan->application_status,
            ]);
        }

        return back()->with('success', "Application {$status}.");
    }

    public function show(int $id): Response
    {
        $deliveryMan = DeliveryMan::query()
            ->with(['zone:id,name', 'vehicle:id,type,name', 'area:id,name', 'zipCode:id,zip_code', 'wallet'])
            ->withCount(['orders', 'reviews'])
            ->withAvg('reviews', 'rating')
            ->findOrFail($id);

        $wallet = $deliveryMan->wallet ?? $this->deliveryManService->ensureWallet($deliveryMan);

        $orders = Order::query()
            ->where('delivery_man_id', $deliveryMan->id)
            ->with(['store:id,name', 'customer:id,f_name,l_name,phone'])
            ->orderByDesc('id')
            ->paginate(15, ['*'], 'orders_page')
            ->withQueryString();

        $reviews = DMReview::query()
            ->where('delivery_man_id', $deliveryMan->id)
            ->orderByDesc('id')
            ->paginate(15, ['*'], 'reviews_page')
            ->withQueryString();

        $this->enrichReviews($reviews);

        $transactions = OrderTransaction::query()
            ->where('delivery_man_id', $deliveryMan->id)
            ->orderByDesc('id')
            ->limit(25)
            ->get();

        return Inertia::render('DeliveryMen/Show', [
            'deliveryMan' => $deliveryMan,
            'wallet' => $wallet,
            'orders' => $orders,
            'reviews' => $reviews,
            'transactions' => $transactions,
        ]);
    }

    public function reviews(Request $request): Response
    {
        $admin = Auth::guard('admin')->user();

        $reviews = DMReview::query()
            ->when($admin && $admin->zone_id !== null, function ($q) use ($admin) {
                $dmIds = DeliveryMan::query()->where('zone_id', $admin->zone_id)->pluck('id');
                $q->whereIn('delivery_man_id', $dmIds);
            })
            ->orderByDesc('id')
            ->paginate(20)
            ->withQueryString();

        $this->enrichReviews($reviews);

        return Inertia::render('DeliveryMen/Reviews', [
            'reviews' => $reviews,
        ]);
    }

    public function export(Request $request, string $type)
    {
        $admin = Auth::guard('admin')->user();
        $zoneId = $request->query('zone_id') ? (int) $request->query('zone_id') : null;
        $scopedZoneId = $admin?->zone_id ? (int) $admin->zone_id : $zoneId;

        $rows = DeliveryMan::query()
            ->approved()
            ->with(['zone:id,name', 'vehicle:id,type,name', 'wallet'])
            ->when($scopedZoneId, fn ($q, $z) => $q->where('zone_id', $z))
            ->orderBy('id')
            ->get()
            ->map(fn (DeliveryMan $dm) => [
                'ID' => $dm->id,
                'Name' => $dm->full_name,
                'Phone' => $dm->phone,
                'Email' => $dm->email ?? '',
                'Zone' => $dm->zone?->name ?? '',
                'Vehicle' => $dm->vehicle?->name ?? $dm->vehicle?->type ?? '',
                'Online' => $dm->active ? 'Online' : 'Offline',
                'Status' => $dm->status ? 'Active' : 'Inactive',
                'Current Orders' => $dm->current_orders,
                'Total Orders' => $dm->order_count,
                'Collected Cash' => $dm->wallet?->collected_cash ?? 0,
            ]);

        $ext = $type === 'csv' ? 'csv' : 'xlsx';

        return (new FastExcel($rows))->download("delivery_men.{$ext}");
    }

    private function enrichReviews($paginator): void
    {
        $collection = $paginator->getCollection();
        if ($collection->isEmpty()) {
            return;
        }

        $dmIds = $collection->pluck('delivery_man_id')->unique()->filter()->all();
        $userIds = $collection->pluck('user_id')->unique()->filter()->all();

        $dms = DeliveryMan::query()->whereIn('id', $dmIds)->get(['id', 'f_name', 'l_name', 'phone'])->keyBy('id');
        $users = User::query()->whereIn('id', $userIds)->get(['id', 'f_name', 'l_name', 'phone'])->keyBy('id');

        $paginator->through(function (DMReview $review) use ($dms, $users) {
            $dm = $dms->get($review->delivery_man_id);
            $user = $users->get($review->user_id);

            $review->setAttribute('delivery_man', $dm ? [
                'id' => $dm->id,
                'f_name' => $dm->f_name,
                'l_name' => $dm->l_name,
                'full_name' => $dm->full_name,
                'phone' => $dm->phone,
            ] : null);

            $review->setAttribute('customer', $user ? [
                'id' => $user->id,
                'f_name' => $user->f_name,
                'l_name' => $user->l_name,
                'phone' => $user->phone,
            ] : null);

            return $review;
        });
    }

    private function wantsRawJson(Request $request): bool
    {
        return $request->expectsJson() && ! $request->header('X-Inertia');
    }
}
