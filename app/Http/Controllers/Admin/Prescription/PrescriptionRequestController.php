<?php

namespace App\Http\Controllers\Admin\Prescription;

use App\Http\Controllers\Controller;
use App\Models\BusinessSetting;
use App\Models\Module;
use App\Models\Zone;
use App\Services\Prescription\PrescriptionRequestService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Inertia\Inertia;
use Inertia\Response;

class PrescriptionRequestController extends Controller
{
    public function __construct(private readonly PrescriptionRequestService $rxService)
    {
    }

    public function index(Request $request): Response
    {
        $admin = Auth::guard('admin')->user();
        $adminZoneId = $admin?->zone_id ? (int) $admin->zone_id : null;
        $moduleId = $this->resolvePharmacyModuleId($request);
        $filters = $request->only(['search', 'status', 'order_type', 'zone_id', 'from', 'to']);

        $requests = $this->rxService->getAdminList(
            $moduleId,
            $adminZoneId,
            $filters,
            (int) BusinessSetting::getValue('pagination_limit', 25)
        );

        return Inertia::render('Prescriptions/Index', [
            'requests' => $requests,
            'zones' => Zone::query()
                ->when($adminZoneId !== null, fn ($q) => $q->whereKey($adminZoneId))
                ->orderBy('name')
                ->get(['id', 'name']),
            'filters' => $filters,
        ]);
    }

    public function show(Request $request, int $id): Response
    {
        $admin = Auth::guard('admin')->user();
        $adminZoneId = $admin?->zone_id ? (int) $admin->zone_id : null;
        $moduleId = $this->resolvePharmacyModuleId($request);

        $rx = $this->rxService->findForAdmin($moduleId, $adminZoneId, $id);
        abort_unless($rx !== null, 404);

        return Inertia::render('Prescriptions/Show', $this->rxService->detailPayload($rx));
    }

    public function assign(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $data = $request->validate([
            'store_id' => ['required', 'integer', 'exists:stores,id'],
        ]);

        $admin = Auth::guard('admin')->user();
        $adminZoneId = $admin?->zone_id ? (int) $admin->zone_id : null;
        $moduleId = $this->resolvePharmacyModuleId($request);

        $rx = $this->rxService->findForAdmin($moduleId, $adminZoneId, $id);
        abort_unless($rx !== null, 404);

        $result = $this->rxService->assign($rx, (int) $data['store_id']);

        if ($this->wantsRawJson($request)) {
            return response()->json($result, $result['status']);
        }

        return back()->with($result['ok'] ? 'success' : 'error', $result['message']);
    }

    public function offer(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $data = $request->validate([
            'offer_id' => ['nullable', 'integer', 'exists:prescription_offers,id'],
            'store_id' => ['nullable', 'integer', 'exists:stores,id'],
            'distance' => ['nullable', 'numeric', 'min:0'],
            'approve' => ['nullable', 'boolean'],
            'items' => ['nullable', 'array', 'min:1'],
            'items.*.item_id' => ['nullable', 'integer', 'exists:items,id'],
            'items.*.type' => ['required_with:items', 'in:available,unavailable,alternative'],
            'items.*.quantity' => ['nullable', 'integer', 'min:1'],
            'items.*.price' => ['nullable', 'numeric', 'min:0'],
            'items.*.discount' => ['nullable', 'numeric', 'min:0'],
            'items.*.discount_type' => ['nullable', 'in:percent,amount'],
            'items.*.variant' => ['nullable', 'string', 'max:191'],
            'items.*.name' => ['nullable', 'string', 'max:191'],
        ]);

        $admin = Auth::guard('admin')->user();
        $adminZoneId = $admin?->zone_id ? (int) $admin->zone_id : null;
        $moduleId = $this->resolvePharmacyModuleId($request);

        $rx = $this->rxService->findForAdmin($moduleId, $adminZoneId, $id);
        abort_unless($rx !== null, 404);

        $result = $this->rxService->submitOrApproveOffer($rx, $data);

        if ($this->wantsRawJson($request)) {
            return response()->json($result, $result['status']);
        }

        return back()->with($result['ok'] ? 'success' : 'error', $result['message']);
    }

    public function cancel(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $admin = Auth::guard('admin')->user();
        $adminZoneId = $admin?->zone_id ? (int) $admin->zone_id : null;
        $moduleId = $this->resolvePharmacyModuleId($request);

        $rx = $this->rxService->findForAdmin($moduleId, $adminZoneId, $id);
        abort_unless($rx !== null, 404);

        $result = $this->rxService->cancel($rx);

        if ($this->wantsRawJson($request)) {
            return response()->json($result, $result['status']);
        }

        return back()->with($result['ok'] ? 'success' : 'error', $result['message']);
    }

    private function resolvePharmacyModuleId(Request $request): int
    {
        if ($request->query('module_id')) {
            return (int) $request->query('module_id');
        }

        if (app()->bound('current_module') && app('current_module')->module_type === 'pharmacy') {
            return (int) app('current_module')->id;
        }

        $pharmacyId = Module::query()->where('module_type', 'pharmacy')->value('id');
        abort_unless($pharmacyId !== null, 404, 'Pharmacy module is not configured.');

        return (int) $pharmacyId;
    }

    private function wantsRawJson(Request $request): bool
    {
        return $request->expectsJson() && ! $request->header('X-Inertia');
    }
}
