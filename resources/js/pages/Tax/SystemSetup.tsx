import { Head, router } from '@inertiajs/react';
import axios from 'axios';
import {
    AlertTriangle,
    CheckCircle2,
    Info,
    Loader2,
    Package,
    Receipt,
    Settings2,
    Truck,
} from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { FormField, FormSection } from '@/components/ui/FormSection';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { StatusToggle } from '@/components/ui/StatusToggle';
import { useToast } from '@/components/ui/ToastProvider';
import { AdminShell } from '@/layouts/AdminShell';

type TaxType = 'order_wise' | 'product_wise' | 'category_wise';
type TaxPayer = 'vendor' | 'parcel';

interface TaxRateOption {
    id: number;
    name: string;
    tax_rate: number;
}

interface TaxAdditionalSetupRow {
    id?: number;
    name: string;
    system_tax_setup_id?: number;
    tax_ids?: number[] | string | null;
    is_active: boolean;
}

interface SystemTaxSetupRecord {
    id: number;
    tax_type: string;
    country_code?: string | null;
    tax_payer: string;
    tax_ids?: number[] | string | null;
    is_default?: boolean;
    is_active: boolean;
    is_included: boolean;
    additional_data?: TaxAdditionalSetupRow[];
    additionalData?: TaxAdditionalSetupRow[];
}

interface SystemSetupProps {
    systemTaxVat?: SystemTaxSetupRecord | null;
    setup?: SystemTaxSetupRecord | null;
    taxVats?: TaxRateOption[];
    taxes?: TaxRateOption[];
    tax_payer?: string;
    taxPayer?: string;
    systemData?: {
        additional_tax?: string[];
        additional_tax_parcel?: string[];
        tax_calculate_on?: string[];
        tax_calculate_on_parcel?: string[];
    };
    additionalChargeKeys?: string[];
}

const DEFAULT_ADDITIONAL_CHARGES = ['tax_on_delivery_charge', 'tax_on_packaging_charge'];

function extractAxiosError(err: unknown, fallback: string): string {
    if (axios.isAxiosError(err)) {
        const data = err.response?.data as { message?: string; errors?: Record<string, string[]> } | undefined;
        if (data?.errors) {
            const first = Object.keys(data.errors)[0];
            if (first && data.errors[first]?.[0]) return data.errors[first][0];
        }
        if (data?.message) return data.message;
    }
    return err instanceof Error ? err.message : fallback;
}

function parseTaxIds(raw: number[] | string | null | undefined): number[] {
    if (!raw) return [];
    if (Array.isArray(raw)) return raw.map(Number).filter((n) => Number.isFinite(n));
    try {
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed.map(Number).filter((n) => Number.isFinite(n)) : [];
    } catch {
        return [];
    }
}

function formatChargeLabel(key: string): string {
    return key
        .replace(/^tax_on_/, '')
        .replace(/_/g, ' ')
        .replace(/\b\w/g, (c) => c.toUpperCase());
}

