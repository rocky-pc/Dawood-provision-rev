<?php

namespace App\Http\Controllers\Admin\Coupon;

use App\Http\Controllers\Controller;
use App\Models\Coupon;
use App\Models\Module;
use App\Models\Store;
use App\Models\Zone;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;
use Rap2hpoutre\FastExcel\FastExcel;

class CouponController extends Controller
{
    public function index(Request $request): Response
    {
        $search = trim((string) $request->query('search', ''));
        $moduleId = $request->query('module_id') ? (int) $request->query('module_id') : (int) (config('module.current_module_id') ?: 0);
        $couponType = trim((string) $request->query('coupon_type', ''));

        $coupons = Coupon::query()
            ->when($moduleId > 0, fn ($q) => $q->where('module_id', $moduleId))
            ->when($couponType !== '', fn ($q) => $q->where('coupon_type', $couponType))
            ->when($search !== '', fn ($q) => $q->where(function ($sub) use ($search): void {
                $sub->where('title', 'like', "%{$search}%")
                    ->orWhere('code', 'like', "%{$search}%");
            }))
            ->orderByDesc('id')
            ->paginate(20)
            ->withQueryString();

        return Inertia::render('Marketing/Coupons', [
            'coupons' => $coupons,
            'modules' => Module::query()->where('status', true)->orderBy('id')->get(['id', 'module_name', 'module_type']),
            'stores' => Store::query()->orderBy('name')->get(['id', 'name', 'module_id', 'zone_id']),
            'zones' => Zone::query()->where('status', true)->orderBy('name')->get(['id', 'name']),
            'filters' => [
                'search' => $search,
                'module_id' => $moduleId ?: null,
                'coupon_type' => $couponType,
            ],
        ]);
    }

