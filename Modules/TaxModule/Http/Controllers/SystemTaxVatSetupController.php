<?php

namespace Modules\TaxModule\Http\Controllers;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;
use Modules\TaxModule\Models\SystemTaxSetup;
use Modules\TaxModule\Models\Tax;
use Modules\TaxModule\Models\TaxAdditionalSetup;
use Modules\TaxModule\Services\CalculateTaxService;

class SystemTaxVatSetupController extends Controller
{
    private const TYPE_MAP = [
        'vendor' => 'vendor',
        'parcel' => 'parcel',
        'rental' => 'rental_provider',
        'rental_provider' => 'rental_provider',
        'ride-share' => 'ride_module',
        'ride_module' => 'ride_module',
        'service' => 'service_provider',
        'service_provider' => 'service_provider',
    ];

    private const ADDITIONAL_CHARGE_TYPES = [
        'vendor' => ['additional_charge', 'extra_packaging'],
        'parcel' => ['additional_charge'],
    ];

    public function index(Request $request): Response
    {
        $rawType = (string) $request->query('type', 'vendor');
        $taxPayer = self::TYPE_MAP[$rawType] ?? 'vendor';
        $countryCode = trim((string) $request->query('country_code', ''));

        $setup = SystemTaxSetup::query()
            ->where('tax_payer', $taxPayer)
            ->when($countryCode !== '', fn ($q) => $q->where('country_code', strtoupper($countryCode)), fn ($q) => $q->orderByDesc('is_default'))
            ->first();

        $additionalSetups = $setup
            ? TaxAdditionalSetup::query()->where('system_tax_setup_id', $setup->id)->get()
            : collect();

        if ($setup) {
            $setup->setAttribute('tax_ids_decoded', CalculateTaxService::decodeTaxIds($setup->tax_ids));
            $setup->setAttribute('additional_data', $additionalSetups->map(function (TaxAdditionalSetup $row) {
                $row->setAttribute('tax_ids_decoded', CalculateTaxService::decodeTaxIds($row->tax_ids));

                return $row;
            }));
        }

        $taxVats = Tax::query()
            ->where('is_active', true)
            ->when($countryCode !== '', fn ($q) => $q->where('country_code', strtoupper($countryCode)))
            ->orderByDesc('id')
            ->get(['id', 'name', 'tax_rate', 'country_code', 'is_default']);

        return Inertia::render('Tax/SystemSetup', [
            'taxPayer' => $taxPayer,
            'systemTaxVat' => $setup,
            'taxVats' => $taxVats,
            'additionalChargeKeys' => self::ADDITIONAL_CHARGE_TYPES[$taxPayer] ?? ['additional_charge'],
            'filters' => [
                'type' => $rawType,
                'country_code' => $countryCode,
            ],
        ]);
    }