function SystemSetupContent({
    systemTaxVat,
    setup,
    taxVats,
    taxes,
    tax_payer,
    taxPayer,
    systemData,
    additionalChargeKeys,
}: SystemSetupProps) {
    const toast = useToast();
    const record = systemTaxVat ?? setup ?? null;
    const activeTaxRates = taxVats ?? taxes ?? [];
    const currentPayer: TaxPayer = (tax_payer ?? taxPayer) === 'parcel' ? 'parcel' : 'vendor';

    const chargeKeys = useMemo(() => {
        if (additionalChargeKeys && additionalChargeKeys.length > 0) return additionalChargeKeys;
        if (currentPayer === 'parcel' && systemData?.additional_tax_parcel?.length) {
            return systemData.additional_tax_parcel;
        }
        if (systemData?.additional_tax?.length) return systemData.additional_tax;
        const fromRecord = (record?.additional_data ?? record?.additionalData ?? []).map((a) => a.name);
        return fromRecord.length > 0 ? fromRecord : DEFAULT_ADDITIONAL_CHARGES;
    }, [additionalChargeKeys, currentPayer, systemData, record]);

    const taxTypeOptions: TaxType[] = useMemo(() => {
        const raw =
            currentPayer === 'parcel'
                ? systemData?.tax_calculate_on_parcel ?? ['order_wise']
                : systemData?.tax_calculate_on ?? ['order_wise', 'product_wise', 'category_wise'];
        const filtered = raw.filter(
            (t): t is TaxType => t === 'order_wise' || t === 'product_wise' || t === 'category_wise',
        );
        return filtered.length > 0 ? filtered : ['order_wise', 'product_wise', 'category_wise'];
    }, [currentPayer, systemData]);

    const [vatEnabled, setVatEnabled] = useState(Boolean(record?.is_active));
    const [isIncluded, setIsIncluded] = useState(record ? Boolean(record.is_included) : true);
    const [taxType, setTaxType] = useState<TaxType>(
        (record?.tax_type as TaxType) || 'order_wise',
    );
    const [selectedTaxIds, setSelectedTaxIds] = useState<number[]>(parseTaxIds(record?.tax_ids));
    const [additionalState, setAdditionalState] = useState<
        Record<string, { is_active: boolean; tax_ids: number[] }>
    >({});
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        setVatEnabled(Boolean(record?.is_active));
        setIsIncluded(record ? Boolean(record.is_included) : true);
        setTaxType(
            record?.tax_type === 'product_wise' || record?.tax_type === 'category_wise'
                ? record.tax_type
                : 'order_wise',
        );
        setSelectedTaxIds(parseTaxIds(record?.tax_ids));

        const existingRows = record?.additional_data ?? record?.additionalData ?? [];
        const initAdditional: Record<string, { is_active: boolean; tax_ids: number[] }> = {};
        chargeKeys.forEach((key) => {
            const match = existingRows.find((r) => r.name === key);
            initAdditional[key] = {
                is_active: Boolean(match?.is_active),
                tax_ids: parseTaxIds(match?.tax_ids),
            };
        });
        setAdditionalState(initAdditional);
    }, [record, chargeKeys]);

    const switchPayerTab = (payer: TaxPayer) => {
        router.get('/taxvat/system-taxvat', { type: payer }, { preserveState: false });
    };

    const toggleOrderTaxId = (id: number) => {
        setSelectedTaxIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
    };

    const toggleAdditionalActive = (key: string) => {
        setAdditionalState((prev) => ({
            ...prev,
            [key]: {
                is_active: !(prev[key]?.is_active ?? false),
                tax_ids: prev[key]?.tax_ids ?? [],
            },
        }));
    };

    const toggleAdditionalTaxId = (key: string, id: number) => {
        setAdditionalState((prev) => {
            const cur = prev[key] ?? { is_active: false, tax_ids: [] };
            const nextIds = cur.tax_ids.includes(id)
                ? cur.tax_ids.filter((x) => x !== id)
                : [...cur.tax_ids, id];
            return { ...prev, [key]: { ...cur, tax_ids: nextIds } };
        });
    };

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        if (!isIncluded && taxType === 'order_wise' && selectedTaxIds.length === 0) {
            toast.error('Select a tax rate', 'Order-wise exclusive tax requires at least one active Tax / VAT rate.');
            return;
        }

        const additionalStatusPayload: Record<string, number> = {};
        const additionalTaxIdsPayload: Record<string, number[]> = {};
        chargeKeys.forEach((key) => {
            const item = additionalState[key] ?? { is_active: false, tax_ids: [] };
            if (item.is_active) additionalStatusPayload[key] = 1;
            additionalTaxIdsPayload[key] = item.tax_ids;
        });

        setSaving(true);
        try {
            await axios.put('/taxvat/system-taxvat', {
                system_tax_id: record?.id ?? null,
                tax_payer: currentPayer,
                country_code: record?.country_code ?? null,
                is_included: isIncluded ? 1 : 0,
                tax_status: isIncluded ? 'include' : 'exclude',
                tax_type: taxType,
                tax_ids: selectedTaxIds,
                additional_status: additionalStatusPayload,
                additional: additionalTaxIdsPayload,
            });
            toast.success('System tax setup saved', 'Tax calculation preferences updated.');
            router.reload();
        } catch (err) {
            toast.error('Save failed', extractAxiosError(err, 'Unable to save system tax setup.'));
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="space-y-6">
            {/* Module Tabs */}
            <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
                <button
                    type="button"
                    onClick={() => switchPayerTab('vendor')}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold ${
                        currentPayer === 'vendor'
                            ? 'bg-teal-700 text-white'
                            : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                >
                    <Package className="h-3.5 w-3.5" />
                    Order & Store Module
                </button>
                <button
                    type="button"
                    onClick={() => switchPayerTab('parcel')}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold ${
                        currentPayer === 'parcel'
                            ? 'bg-teal-700 text-white'
                            : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                >
                    <Truck className="h-3.5 w-3.5" />
                    Parcel Module
                </button>
            </div>

            {/* Master Vendor / System VAT Enable Card */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-teal-50 text-teal-700">
                        <Settings2 className="h-5 w-5" />
                    </div>
                    <div>
                        <div className="flex items-center gap-2">
                            <h2 className="text-sm font-semibold text-slate-900">
                                {currentPayer === 'parcel' ? 'Parcel Tax / VAT Engine' : 'Vendor & Order Tax / VAT Engine'}
                            </h2>
                            <StatusBadge status={vatEnabled ? 'approved' : 'offline'} label={vatEnabled ? 'Active' : 'Disabled'} />
                        </div>
                        <p className="mt-0.5 text-xs text-slate-500">
                            Toggle to enable or disable automatic VAT/GST calculation and tax reporting for this module.
                        </p>
                    </div>
                </div>

                <div className="flex items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 px-4 py-2.5">
                    <span className="text-xs font-semibold text-slate-700">Vendor VAT Status</span>
                    <StatusToggle
                        checked={vatEnabled}
                        label="Toggle Vendor Tax / VAT Calculation"
                        confirm={{
                            title: vatEnabled ? 'Turn Off Tax Calculation?' : 'Turn On Tax Calculation?',
                            description:
                                'Turning tax calculation ON or OFF immediately impacts checkout tax calculation and VAT reports.',
                            confirmLabel: vatEnabled ? 'Turn Off' : 'Turn On',
                        }}
                        onToggle={async (next) => {
                            try {
                                await axios.post('/taxvat/system-taxvat-vendor-status', {
                                    id: record?.id ?? null,
                                    type: currentPayer,
                                    country_code: record?.country_code ?? null,
                                    tax_type: taxType,
                                });
                                setVatEnabled(next);
                                toast.success('Vendor VAT status updated');
                                router.reload();
                            } catch (err) {
                                throw new Error(extractAxiosError(err, 'Unable to toggle VAT status.'));
                            }
                        }}
                    />
                </div>
            </div>

            <form
                onSubmit={submit}
                className={`space-y-5 transition-opacity ${vatEnabled ? 'opacity-100' : 'opacity-60 pointer-events-none'}`}
            >
                {/* Inclusive vs Exclusive Mode */}
                <FormSection
                    title="Tax Calculation Mode"
                    description={`Choose whether ${currentPayer === 'parcel' ? 'parcel fees' : 'product prices'} already include tax or have tax added on top.`}
                    columns={2}
                >
                    <label
                        className={`flex items-start gap-3 rounded-xl border p-4 cursor-pointer transition-colors ${
                            isIncluded
                                ? 'border-teal-700 bg-teal-50/50 ring-1 ring-teal-700'
                                : 'border-slate-200 hover:bg-slate-50'
                        }`}
                    >
                        <input
                            type="radio"
                            name="is_included"
                            checked={isIncluded}
                            onChange={() => setIsIncluded(true)}
                            className="mt-0.5 h-4 w-4 text-teal-700 focus:ring-teal-700"
                        />
                        <div>
                            <p className="text-sm font-semibold text-slate-900">Tax Inclusive</p>
                            <p className="mt-0.5 text-xs text-slate-500">
                                Displayed price already includes tax (extracted via <code className="font-mono">amount * rate / (100 + rate)</code>).
                            </p>
                        </div>
                    </label>

                    <label
                        className={`flex items-start gap-3 rounded-xl border p-4 cursor-pointer transition-colors ${
                            !isIncluded
                                ? 'border-teal-700 bg-teal-50/50 ring-1 ring-teal-700'
                                : 'border-slate-200 hover:bg-slate-50'
                        }`}
                    >
                        <input
                            type="radio"
                            name="is_included"
                            checked={!isIncluded}
                            onChange={() => setIsIncluded(false)}
                            className="mt-0.5 h-4 w-4 text-teal-700 focus:ring-teal-700"
                        />
                        <div>
                            <p className="text-sm font-semibold text-slate-900">Tax Exclusive</p>
                            <p className="mt-0.5 text-xs text-slate-500">
                                Tax is added on top of prices (<code className="font-mono">amount * rate / 100</code>) by order, product, or category.
                            </p>
                        </div>
                    </label>
                </FormSection>

                {/* Basic Tax Type & Rates Setup (enabled when Exclusive) */}
                <div className={isIncluded ? 'opacity-60 pointer-events-none' : ''}>
                    <FormSection
                        title="Basic Tax Setup"
                        description="Select how tax is resolved when calculating exclusive tax."
                        columns={1}
                    >
                        <FormField name="tax_type" label="Tax Calculation Scope" required>
                            <select
                                id="tax_type"
                                value={taxType}
                                onChange={(e) => setTaxType(e.target.value as TaxType)}
                                className="w-full max-w-md rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                            >
                                {taxTypeOptions.map((opt) => (
                                    <option key={opt} value={opt}>
                                        {opt === 'order_wise'
                                            ? 'Order-Wise (Global Order Tax)'
                                            : opt === 'product_wise'
                                              ? 'Product-Wise (Per Item Tax)'
                                              : 'Category-Wise (Per Category Tax)'}
                                    </option>
                                ))}
                            </select>
                        </FormField>

                        {taxType === 'order_wise' && (
                            <FormField
                                name="tax_ids"
                                label="Applicable Tax / VAT Rates"
                                hint="Select one or more active tax rates applied to the order subtotal."
                            >
                                {activeTaxRates.length === 0 ? (
                                    <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-3">
                                        No active tax rates found. Add rates in Tax / VAT Rates first.
                                    </p>
                                ) : (
                                    <div className="flex flex-wrap gap-2">
                                        {activeTaxRates.map((rate) => {
                                            const active = selectedTaxIds.includes(rate.id);
                                            return (
                                                <button
                                                    key={rate.id}
                                                    type="button"
                                                    onClick={() => toggleOrderTaxId(rate.id)}
                                                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                                                        active
                                                            ? 'border-teal-700 bg-teal-700 text-white'
                                                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                                                    }`}
                                                >
                                                    {active && <CheckCircle2 className="h-3.5 w-3.5" />}
                                                    {rate.name} ({rate.tax_rate}%)
                                                </button>
                                            );
                                        })}
                                    </div>
                                )}
                            </FormField>
                        )}

                        {taxType === 'category_wise' && (
                            <div className="flex items-start gap-2.5 rounded-lg border border-sky-200 bg-sky-50 p-3 text-xs text-sky-900">
                                <Info className="h-4 w-4 text-sky-600 shrink-0 mt-0.5" />
                                <span>
                                    Category-wise tax resolves rates configured on each product category. Ensure every active category has tax rates assigned.
                                </span>
                            </div>
                        )}

                        {taxType === 'product_wise' && (
                            <div className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                                <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                                <span>
                                    Product-wise tax grants vendors/products individual tax rate control. Products without an assigned tax rate will incur 0% tax.
                                </span>
                            </div>
                        )}
                    </FormSection>
                </div>

                {/* Additional Charges Tax Setup */}
                <div className={isIncluded ? 'opacity-60 pointer-events-none' : ''}>
                    <FormSection
                        title="Additional Charges Tax Setup"
                        description="Apply VAT/GST independently to delivery fees, packaging, and other additional order charges."
                        columns={1}
                    >
                        <div className="space-y-4">
                            {chargeKeys.map((key) => {
                                const item = additionalState[key] ?? { is_active: false, tax_ids: [] };
                                return (
                                    <div
                                        key={key}
                                        className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 space-y-3"
                                    >
                                        <div className="flex items-center justify-between gap-3">
                                            <div className="flex items-center gap-2">
                                                <Receipt className="h-4 w-4 text-teal-700" />
                                                <span className="text-sm font-semibold text-slate-900">
                                                    {formatChargeLabel(key)}
                                                </span>
                                            </div>
                                            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                                                <input
                                                    type="checkbox"
                                                    checked={item.is_active}
                                                    onChange={() => toggleAdditionalActive(key)}
                                                    className="h-4 w-4 rounded border-slate-300 text-teal-700 focus:ring-teal-700"
                                                />
                                                {item.is_active ? 'Tax Enabled' : 'Disabled'}
                                            </label>
                                        </div>

                                        {item.is_active && (
                                            <div className="flex flex-wrap gap-2 pt-1">
                                                {activeTaxRates.length === 0 ? (
                                                    <span className="text-xs text-slate-500">No active tax rates available.</span>
                                                ) : (
                                                    activeTaxRates.map((rate) => {
                                                        const active = item.tax_ids.includes(rate.id);
                                                        return (
                                                            <button
                                                                key={rate.id}
                                                                type="button"
                                                                onClick={() => toggleAdditionalTaxId(key, rate.id)}
                                                                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${
                                                                    active
                                                                        ? 'border-teal-700 bg-teal-700 text-white'
                                                                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                                                                }`}
                                                            >
                                                                {active && <CheckCircle2 className="h-3 w-3" />}
                                                                {rate.name} ({rate.tax_rate}%)
                                                            </button>
                                                        );
                                                    })
                                                )}
                                            </div>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    </FormSection>
                </div>

                <div className="flex items-center justify-end gap-2">
                    <button
                        type="submit"
                        disabled={saving || !vatEnabled}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-5 py-2.5 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50 shadow-xs"
                    >
                        {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                        Save Tax Setup
                    </button>
                </div>
            </form>
        </div>
    );
}

export default function SystemSetup(props: SystemSetupProps) {
    return (
        <AdminShell
            title="System Tax / VAT Setup"
            subtitle="Configure inclusive vs. exclusive tax mode, order/product/category resolution, additional charge taxes, and module VAT toggle."
        >
            <Head title="System Tax Setup" />
            <SystemSetupContent {...props} />
        </AdminShell>
    );
}
