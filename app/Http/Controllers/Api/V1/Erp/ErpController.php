<?php

namespace App\Http\Controllers\Api\V1\Erp;

use App\Http\Controllers\Controller;
use App\Models\DeliveryMan;
use App\Models\Refund;
use App\Models\Vendor;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ErpController extends Controller
{
    public function ping(): JsonResponse
    {
        return $this->envelope(['status' => 'ok', 'time' => now()->toIso8601String()]);
    }

    public function vendorsCount(): JsonResponse
    {
        return $this->envelope(['count' => Vendor::query()->count()]);
    }

    public function vendors(Request $request): JsonResponse
    {
        $perPage = min(100, max(1, (int) $request->query('limit', 25)));
        $data = Vendor::query()
            ->with('stores:id,vendor_id,name,zone_id,module_id,status')
            ->orderByDesc('id')
            ->paginate($perPage);

        return $this->envelope($data);
    }

    public function vendorShow(int $id): JsonResponse
    {
        $vendor = Vendor::query()->with('stores')->find($id);
        if (! $vendor) {
            return response()->json([
                'identical_code' => 'default_404',
                'message' => 'Vendor not found.',
                'content' => null,
                'errors' => [['code' => 'not-found', 'message' => 'Vendor not found']],
            ], 404);
        }

        return $this->envelope($vendor);
    }

    public function deliveryMenCount(): JsonResponse
    {
        return $this->envelope(['count' => DeliveryMan::query()->count()]);
    }

    public function deliveryMen(Request $request): JsonResponse
    {
        $perPage = min(100, max(1, (int) $request->query('limit', 25)));
        $data = DeliveryMan::query()
            ->select(['id', 'f_name', 'l_name', 'phone', 'email', 'zone_id', 'active', 'status', 'application_status', 'current_orders'])
            ->orderByDesc('id')
            ->paginate($perPage);

        return $this->envelope($data);
    }

    public function deliveryManShow(int $id): JsonResponse
    {
        $dm = DeliveryMan::query()->find($id);
        if (! $dm) {
            return response()->json([
                'identical_code' => 'default_404',
                'message' => 'Deliveryman not found.',
                'content' => null,
                'errors' => [['code' => 'not-found', 'message' => 'Deliveryman not found']],
            ], 404);
        }

        return $this->envelope($dm);
    }

    public function refundsCount(): JsonResponse
    {
        return $this->envelope(['count' => Refund::query()->count()]);
    }

    public function refunds(Request $request): JsonResponse
    {
        $perPage = min(100, max(1, (int) $request->query('limit', 25)));
        $data = Refund::query()->with('order:id,order_amount,order_status')->orderByDesc('id')->paginate($perPage);

        return $this->envelope($data);
    }

    public function refundShow(int $id): JsonResponse
    {
        $refund = Refund::query()->with('order')->find($id);
        if (! $refund) {
            return response()->json([
                'identical_code' => 'default_404',
                'message' => 'Refund not found.',
                'content' => null,
                'errors' => [['code' => 'not-found', 'message' => 'Refund not found']],
            ], 404);
        }

        return $this->envelope($refund);
    }

    private function envelope(mixed $content): JsonResponse
    {
        return response()->json([
            'identical_code' => 'default_200',
            'message' => 'Successfully fetched',
            'content' => $content,
            'errors' => [],
        ]);
    }
}
