import { Head, Link, useForm } from '@inertiajs/react';
import { ArrowLeft, Save } from 'lucide-react';
import { useMemo, type FormEvent } from 'react';
import { FormField, FormSection } from '@/components/ui/FormSection';
import { AdminShell } from '@/layouts/AdminShell';
import type { ModuleSummary } from '@/types';

interface StoreRecord {
    id: number;
    name: string;
    phone: string;
    email?: string | null;
    address?: string | null;
    latitude?: string | number | null;
    longitude?: string | number | null;
    vendor_id: number;
    module_id: number;
    zone_id: number;
    area_id?: number | null;
    zip_code_id?: number | null;
    store_business_model?: 'commission' | 'subscription' | string;
    comission?: number | null;
    package_id?: number | null;
    minimum_order?: number | null;
    tax?: number | null;
    delivery_time?: string | null;
    self_delivery_system?: boolean;
    minimum_shipping_charge?: number | null;
    per_km_shipping_charge?: number | null;
    maximum_shipping_charge?: number | null;
    tin?: string | null;
    tin_expire_date?: string | null;
}

interface StoreFormProps {
    store?: StoreRecord | null;
    vendors: Array<{ id: number; f_name?: string | null; l_name?: string | null; phone?: string | null }>;
    modules: ModuleSummary[];
    zones: Array<{ id: number; name: string }>;
    areas?: Array<{ id: number; name: string; zone_id: number }>;
    zipCodes?: Array<{ id: number; zip_code?: string; code?: string; area_id?: number | null; zone_id?: number | null }>;
    packages?: Array<{ id: number; package_name: string; price: number; validity: number; module_type?: string | null }>;
    defaultVendorId?: number | null;
}

function parseDeliveryTime(raw?: string | null): { min: string; max: string; unit: string } {
    if (!raw) return { min: '20', max: '40', unit: 'min' };
    const match = raw.match(/(\d+)\s*-\s*(\d+)\s*(\w*)/);
    if (!match) return { min: '20', max: '40', unit: 'min' };
    return { min: match[1], max: match[2], unit: match[3] || 'min' };
}

