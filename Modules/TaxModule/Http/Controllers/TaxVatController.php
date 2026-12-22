<?php

namespace Modules\TaxModule\Http\Controllers;

use App\Http\Controllers\Controller;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;
use Modules\TaxModule\Models\Tax;
use Modules\TaxModule\Models\Taxable;
use Rap2hpoutre\FastExcel\FastExcel;

class TaxVatController extends Controller
{
    public function index(Request $request): Response
    {
        $search = trim((string) $request->query('search', ''));
        $status = $request->query('status');
        $countryCode = trim((string) $request->query('country_code', ''));

        $taxes = $this->filteredQuery($search, $status, $countryCode)
            ->orderByDesc('id')
            ->paginate(20)
            ->withQueryString();

        return Inertia::render('Tax/Rates', [
            'taxes' => $taxes,
            'summary' => [
                'total' => Tax::query()->count(),
                'active' => Tax::query()->where('is_active', true)->count(),
                'inactive' => Tax::query()->where('is_active', false)->count(),
            ],
            'filters' => [
                'search' => $search,
                'status' => $status,
                'country_code' => $countryCode,
            ],
        ]);
    }

    public function store(Request $request): RedirectResponse|JsonResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:50', 'unique:taxes,name'],
            'tax_rate' => ['required', 'numeric', 'min:0', 'max:100'],
            'country_code' => ['nullable', 'string', 'max:20', 'unique:taxes,country_code'],
            'is_active' => ['nullable', 'boolean'],
            'status' => ['nullable', 'boolean'],
            'is_default' => ['nullable', 'boolean'],
        ]);

        $countryCode = ! empty($data['country_code']) ? strtoupper(trim((string) $data['country_code'])) : null;
        $isDefault = array_key_exists('is_default', $data)
            ? (bool) $data['is_default']
            : ($countryCode === null);

        $isActive = array_key_exists('is_active', $data)
            ? (bool) $data['is_active']
            : (array_key_exists('status', $data) ? (bool) $data['status'] : true);

        $tax = Tax::query()->create([
            'name' => trim((string) $data['name']),
            'tax_rate' => (float) $data['tax_rate'],
            'country_code' => $countryCode,
            'is_default' => $isDefault,
            'is_active' => $isActive,
        ]);

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'ok' => true,
                'message' => 'Tax rate added successfully.',
                'tax' => $tax,
            ], 201);
        }

        return back()->with('success', 'Tax rate added successfully.');
    }

    public function update(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $tax = Tax::query()->findOrFail($id);

        $data = $request->validate([
            'name' => ['required', 'string', 'max:50', Rule::unique('taxes', 'name')->ignore($tax->id)],
            'tax_rate' => ['required', 'numeric', 'min:0', 'max:100'],
            'country_code' => ['nullable', 'string', 'max:20', Rule::unique('taxes', 'country_code')->ignore($tax->id)],
            'is_active' => ['nullable', 'boolean'],
            'status' => ['nullable', 'boolean'],
            'is_default' => ['nullable', 'boolean'],
        ]);

        $countryCode = array_key_exists('country_code', $data)
            ? (! empty($data['country_code']) ? strtoupper(trim((string) $data['country_code'])) : null)
            : $tax->country_code;

        $isActive = array_key_exists('is_active', $data)
            ? (bool) $data['is_active']
            : (array_key_exists('status', $data) ? (bool) $data['status'] : $tax->is_active);

        $tax->update([
            'name' => trim((string) $data['name']),
            'tax_rate' => (float) $data['tax_rate'],
            'country_code' => $countryCode,
            'is_default' => array_key_exists('is_default', $data) ? (bool) $data['is_default'] : ($countryCode === null),
            'is_active' => $isActive,
        ]);

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'ok' => true,
                'message' => 'Tax rate updated successfully.',
                'tax' => $tax->fresh(),
            ]);
        }

        return back()->with('success', 'Tax rate updated successfully.');
    }

    public function status(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $tax = Tax::query()->findOrFail($id);
        $tax->is_active = $request->has('is_active')
            ? $request->boolean('is_active')
            : ! $tax->is_active;
        $tax->save();

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'ok' => true,
                'id' => $tax->id,
                'status' => $tax->is_active,
                'is_active' => $tax->is_active,
                'message' => 'Tax status updated.',
            ]);
        }

        return back()->with('success', 'Tax status updated.');
    }

    public function destroy(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $tax = Tax::query()->findOrFail($id);
        Taxable::query()->where('tax_id', $tax->id)->delete();
        $tax->delete();

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'ok' => true,
                'message' => 'Tax rate deleted.',
            ]);
        }

        return back()->with('success', 'Tax rate deleted.');
    }

    public function export(Request $request, string $type)
    {
        $search = trim((string) $request->query('search', ''));
        $status = $request->query('status');
        $countryCode = trim((string) $request->query('country_code', ''));

        $items = $this->filteredQuery($search, $status, $countryCode)->orderByDesc('id')->get();

        $rows = $items->map(function (Tax $tax) {
            return [
                'ID' => $tax->id,
                'Name' => $tax->name,
                'Tax Rate (%)' => $tax->tax_rate,
                'Country Code' => $tax->country_code ?? 'Default',
                'Status' => $tax->is_active ? 'Active' : 'Inactive',
                'Updated At' => $tax->updated_at?->toDateTimeString() ?? '',
            ];
        });

        $ext = $type === 'csv' ? 'csv' : 'xlsx';

        return (new FastExcel($rows))->download("tax_rates.{$ext}");
    }

    private function filteredQuery(string $search, mixed $status, string $countryCode): Builder
    {
        return Tax::query()
            ->when($search !== '', function (Builder $q) use ($search) {
                $q->where(function (Builder $sub) use ($search) {
                    $sub->where('name', 'like', "%{$search}%")
                        ->orWhere('tax_rate', 'like', "%{$search}%");
                });
            })
            ->when($status !== null && $status !== '', fn (Builder $q) => $q->where('is_active', (bool) $status))
            ->when($countryCode !== '', fn (Builder $q) => $q->where('country_code', strtoupper($countryCode)));
    }

    private function wantsRawJson(Request $request): bool
    {
        return $request->expectsJson() && ! $request->header('X-Inertia');
    }
}