    public function store(Request $request): RedirectResponse|JsonResponse
    {
        $data = $request->validate([
            'title' => ['required', 'string', 'max:191'],
            'description' => ['nullable', 'string', 'max:255'],
            'code' => ['required', 'string', 'max:100', Rule::unique('coupons', 'code')],
            'coupon_type' => ['required', 'in:store_wise,zone_wise,free_delivery,first_order,pro_customer,default'],
            'discount_type' => ['required', 'in:percent,percentage,amount'],
            'discount' => ['required', 'numeric', 'min:0'],
            'min_purchase' => ['nullable', 'numeric', 'min:0'],
            'max_discount' => ['nullable', 'numeric', 'min:0'],
            'limit' => ['nullable', 'integer', 'min:1'],
            'start_date' => ['required', 'date'],
            'expire_date' => ['required', 'date', 'after_or_equal:start_date'],
            'module_id' => ['nullable', 'integer', 'exists:modules,id'],
            'store_id' => ['nullable', 'integer', 'exists:stores,id'],
            'data' => ['nullable'],
            'customer_id' => ['nullable'],
            'status' => ['nullable', 'boolean'],
        ]);

        if ($data['coupon_type'] !== 'free_delivery' && (float) $data['discount'] <= 0) {
            return $this->errorResponse($request, 'Discount must be greater than zero.', 422);
        }

        $moduleId = (int) ($data['module_id'] ?? config('module.current_module_id') ?: 1);

        $coupon = Coupon::query()->create([
            'title' => $data['title'],
            'description' => $data['description'] ?? null,
            'code' => strtoupper(trim($data['code'])),
            'coupon_type' => $data['coupon_type'],
            'discount_type' => $data['discount_type'] === 'percentage' ? 'percent' : $data['discount_type'],
            'discount' => (float) $data['discount'],
            'min_purchase' => (float) ($data['min_purchase'] ?? 0),
            'max_discount' => (float) ($data['max_discount'] ?? 0),
            'limit' => $data['limit'] ?? null,
            'start_date' => $data['start_date'],
            'expire_date' => $data['expire_date'],
            'module_id' => $moduleId,
            'store_id' => $data['store_id'] ?? null,
            'data' => $this->encodeDataField($data['data'] ?? ($data['store_id'] ?? null)),
            'customer_id' => $this->encodeCustomerIds($data['customer_id'] ?? null),
            'created_by' => 'admin',
            'status' => array_key_exists('status', $data) ? (bool) $data['status'] : true,
            'total_uses' => 0,
            'slug' => Str::slug($data['title']).'-'.Str::lower(Str::random(4)),
        ]);

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'message' => 'Coupon created successfully.',
                'coupon' => $coupon,
            ], 201);
        }

        return back()->with('success', 'Coupon created successfully.');
    }

    public function update(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $coupon = Coupon::query()->findOrFail($id);

        $data = $request->validate([
            'title' => ['required', 'string', 'max:191'],
            'description' => ['nullable', 'string', 'max:255'],
            'code' => ['required', 'string', 'max:100', Rule::unique('coupons', 'code')->ignore($coupon->id)],
            'coupon_type' => ['required', 'in:store_wise,zone_wise,free_delivery,first_order,pro_customer,default'],
            'discount_type' => ['required', 'in:percent,percentage,amount'],
            'discount' => ['required', 'numeric', 'min:0'],
            'min_purchase' => ['nullable', 'numeric', 'min:0'],
            'max_discount' => ['nullable', 'numeric', 'min:0'],
            'limit' => ['nullable', 'integer', 'min:1'],
            'start_date' => ['required', 'date'],
            'expire_date' => ['required', 'date', 'after_or_equal:start_date'],
            'module_id' => ['nullable', 'integer', 'exists:modules,id'],
            'store_id' => ['nullable', 'integer', 'exists:stores,id'],
            'data' => ['nullable'],
            'customer_id' => ['nullable'],
            'status' => ['nullable', 'boolean'],
        ]);

        $coupon->update([
            'title' => $data['title'],
            'description' => $data['description'] ?? $coupon->description,
            'code' => strtoupper(trim($data['code'])),
            'coupon_type' => $data['coupon_type'],
            'discount_type' => $data['discount_type'] === 'percentage' ? 'percent' : $data['discount_type'],
            'discount' => (float) $data['discount'],
            'min_purchase' => (float) ($data['min_purchase'] ?? 0),
            'max_discount' => (float) ($data['max_discount'] ?? 0),
            'limit' => $data['limit'] ?? null,
            'start_date' => $data['start_date'],
            'expire_date' => $data['expire_date'],
            'module_id' => (int) ($data['module_id'] ?? $coupon->module_id),
            'store_id' => array_key_exists('store_id', $data) ? $data['store_id'] : $coupon->store_id,
            'data' => array_key_exists('data', $data) ? $this->encodeDataField($data['data']) : $coupon->data,
            'customer_id' => array_key_exists('customer_id', $data) ? $this->encodeCustomerIds($data['customer_id']) : $coupon->customer_id,
            'status' => array_key_exists('status', $data) ? (bool) $data['status'] : $coupon->status,
        ]);

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'message' => 'Coupon updated successfully.',
                'coupon' => $coupon->fresh(),
            ]);
        }

        return back()->with('success', 'Coupon updated successfully.');
    }

    public function status(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $coupon = Coupon::query()->findOrFail($id);
        $data = $request->validate(['status' => ['nullable', 'boolean']]);

        $coupon->status = array_key_exists('status', $data) ? (bool) $data['status'] : ! $coupon->status;
        $coupon->save();

        if ($this->wantsRawJson($request)) {
            return response()->json(['ok' => true, 'status' => (bool) $coupon->status]);
        }

        return back()->with('success', 'Coupon status updated.');
    }

    public function destroy(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $coupon = Coupon::query()->findOrFail($id);
        $coupon->delete();

        if ($this->wantsRawJson($request)) {
            return response()->json(['ok' => true, 'message' => 'Coupon deleted.']);
        }

        return back()->with('success', 'Coupon deleted successfully.');
    }

    public function generateCode(): JsonResponse
    {
        do {
            $code = strtoupper(Str::random(10));
        } while (Coupon::query()->where('code', $code)->exists());

        return response()->json(['code' => $code]);
    }

    public function export(Request $request, string $type)
    {
        $moduleId = $request->query('module_id') ? (int) $request->query('module_id') : (int) (config('module.current_module_id') ?: 0);

        $rows = Coupon::query()
            ->when($moduleId > 0, fn ($q) => $q->where('module_id', $moduleId))
            ->orderByDesc('id')
            ->get()
            ->map(fn (Coupon $c) => [
                'ID' => $c->id,
                'Title' => $c->title,
                'Code' => $c->code,
                'Type' => $c->coupon_type,
                'Discount' => $c->discount,
                'Discount Type' => $c->discount_type,
                'Min Purchase' => $c->min_purchase,
                'Max Discount' => $c->max_discount,
                'Start Date' => $c->start_date?->toDateString(),
                'Expire Date' => $c->expire_date?->toDateString(),
                'Total Uses' => $c->total_uses,
                'Status' => $c->status ? 'Active' : 'Inactive',
            ]);

        $ext = $type === 'csv' ? 'csv' : 'xlsx';

        return (new FastExcel($rows))->download("coupons.{$ext}");
    }

    private function encodeDataField(mixed $value): ?string
    {
        if ($value === null || $value === '') {
            return null;
        }

        return is_array($value) ? json_encode(array_values($value)) : (string) $value;
    }

    private function encodeCustomerIds(mixed $value): string
    {
        if ($value === null || $value === '' || $value === []) {
            return '["all"]';
        }

        if (is_string($value) && str_starts_with(trim($value), '[')) {
            return $value;
        }

        return json_encode(is_array($value) ? array_map('strval', array_values($value)) : [(string) $value]);
    }

    private function errorResponse(Request $request, string $message, int $status): RedirectResponse|JsonResponse
    {
        if ($this->wantsRawJson($request)) {
            return response()->json(['message' => $message], $status);
        }

        return back()->withErrors(['error' => $message]);
    }

    private function wantsRawJson(Request $request): bool
    {
        return $request->expectsJson() && ! $request->header('X-Inertia');
    }
}