    public function store(Request $request): RedirectResponse|JsonResponse
    {
        $data = $request->validate([
            'system_tax_id' => ['nullable', 'integer', 'exists:system_tax_setups,id'],
            'tax_payer' => ['nullable', 'string', 'in:vendor,parcel,rental_provider,ride_module,service_provider'],
            'tax_type' => ['required', 'string', 'in:order_wise,product_wise,category_wise,trip_wise,ride_wise,booking_wise'],
            'tax_status' => ['nullable', 'string', 'in:include,exclude'],
            'is_included' => ['nullable', 'boolean'],
            'is_active' => ['nullable', 'boolean'],
            'country_code' => ['nullable', 'string', 'max:20'],
            'tax_ids' => ['nullable', 'array'],
            'tax_ids.*' => ['integer', 'exists:taxes,id'],
            'additional' => ['nullable', 'array'],
            'additional_status' => ['nullable', 'array'],
        ]);

        $taxPayer = (string) ($data['tax_payer'] ?? 'vendor');
        $isIncluded = array_key_exists('is_included', $data)
            ? (bool) $data['is_included']
            : (($data['tax_status'] ?? 'exclude') === 'include');

        $taxIds = array_values(array_unique(array_map('intval', $data['tax_ids'] ?? [])));

        if (! $isIncluded && in_array($data['tax_type'], ['order_wise', 'trip_wise', 'booking_wise'], true) && $taxIds === []) {
            throw ValidationException::withMessages([
                'tax_ids' => ['At least one tax rate is required for order-wise tax when tax is excluded from prices.'],
            ]);
        }

        $setup = DB::transaction(function () use ($data, $taxPayer, $isIncluded, $taxIds): SystemTaxSetup {
            $countryCode = ! empty($data['country_code']) ? strtoupper(trim((string) $data['country_code'])) : null;

            $setup = ! empty($data['system_tax_id'])
                ? SystemTaxSetup::query()->findOrFail((int) $data['system_tax_id'])
                : SystemTaxSetup::query()
                    ->where('tax_payer', $taxPayer)
                    ->when($countryCode !== null, fn ($q) => $q->where('country_code', $countryCode), fn ($q) => $q->orderByDesc('is_default'))
                    ->first();

            if (! $setup) {
                $setup = new SystemTaxSetup();
                $setup->tax_payer = $taxPayer;
                $setup->is_default = $countryCode === null;
                $setup->is_active = array_key_exists('is_active', $data) ? (bool) $data['is_active'] : true;
            } elseif (array_key_exists('is_active', $data)) {
                $setup->is_active = (bool) $data['is_active'];
            }

            $setup->tax_type = $data['tax_type'];
            $setup->country_code = $countryCode ?? $setup->country_code;
            $setup->is_included = $isIncluded;
            $setup->tax_ids = json_encode($taxIds);
            $setup->save();

            $additionalKeys = self::ADDITIONAL_CHARGE_TYPES[$setup->tax_payer] ?? ['additional_charge'];
            foreach ($additionalKeys as $key) {
                $addRow = TaxAdditionalSetup::query()
                    ->where('system_tax_setup_id', $setup->id)
                    ->where('name', $key)
                    ->first() ?? new TaxAdditionalSetup([
                        'system_tax_setup_id' => $setup->id,
                        'name' => $key,
                    ]);

                $structured = $data['additional'][$key] ?? null;
                if (is_array($structured) && (array_key_exists('tax_ids', $structured) || array_key_exists('is_active', $structured))) {
                    $addRow->is_active = (bool) ($structured['is_active'] ?? false);
                    $addRow->tax_ids = json_encode(array_values(array_map('intval', $structured['tax_ids'] ?? [])));
                    $addRow->save();
                } elseif (isset($data['additional'][$key]) || isset($data['additional_status'][$key])) {
                    $addRow->is_active = ! empty($data['additional_status'][$key]);
                    $addRow->tax_ids = json_encode(array_values(array_map('intval', (array) ($data['additional'][$key] ?? []))));
                    $addRow->save();
                }
            }

            $setup->setAttribute('tax_ids_decoded', $taxIds);

            return $setup;
        });

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'ok' => true,
                'message' => 'System tax setup updated successfully.',
                'system_tax_setup' => $setup,
            ]);
        }

        return back()->with('success', 'System tax setup updated successfully.');
    }

    public function vendorStatus(Request $request): RedirectResponse|JsonResponse
    {
        $data = $request->validate([
            'id' => ['nullable', 'integer', 'exists:system_tax_setups,id'],
            'type' => ['nullable', 'string', 'in:vendor,parcel,rental,rental_provider,ride-share,ride_module,service,service_provider'],
            'tax_payer' => ['nullable', 'string', 'in:vendor,parcel,rental_provider,ride_module,service_provider'],
            'country_code' => ['nullable', 'string', 'max:20'],
            'is_active' => ['nullable', 'boolean'],
            'status' => ['nullable', 'boolean'],
        ]);

        $rawType = (string) ($data['tax_payer'] ?? $data['type'] ?? 'vendor');
        $taxPayer = self::TYPE_MAP[$rawType] ?? 'vendor';
        $countryCode = ! empty($data['country_code']) ? strtoupper(trim((string) $data['country_code'])) : null;

        $setup = ! empty($data['id'])
            ? SystemTaxSetup::query()->findOrFail((int) $data['id'])
            : SystemTaxSetup::query()
                ->where('tax_payer', $taxPayer)
                ->when($countryCode !== null, fn ($q) => $q->where('country_code', $countryCode), fn ($q) => $q->orderByDesc('is_default'))
                ->first();

        if (! $setup) {
            $setup = new SystemTaxSetup();
            $setup->tax_payer = $taxPayer;
            $setup->tax_type = 'order_wise';
            $setup->country_code = $countryCode;
            $setup->is_default = $countryCode === null;
            $setup->is_included = false;
            $setup->is_active = false;
            $setup->tax_ids = json_encode([]);
        }

        if (array_key_exists('is_active', $data)) {
            $setup->is_active = (bool) $data['is_active'];
        } elseif (array_key_exists('status', $data)) {
            $setup->is_active = (bool) $data['status'];
        } else {
            $setup->is_active = ! $setup->is_active;
        }

        $setup->save();

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'ok' => true,
                'id' => $setup->id,
                'status' => $setup->is_active,
                'is_active' => $setup->is_active,
                'message' => 'System tax status updated.',
            ]);
        }

        return back()->with('success', 'System tax status updated.');
    }

    private function wantsRawJson(Request $request): bool
    {
        return $request->expectsJson() && ! $request->header('X-Inertia');
    }
}