export default function Form({
    store = null,
    vendors = [],
    modules = [],
    zones = [],
    areas = [],
    zipCodes = [],
    packages = [],
    defaultVendorId = null,
}: StoreFormProps) {
    const isEdit = Boolean(store?.id);
    const parsedTime = parseDeliveryTime(store?.delivery_time);

    const form = useForm({
        vendor_id: store?.vendor_id
            ? String(store.vendor_id)
            : defaultVendorId
              ? String(defaultVendorId)
              : vendors[0]?.id
                ? String(vendors[0].id)
                : '',
        module_id: store?.module_id ? String(store.module_id) : modules[0]?.id ? String(modules[0].id) : '',
        zone_id: store?.zone_id ? String(store.zone_id) : zones[0]?.id ? String(zones[0].id) : '',
        area_id: store?.area_id ? String(store.area_id) : '',
        zip_code_id: store?.zip_code_id ? String(store.zip_code_id) : '',
        name: store?.name ?? '',
        phone: store?.phone ?? '',
        email: store?.email ?? '',
        address: store?.address ?? '',
        latitude: store?.latitude ? String(store.latitude) : '1.3521',
        longitude: store?.longitude ? String(store.longitude) : '103.8198',
        minimum_delivery_time: parsedTime.min,
        maximum_delivery_time: parsedTime.max,
        delivery_time_type: parsedTime.unit,
        minimum_order: store?.minimum_order !== undefined && store?.minimum_order !== null ? String(store.minimum_order) : '0',
        tax: store?.tax !== undefined && store?.tax !== null ? String(store.tax) : '9',
        store_business_model: store?.store_business_model ?? 'commission',
        comission: store?.comission !== undefined && store?.comission !== null ? String(store.comission) : '10',
        package_id: store?.package_id ? String(store.package_id) : packages[0]?.id ? String(packages[0].id) : '',
        self_delivery_system: Boolean(store?.self_delivery_system ?? false),
        minimum_shipping_charge:
            store?.minimum_shipping_charge !== undefined && store?.minimum_shipping_charge !== null
                ? String(store.minimum_shipping_charge)
                : '3.00',
        per_km_shipping_charge:
            store?.per_km_shipping_charge !== undefined && store?.per_km_shipping_charge !== null
                ? String(store.per_km_shipping_charge)
                : '1.00',
        maximum_shipping_charge:
            store?.maximum_shipping_charge !== undefined && store?.maximum_shipping_charge !== null
                ? String(store.maximum_shipping_charge)
                : '',
        tin: store?.tin ?? '',
        tin_expire_date: store?.tin_expire_date ?? '',
        logo: null as File | null,
        cover_photo: null as File | null,
    });

    const filteredAreas = useMemo(() => {
        if (!form.data.zone_id) return areas;
        return areas.filter((a) => String(a.zone_id) === form.data.zone_id);
    }, [areas, form.data.zone_id]);

    const filteredZips = useMemo(() => {
        if (form.data.area_id) {
            return zipCodes.filter((z) => !z.area_id || String(z.area_id) === form.data.area_id);
        }
        if (form.data.zone_id) {
            return zipCodes.filter((z) => !z.zone_id || String(z.zone_id) === form.data.zone_id);
        }
        return zipCodes;
    }, [zipCodes, form.data.area_id, form.data.zone_id]);

    const submit = (e: FormEvent) => {
        e.preventDefault();
        form.transform((data) => ({
            ...data,
            delivery_time: `${data.minimum_delivery_time}-${data.maximum_delivery_time} ${data.delivery_time_type}`,
        }));
        if (isEdit && store) {
            form.post(`/admin/store/update/${store.id}`, { forceFormData: true });
        } else {
            form.post('/admin/store/store', { forceFormData: true });
        }
    };

    return (
        <AdminShell
            title={isEdit ? `Edit Store: ${store?.name}` : 'Add New Store'}
            subtitle="Configure store placement in Singapore zones, area & postal code, commission vs subscription model, and self-delivery rates."
            actions={
                <Link
                    href="/admin/store/list"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Back to Stores
                </Link>
            }
        >
            <Head title={isEdit ? `Edit ${store?.name}` : 'Add Store'} />

            <form onSubmit={submit} className="space-y-5">
                <FormSection title="Store Ownership & Identity" columns={3}>
                    <FormField name="vendor_id" label="Vendor Account" required error={form.errors.vendor_id}>
                        <select
                            id="vendor_id"
                            disabled={isEdit}
                            value={form.data.vendor_id}
                            onChange={(e) => form.setData('vendor_id', e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none disabled:bg-slate-100"
                        >
                            <option value="">Select Vendor</option>
                            {vendors.map((v) => (
                                <option key={v.id} value={v.id}>
                                    {`${v.f_name ?? ''} ${v.l_name ?? ''}`.trim()} {v.phone ? `(${v.phone})` : ''}
                                </option>
                            ))}
                        </select>
                    </FormField>

                    <FormField name="module_id" label="Business Module" required error={form.errors.module_id}>
                        <select
                            id="module_id"
                            disabled={isEdit}
                            value={form.data.module_id}
                            onChange={(e) => form.setData('module_id', e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none disabled:bg-slate-100"
                        >
                            <option value="">Select Module</option>
                            {modules.map((m) => (
                                <option key={m.id} value={m.id}>
                                    {m.module_name} ({m.module_type})
                                </option>
                            ))}
                        </select>
                    </FormField>

                    <FormField name="name" label="Store Name" required error={form.errors.name}>
                        <input
                            id="name"
                            type="text"
                            required
                            value={form.data.name}
                            onChange={(e) => form.setData('name', e.target.value)}
                            placeholder="Dawood Provision Tampines"
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                        />
                    </FormField>

                    <FormField name="phone" label="Store Phone" required error={form.errors.phone}>
                        <input
                            id="phone"
                            type="text"
                            required
                            value={form.data.phone}
                            onChange={(e) => form.setData('phone', e.target.value)}
                            placeholder="+6561234567"
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                        />
                    </FormField>

                    <FormField name="email" label="Store Email" error={form.errors.email}>
                        <input
                            id="email"
                            type="email"
                            value={form.data.email}
                            onChange={(e) => form.setData('email', e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                        />
                    </FormField>

                    <FormField name="tax" label="GST / Tax (%)" error={form.errors.tax}>
                        <input
                            id="tax"
                            type="number"
                            step="0.01"
                            min="0"
                            value={form.data.tax}
                            onChange={(e) => form.setData('tax', e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                        />
                    </FormField>
                </FormSection>

                <FormSection title="Singapore Location, Area & Postal Code" columns={3}>
                    <FormField name="zone_id" label="Singapore Zone" required error={form.errors.zone_id}>
                        <select
                            id="zone_id"
                            required
                            value={form.data.zone_id}
                            onChange={(e) => {
                                form.setData({
                                    ...form.data,
                                    zone_id: e.target.value,
                                    area_id: '',
                                    zip_code_id: '',
                                });
                            }}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                        >
                            <option value="">Select Zone</option>
                            {zones.map((z) => (
                                <option key={z.id} value={z.id}>
                                    {z.name}
                                </option>
                            ))}
                        </select>
                    </FormField>

                    <FormField name="area_id" label="Singapore Area" error={form.errors.area_id}>
                        <select
                            id="area_id"
                            value={form.data.area_id}
                            onChange={(e) => {
                                form.setData({
                                    ...form.data,
                                    area_id: e.target.value,
                                    zip_code_id: '',
                                });
                            }}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                        >
                            <option value="">Select Area (Optional)</option>
                            {filteredAreas.map((a) => (
                                <option key={a.id} value={a.id}>
                                    {a.name}
                                </option>
                            ))}
                        </select>
                    </FormField>

                    <FormField name="zip_code_id" label="Postal / Zip Code" error={form.errors.zip_code_id}>
                        <select
                            id="zip_code_id"
                            value={form.data.zip_code_id}
                            onChange={(e) => form.setData('zip_code_id', e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                        >
                            <option value="">Select Postal Code (Optional)</option>
                            {filteredZips.map((z) => (
                                <option key={z.id} value={z.id}>
                                    {z.zip_code ?? z.code ?? `#${z.id}`}
                                </option>
                            ))}
                        </select>
                    </FormField>

                    <FormField name="address" label="Street Address" required error={form.errors.address} className="md:col-span-3">
                        <input
                            id="address"
                            type="text"
                            required
                            value={form.data.address}
                            onChange={(e) => form.setData('address', e.target.value)}
                            placeholder="10 Tampines Central 1, Singapore 529536"
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                        />
                    </FormField>

                    <FormField name="latitude" label="Latitude" error={form.errors.latitude}>
                        <input
                            id="latitude"
                            type="text"
                            value={form.data.latitude}
                            onChange={(e) => form.setData('latitude', e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-teal-700 focus:outline-none"
                        />
                    </FormField>

                    <FormField name="longitude" label="Longitude" error={form.errors.longitude}>
                        <input
                            id="longitude"
                            type="text"
                            value={form.data.longitude}
                            onChange={(e) => form.setData('longitude', e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-teal-700 focus:outline-none"
                        />
                    </FormField>

                    <FormField name="minimum_order" label="Minimum Order (S$)" error={form.errors.minimum_order}>
                        <input
                            id="minimum_order"
                            type="number"
                            step="0.01"
                            min="0"
                            value={form.data.minimum_order}
                            onChange={(e) => form.setData('minimum_order', e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                        />
                    </FormField>
                </FormSection>

                <FormSection title="Business Plan (Commission vs Subscription) & Delivery Timing" columns={3}>
                    <FormField name="store_business_model" label="Business Model" required error={form.errors.store_business_model}>
                        <select
                            id="store_business_model"
                            value={form.data.store_business_model}
                            onChange={(e) => form.setData('store_business_model', e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                        >
                            <option value="commission">Commission Based</option>
                            <option value="subscription">Subscription Package</option>
                        </select>
                    </FormField>

                    {form.data.store_business_model === 'commission' ? (
                        <FormField name="comission" label="Admin Commission (%)" required error={form.errors.comission}>
                            <input
                                id="comission"
                                type="number"
                                step="0.01"
                                min="0"
                                max="100"
                                value={form.data.comission}
                                onChange={(e) => form.setData('comission', e.target.value)}
                                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                            />
                        </FormField>
                    ) : (
                        <FormField name="package_id" label="Subscription Package" required error={form.errors.package_id}>
                            <select
                                id="package_id"
                                value={form.data.package_id}
                                onChange={(e) => form.setData('package_id', e.target.value)}
                                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                            >
                                <option value="">Select Package</option>
                                {packages.map((pkg) => (
                                    <option key={pkg.id} value={pkg.id}>
                                        {pkg.package_name} (S${pkg.price} / {pkg.validity}d)
                                    </option>
                                ))}
                            </select>
                        </FormField>
                    )}

                    <div className="grid grid-cols-3 gap-2">
                        <FormField name="minimum_delivery_time" label="Min Time" error={form.errors.minimum_delivery_time}>
                            <input
                                id="minimum_delivery_time"
                                type="number"
                                min="1"
                                value={form.data.minimum_delivery_time}
                                onChange={(e) => form.setData('minimum_delivery_time', e.target.value)}
                                className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm"
                            />
                        </FormField>
                        <FormField name="maximum_delivery_time" label="Max Time" error={form.errors.maximum_delivery_time}>
                            <input
                                id="maximum_delivery_time"
                                type="number"
                                min="1"
                                value={form.data.maximum_delivery_time}
                                onChange={(e) => form.setData('maximum_delivery_time', e.target.value)}
                                className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm"
                            />
                        </FormField>
                        <FormField name="delivery_time_type" label="Unit">
                            <select
                                id="delivery_time_type"
                                value={form.data.delivery_time_type}
                                onChange={(e) => form.setData('delivery_time_type', e.target.value)}
                                className="w-full rounded-lg border border-slate-300 px-2 py-2 text-sm"
                            >
                                <option value="min">Min</option>
                                <option value="hours">Hours</option>
                                <option value="days">Days</option>
                            </select>
                        </FormField>
                    </div>
                </FormSection>

                <FormSection
                    title="Self-Delivery Rates & Media"
                    description="Enable store-managed delivery fees if this store uses its own riders."
                    columns={3}
                >
                    <div className="md:col-span-3 flex items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
                        <input
                            id="self_delivery_system"
                            type="checkbox"
                            checked={form.data.self_delivery_system}
                            onChange={(e) => form.setData('self_delivery_system', e.target.checked)}
                            className="h-4 w-4 rounded border-slate-300 text-teal-700 focus:ring-teal-700"
                        />
                        <label htmlFor="self_delivery_system" className="text-sm font-medium text-slate-800">
                            Enable Self-Delivery System for this store
                        </label>
                    </div>

                    {form.data.self_delivery_system && (
                        <>
                            <FormField
                                name="minimum_shipping_charge"
                                label="Minimum Shipping Charge (S$)"
                                error={form.errors.minimum_shipping_charge}
                            >
                                <input
                                    id="minimum_shipping_charge"
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    value={form.data.minimum_shipping_charge}
                                    onChange={(e) => form.setData('minimum_shipping_charge', e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                />
                            </FormField>
                            <FormField
                                name="per_km_shipping_charge"
                                label="Per KM Charge (S$)"
                                error={form.errors.per_km_shipping_charge}
                            >
                                <input
                                    id="per_km_shipping_charge"
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    value={form.data.per_km_shipping_charge}
                                    onChange={(e) => form.setData('per_km_shipping_charge', e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                />
                            </FormField>
                            <FormField
                                name="maximum_shipping_charge"
                                label="Max Shipping Charge (S$)"
                                error={form.errors.maximum_shipping_charge}
                            >
                                <input
                                    id="maximum_shipping_charge"
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    value={form.data.maximum_shipping_charge}
                                    onChange={(e) => form.setData('maximum_shipping_charge', e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                />
                            </FormField>
                        </>
                    )}

                    <FormField name="tin" label="UEN / TIN Number" error={form.errors.tin}>
                        <input
                            id="tin"
                            type="text"
                            value={form.data.tin}
                            onChange={(e) => form.setData('tin', e.target.value)}
                            placeholder="Singapore UEN / GST Reg"
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                    </FormField>

                    <FormField name="logo" label="Store Logo" error={form.errors.logo}>
                        <input
                            id="logo"
                            type="file"
                            accept="image/*"
                            onChange={(e) => form.setData('logo', e.target.files?.[0] ?? null)}
                            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                        />
                    </FormField>

                    <FormField name="cover_photo" label="Cover Photo" error={form.errors.cover_photo}>
                        <input
                            id="cover_photo"
                            type="file"
                            accept="image/*"
                            onChange={(e) => form.setData('cover_photo', e.target.files?.[0] ?? null)}
                            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                        />
                    </FormField>
                </FormSection>

                <div className="flex items-center justify-end gap-2">
                    <Link
                        href="/admin/store/list"
                        className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                    >
                        Cancel
                    </Link>
                    <button
                        type="submit"
                        disabled={form.processing}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-5 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                    >
                        <Save className="h-4 w-4" />
                        {form.processing ? 'Saving...' : isEdit ? 'Update Store' : 'Create Store'}
                    </button>
                </div>
            </form>
        </AdminShell>
    );
}
