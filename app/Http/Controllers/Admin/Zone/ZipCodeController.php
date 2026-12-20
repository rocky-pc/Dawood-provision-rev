<?php

namespace App\Http\Controllers\Admin\Zone;

use App\Http\Controllers\Controller;
use App\Models\ZipCode;
use App\Models\Zone;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;
use Rap2hpoutre\FastExcel\FastExcel;

class ZipCodeController extends Controller
{
    public function index(Request $request): Response
    {
        $search = trim((string) $request->query('search', ''));
        $zoneId = $request->query('zone_id') ? (int) $request->query('zone_id') : null;
        $admin = Auth::guard('admin')->user();
        $scopedZoneId = $admin?->zone_id ? (int) $admin->zone_id : $zoneId;

        $zipCodes = ZipCode::query()
            ->with('zone:id,name')
            ->when($scopedZoneId, fn ($q, $z) => $q->where('zone_id', $z))
            ->when($search !== '', fn ($q) => $q->where('zip_code', 'like', "%{$search}%"))
            ->orderBy('zip_code')
            ->paginate(20)
            ->withQueryString();

        $zipCodes->through(function (ZipCode $zip) {
            $zip->setAttribute('prefix', substr((string) $zip->zip_code, 0, 2));

            return $zip;
        });

        $zones = Zone::query()
            ->when($admin && $admin->zone_id !== null, fn ($q) => $q->whereKey($admin->zone_id))
            ->orderBy('name')
            ->get(['id', 'name']);

        return Inertia::render('Logistics/ZipCodes', [
            'zipCodes' => $zipCodes,
            'zones' => $zones,
            'filters' => [
                'search' => $search,
                'zone_id' => $zoneId,
            ],
        ]);
    }

    public function store(Request $request): RedirectResponse|JsonResponse
    {
        $data = $request->validate([
            'zone_id' => ['required', 'integer', 'exists:zones,id'],
            'zip_code' => [
                'required',
                'string',
                'max:20',
                Rule::unique('zip_codes', 'zip_code')->where('zone_id', $request->input('zone_id')),
            ],
            'status' => ['nullable', 'boolean'],
        ]);

        $zip = ZipCode::query()->create([
            'zone_id' => (int) $data['zone_id'],
            'zip_code' => trim($data['zip_code']),
            'status' => array_key_exists('status', $data) ? (bool) $data['status'] : true,
        ]);

        if ($this->wantsRawJson($request)) {
            return response()->json(['message' => 'Postal code created.', 'zipCode' => $zip], 201);
        }

        return back()->with('success', 'Postal code created successfully.');
    }

    public function update(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $zip = ZipCode::query()->findOrFail($id);

        $data = $request->validate([
            'zone_id' => ['required', 'integer', 'exists:zones,id'],
            'zip_code' => [
                'required',
                'string',
                'max:20',
                Rule::unique('zip_codes', 'zip_code')->where('zone_id', $request->input('zone_id'))->ignore($zip->id),
            ],
            'status' => ['nullable', 'boolean'],
        ]);

        $zip->update([
            'zone_id' => (int) $data['zone_id'],
            'zip_code' => trim($data['zip_code']),
            'status' => array_key_exists('status', $data) ? (bool) $data['status'] : $zip->status,
        ]);

        if ($this->wantsRawJson($request)) {
            return response()->json(['message' => 'Postal code updated.', 'zipCode' => $zip]);
        }

        return back()->with('success', 'Postal code updated successfully.');
    }

    public function status(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $zip = ZipCode::query()->findOrFail($id);
        $zip->status = $request->has('status')
            ? $request->boolean('status')
            : ! (bool) $zip->status;
        $zip->save();

        if ($this->wantsRawJson($request)) {
            return response()->json(['ok' => true, 'status' => (bool) $zip->status]);
        }

        return back()->with('success', 'Postal code status updated.');
    }

    public function destroy(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $zip = ZipCode::query()->findOrFail($id);
        $zip->delete();

        if ($this->wantsRawJson($request)) {
            return response()->json(['message' => 'Postal code deleted.']);
        }

        return back()->with('success', 'Postal code deleted.');
    }

    public function export(Request $request, string $type)
    {
        $zoneId = $request->query('zone_id');
        $search = trim((string) $request->query('search', ''));

        $rows = ZipCode::query()
            ->with('zone:id,name')
            ->when($zoneId && $zoneId !== 'all', fn ($q) => $q->where('zone_id', (int) $zoneId))
            ->when($search !== '', fn ($q) => $q->where('zip_code', 'like', "%{$search}%"))
            ->orderBy('zip_code')
            ->get()
            ->map(fn (ZipCode $z) => [
                'ID' => $z->id,
                'Postal / Zip Code' => $z->zip_code,
                'Sector Prefix' => substr((string) $z->zip_code, 0, 2),
                'Zone' => $z->zone?->name ?? '',
                'Status' => $z->status ? 'Active' : 'Inactive',
            ]);

        $ext = $type === 'csv' ? 'csv' : 'xlsx';

        return (new FastExcel($rows))->download("zip_codes.{$ext}");
    }

    private function wantsRawJson(Request $request): bool
    {
        return $request->expectsJson() && ! $request->header('X-Inertia');
    }
}
