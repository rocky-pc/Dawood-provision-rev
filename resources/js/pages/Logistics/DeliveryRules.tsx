import { Head, router } from '@inertiajs/react';
import axios from 'axios';
import {
    Calculator,
    CheckCircle2,
    Download,
    Pencil,
    Plus,
    Route as RouteIcon,
    Sparkles,
    Trash2,
    Zap,
} from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { DataTable, type ColumnDef } from '@/components/ui/DataTable';
import { FormField, FormSection } from '@/components/ui/FormSection';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { StatusToggle } from '@/components/ui/StatusToggle';
import { useToast } from '@/components/ui/ToastProvider';
import { AdminShell } from '@/layouts/AdminShell';
import { formatCurrency } from '@/lib/format';
import type { ModuleSummary, Paginated } from '@/types';

type PricingMethod = 'distance_wise' | 'area_wise' | 'zip_code_wise' | 'fixed_amount';

interface CoverageArea {
    id: number;
    zone_id: number;
    name: string;
}

interface CoverageZip {
    id: number;
    zone_id: number;
    zip_code: string;
}

interface DeliveryRuleChargeRow {
    id: number;
    area_id?: number | null;
    zip_code_id?: number | null;
    charge: number;
    area?: { id: number; name: string } | null;
    zip_code?: { id: number; zip_code: string } | null;
}

interface DeliveryRuleRow {
    id: number;
    zone_id: number;
    module_id?: number | null;
    name: string;
    pricing_method: PricingMethod;
    minimum_delivery_charge: number;
    per_km_charge?: number | null;
    maximum_delivery_charge?: number | null;
    fixed_charge?: number | null;
    status: boolean;
    zone?: { id: number; name: string } | null;
    module?: { id: number; module_name: string } | null;
    modules?: Array<{ id: number; module_name: string; module_type: string }>;
    charges?: DeliveryRuleChargeRow[];
    charges_count?: number;
}

interface QuoteStep {
    key?: string;
    label: string;
    amount: number;
    note?: string | null;
}

interface QuoteResponse {
    delivery_charge?: number;
    base_delivery_charge?: number;
    charge_before_free?: number;
    charge_after_free?: number;
    original_delivery_charge?: number;
    surge_amount?: number;
    surge?: {
        surge_price_name?: string;
        name?: string;
        price?: number;
        price_type?: 'amount' | 'percent';
    } | null;
    free_delivery_by?: string | null;
    is_free_delivery?: boolean;
    delivery_type?: string | null;
    delivery_type_charge?: number;
    floor?: number;
    distance_km?: number;
    pricing_source?: string | null;
    base_fee?: number;
    surge_fee?: number;
    free_delivery_discount?: number;
    speed_tier_adjustment?: number;
    final_fee?: number;
    total?: number;
    eta_text?: string | null;
    rule_name?: string | null;
    pricing_method?: string | null;
    surge_name?: string | null;
    free_delivery_applied?: boolean;
    steps?: QuoteStep[];
    breakdown?: {
        base?: { amount: number; label?: string; note?: string };
        surge?: { amount: number; label?: string; note?: string };
        free_delivery?: { amount: number; label?: string; note?: string };
        speed_tier?: { amount: number; label?: string; note?: string };
    };
}

interface DeliveryRulesProps {
    rules: Paginated<DeliveryRuleRow>;
    zones: Array<{ id: number; name: string }>;
    modules: ModuleSummary[];
    areas?: CoverageArea[];
    zipCodes?: CoverageZip[];
    filters?: {
        search?: string;
        zone_id?: string | number | null;
    };
}

const METHOD_LABELS: Record<PricingMethod, string> = {
    distance_wise: 'Distance-Wise (per km)',
    area_wise: 'Area / Neighborhood-Wise',
    zip_code_wise: 'Postal / Zip Code-Wise',
    fixed_amount: 'Fixed Amount',
};

function extractAxiosError(err: unknown, fallback: string): string {
    if (axios.isAxiosError(err)) {
        const data = err.response?.data as
            | { message?: string; errors?: Record<string, string[]> | Array<{ message?: string }> }
            | undefined;
        if (data?.errors && !Array.isArray(data.errors)) {
            const firstKey = Object.keys(data.errors)[0];
            if (firstKey && data.errors[firstKey]?.[0]) return data.errors[firstKey][0];
        }
        if (data?.message) return data.message;
    }
    return err instanceof Error ? err.message : fallback;
}

function DeliveryRulesContent({
    rules,
    zones,
    modules,
    areas = [],
    zipCodes = [],
    filters,
}: DeliveryRulesProps) {
    const toast = useToast();
    const [search, setSearch] = useState(filters?.search ?? '');
    const [zoneFilter, setZoneFilter] = useState(filters?.zone_id ? String(filters.zone_id) : '');
    const [editingId, setEditingId] = useState<number | null>(null);
    const [deleteId, setDeleteId] = useState<number | null>(null);

    // Rule Form State
    const [zoneId, setZoneId] = useState(zones[0]?.id ? String(zones[0].id) : '');
    const [selectedModuleIds, setSelectedModuleIds] = useState<number[]>(modules[0]?.id ? [modules[0].id] : []);
    const [ruleName, setRuleName] = useState('');
    const [pricingMethod, setPricingMethod] = useState<PricingMethod>('distance_wise');
    const [minCharge, setMinCharge] = useState('3.00');
    const [perKmCharge, setPerKmCharge] = useState('1.20');
    const [maxCharge, setMaxCharge] = useState('');
    const [fixedCharge, setFixedCharge] = useState('5.00');
    const [areaCharges, setAreaCharges] = useState<Record<number, string>>({});
    const [zipCharges, setZipCharges] = useState<Record<number, string>>({});
    const [saving, setSaving] = useState(false);

    // Live Quote Simulator State
    const [simZoneId, setSimZoneId] = useState(zones[0]?.id ? String(zones[0].id) : '');
    const [simModuleId, setSimModuleId] = useState(modules[0]?.id ? String(modules[0].id) : '');
    const [simDistanceKm, setSimDistanceKm] = useState('3.5');
    const [simOrderAmount, setSimOrderAmount] = useState('45.00');
    const [simAreaId, setSimAreaId] = useState('');
    const [simZipCodeId, setSimZipCodeId] = useState('');
    const [simSpeedTier, setSimSpeedTier] = useState<'standard' | 'express' | 'slightly_delay'>('standard');
    const [simLoading, setSimLoading] = useState(false);
    const [quoteResult, setQuoteResult] = useState<QuoteResponse | null>(null);

    const zoneAreas = useMemo(() => areas.filter((a) => String(a.zone_id) === zoneId), [areas, zoneId]);
    const zoneZips = useMemo(() => zipCodes.filter((z) => String(z.zone_id) === zoneId), [zipCodes, zoneId]);
    const simZoneAreas = useMemo(() => areas.filter((a) => String(a.zone_id) === simZoneId), [areas, simZoneId]);
    const simZoneZips = useMemo(() => zipCodes.filter((z) => String(z.zone_id) === simZoneId), [zipCodes, simZoneId]);

    const toggleModule = (modId: number) => {
        setSelectedModuleIds((prev) =>
            prev.includes(modId) ? prev.filter((id) => id !== modId) : [...prev, modId],
        );
    };

    const resetForm = () => {
        setEditingId(null);
        setRuleName('');
        setPricingMethod('distance_wise');
        setMinCharge('3.00');
        setPerKmCharge('1.20');
        setMaxCharge('');
        setFixedCharge('5.00');
        setAreaCharges({});
        setZipCharges({});
    };

    const startEdit = (row: DeliveryRuleRow) => {
        setEditingId(row.id);
        setZoneId(String(row.zone_id));
        const modIds = row.modules && row.modules.length > 0
            ? row.modules.map((m) => m.id)
            : row.module_id
              ? [row.module_id]
              : [];
        setSelectedModuleIds(modIds);
        setRuleName(row.name);
        setPricingMethod(row.pricing_method);
        setMinCharge(String(row.minimum_delivery_charge ?? 0));
        setPerKmCharge(row.per_km_charge !== null && row.per_km_charge !== undefined ? String(row.per_km_charge) : '');
        setMaxCharge(row.maximum_delivery_charge !== null && row.maximum_delivery_charge !== undefined ? String(row.maximum_delivery_charge) : '');
        setFixedCharge(row.fixed_charge !== null && row.fixed_charge !== undefined ? String(row.fixed_charge) : '');

        const nextAreaCharges: Record<number, string> = {};
        const nextZipCharges: Record<number, string> = {};
        for (const c of row.charges ?? []) {
            if (c.area_id) nextAreaCharges[c.area_id] = String(c.charge);
            if (c.zip_code_id) nextZipCharges[c.zip_code_id] = String(c.charge);
        }
        setAreaCharges(nextAreaCharges);
        setZipCharges(nextZipCharges);
    };

    const submitRule = async (e: FormEvent) => {
        e.preventDefault();
        if (!zoneId || selectedModuleIds.length === 0 || !ruleName.trim()) {
            toast.error('Missing required fields', 'Select a zone, at least one module, and enter a rule name.');
            return;
        }

        const chargesArray =
            pricingMethod === 'area_wise'
                ? Object.entries(areaCharges)
                      .filter(([, val]) => val !== '')
                      .map(([k, val]) => ({ area_id: Number(k), charge: Number(val) }))
                : pricingMethod === 'zip_code_wise'
                  ? Object.entries(zipCharges)
                        .filter(([, val]) => val !== '')
                        .map(([k, val]) => ({ zip_code_id: Number(k), charge: Number(val) }))
                  : [];

        const payload = {
            zone_id: Number(zoneId),
            module_ids: selectedModuleIds,
            module_id: selectedModuleIds[0],
            name: ruleName.trim(),
            pricing_method: pricingMethod,
            minimum_delivery_charge: Number(minCharge || 0),
            per_km_charge: pricingMethod === 'distance_wise' ? Number(perKmCharge || 0) : null,
            maximum_delivery_charge:
                pricingMethod === 'distance_wise' && maxCharge !== '' ? Number(maxCharge) : null,
            fixed_charge: pricingMethod === 'fixed_amount' ? Number(fixedCharge || 0) : null,
            charges: chargesArray,
        };

        setSaving(true);
        try {
            if (editingId) {
                await axios.post(`/admin/delivery-management/delivery-rule/update/${editingId}`, payload);
                toast.success('Delivery rule updated', `${ruleName} saved.`);
            } else {
                await axios.post('/admin/delivery-management/delivery-rule/store', payload);
                toast.success('Delivery rule created', `${ruleName} saved.`);
            }
            resetForm();
            router.reload();
        } catch (err) {
            toast.error('Save failed', extractAxiosError(err, 'Unable to save delivery rule.'));
        } finally {
            setSaving(false);
        }
    };

    const runQuoteSimulation = async (e: FormEvent) => {
        e.preventDefault();
        if (!simZoneId || !simModuleId) {
            toast.error('Simulator inputs incomplete', 'Select both a Zone and a Module.');
            return;
        }
        setSimLoading(true);
        try {
            const { data } = await axios.post<QuoteResponse>('/admin/delivery-management/delivery-rule/quote', {
                zone_id: Number(simZoneId),
                module_id: Number(simModuleId),
                distance_km: Number(simDistanceKm || 0),
                order_amount: Number(simOrderAmount || 0),
                area_id: simAreaId ? Number(simAreaId) : null,
                zip_code_id: simZipCodeId ? Number(simZipCodeId) : null,
                delivery_type: simSpeedTier,
            });
            setQuoteResult(data);
        } catch (err) {
            toast.error('Quote simulation failed', extractAxiosError(err, 'Unable to simulate delivery fee.'));
        } finally {
            setSimLoading(false);
        }
    };

    const normalizedSteps = useMemo<QuoteStep[]>(() => {
        if (!quoteResult) return [];
        if (Array.isArray(quoteResult.steps) && quoteResult.steps.length > 0) {
            return quoteResult.steps;
        }
        const b = quoteResult.breakdown;
        const baseAmount = b?.base?.amount ?? quoteResult.base_delivery_charge ?? quoteResult.base_fee ?? 0;
        const surgeAmount = b?.surge?.amount ?? quoteResult.surge_amount ?? quoteResult.surge_fee ?? 0;
        const chargeBeforeFree = quoteResult.charge_before_free ?? baseAmount + surgeAmount;
        const chargeAfterFree = quoteResult.charge_after_free ?? chargeBeforeFree;
        const freeWaiver =
            b?.free_delivery?.amount ??
            (quoteResult.is_free_delivery ? -(chargeBeforeFree - chargeAfterFree) : -(quoteResult.free_delivery_discount ?? 0));
        const speedSign =
            quoteResult.delivery_type === 'slightly_delay'
                ? -(quoteResult.delivery_type_charge ?? 0)
                : (quoteResult.delivery_type_charge ?? quoteResult.speed_tier_adjustment ?? 0);

        return [
            {
                key: 'base',
                label: b?.base?.label ?? '1. Base Delivery Fee',
                amount: baseAmount,
                note:
                    b?.base?.note ??
                    (quoteResult.pricing_source
                        ? `Source: ${quoteResult.pricing_source.replace(/_/g, ' ')} (floor ${formatCurrency(quoteResult.floor ?? 0)})`
                        : quoteResult.rule_name
                          ? `${quoteResult.rule_name} (${quoteResult.pricing_method ?? 'rule'})`
                          : 'Base calculation'),
            },
            {
                key: 'surge',
                label: b?.surge?.label ?? '2. Surge Pricing',
                amount: surgeAmount,
                note:
                    b?.surge?.note ??
                    (quoteResult.surge?.surge_price_name || quoteResult.surge?.name || quoteResult.surge_name
                        ? `Active: ${quoteResult.surge?.surge_price_name ?? quoteResult.surge?.name ?? quoteResult.surge_name}`
                        : surgeAmount > 0
                          ? 'Surge applied'
                          : 'No active surge'),
            },
            {
                key: 'free_delivery',
                label: b?.free_delivery?.label ?? '3. Free Delivery Waiver',
                amount: freeWaiver,
                note:
                    b?.free_delivery?.note ??
                    (quoteResult.is_free_delivery || quoteResult.free_delivery_applied
                        ? `Waived by ${quoteResult.free_delivery_by ?? 'threshold rule'}`
                        : 'Order below threshold'),
            },
            {
                key: 'speed_tier',
                label: b?.speed_tier?.label ?? '4. Speed Tier (Express / Saver)',
                amount: b?.speed_tier?.amount ?? speedSign,
                note:
                    b?.speed_tier?.note ??
                    `Applied tier: ${(quoteResult.delivery_type ?? simSpeedTier).replace('_', ' ')}`,
            },
        ];
    }, [quoteResult, simSpeedTier]);

    const quotedTotal = useMemo(() => {
        if (!quoteResult) return 0;
        return quoteResult.final_fee ?? quoteResult.total ?? quoteResult.delivery_charge ?? 0;
    }, [quoteResult]);

    const columns: ColumnDef<DeliveryRuleRow>[] = [
        {
            id: 'name',
            header: 'Rule Name',
            accessor: (r) => (
                <div>
                    <p className="font-semibold text-slate-900">{r.name}</p>
                    <p className="text-xs text-slate-500">{r.zone?.name ?? `Zone #${r.zone_id}`}</p>
                </div>
            ),
        },
        {
            id: 'modules',
            header: 'Modules',
            accessor: (r) => {
                const list = r.modules && r.modules.length > 0 ? r.modules : r.module ? [r.module] : [];
                return list.length > 0 ? (
                    <div className="flex flex-wrap gap-1">
                        {list.map((m) => (
                            <span key={m.id} className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                                {m.module_name}
                            </span>
                        ))}
                    </div>
                ) : (
                    '—'
                );
            },
        },
        {
            id: 'method',
            header: 'Pricing Method',
            accessor: (r) => (
                <div>
                    <span className="inline-flex rounded-full bg-teal-50 px-2.5 py-0.5 text-xs font-medium text-teal-800">
                        {METHOD_LABELS[r.pricing_method] ?? r.pricing_method}
                    </span>
                    <p className="mt-1 text-xs text-slate-500 tabular-nums">
                        Min: {formatCurrency(r.minimum_delivery_charge)}
                        {r.pricing_method === 'distance_wise' &&
                            ` · ${formatCurrency(r.per_km_charge ?? 0)}/km${
                                r.maximum_delivery_charge ? ` · Max ${formatCurrency(r.maximum_delivery_charge)}` : ''
                            }`}
                        {r.pricing_method === 'fixed_amount' && ` · Fixed ${formatCurrency(r.fixed_charge ?? 0)}`}
                        {(r.pricing_method === 'area_wise' || r.pricing_method === 'zip_code_wise') &&
                            ` · ${r.charges_count ?? r.charges?.length ?? 0} overrides`}
                    </p>
                </div>
            ),
        },
        {
            id: 'status',
            header: 'Active',
            align: 'center',
            accessor: (r) => (
                <StatusToggle
                    checked={Boolean(r.status)}
                    label={`Toggle delivery rule ${r.name}`}
                    onToggle={async (next) => {
                        try {
                            await axios.post(`/admin/delivery-management/delivery-rule/status/${r.id}`, {
                                status: next ? 1 : 0,
                            });
                            toast.success('Rule status updated', `${r.name} is now ${next ? 'Active' : 'Inactive'}.`);
                            router.reload();
                        } catch (err) {
                            throw new Error(extractAxiosError(err, 'Unable to change delivery rule status.'));
                        }
                    }}
                />
            ),
        },
        {
            id: 'actions',
            header: 'Actions',
            align: 'right',
            accessor: (r) => (
                <div className="inline-flex items-center gap-1.5">
                    <button
                        type="button"
                        onClick={() => startEdit(r)}
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                        title="Edit delivery rule"
                    >
                        <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                        type="button"
                        onClick={() => setDeleteId(r.id)}
                        className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                        title="Delete delivery rule"
                    >
                        <Trash2 className="h-3.5 w-3.5" />
                    </button>
                </div>
            ),
        },
    ];

    return (
        <div className="space-y-6">
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
                {/* Rule Form */}
                <form onSubmit={submitRule} className="xl:col-span-7 space-y-4">
                    <FormSection
                        title={editingId ? 'Update Delivery Rule' : 'Create Delivery Pricing Rule'}
                        description="One active rule per (Zone, Module) pair. Distance, Area, Postal Code, or Fixed Amount."
                        columns={2}
                    >
                        <FormField name="rule_name" label="Rule Name" required>
                            <input
                                id="rule_name"
                                type="text"
                                value={ruleName}
                                onChange={(e) => setRuleName(e.target.value)}
                                placeholder="e.g. Central SG Standard Distance"
                                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                            />
                        </FormField>

                        <FormField name="zone_id" label="Singapore Zone" required>
                            <select
                                id="zone_id"
                                value={zoneId}
                                onChange={(e) => setZoneId(e.target.value)}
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

                        <FormField name="pricing_method" label="Pricing Method" required>
                            <select
                                id="pricing_method"
                                value={pricingMethod}
                                onChange={(e) => setPricingMethod(e.target.value as PricingMethod)}
                                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                            >
                                <option value="distance_wise">Distance-Wise (per km + min/max)</option>
                                <option value="area_wise">Area / Neighborhood-Wise</option>
                                <option value="zip_code_wise">Postal / Zip Code-Wise</option>
                                <option value="fixed_amount">Fixed Amount</option>
                            </select>
                        </FormField>

                        <FormField name="minimum_delivery_charge" label="Minimum Delivery Charge (S$)" required>
                            <input
                                id="minimum_delivery_charge"
                                type="number"
                                step="0.01"
                                min="0"
                                value={minCharge}
                                onChange={(e) => setMinCharge(e.target.value)}
                                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums focus:border-teal-700 focus:outline-none"
                            />
                        </FormField>

                        {pricingMethod === 'distance_wise' && (
                            <>
                                <FormField name="per_km_charge" label="Per KM Charge (S$)" required>
                                    <input
                                        id="per_km_charge"
                                        type="number"
                                        step="0.01"
                                        min="0"
                                        value={perKmCharge}
                                        onChange={(e) => setPerKmCharge(e.target.value)}
                                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums focus:border-teal-700 focus:outline-none"
                                    />
                                </FormField>
                                <FormField name="maximum_delivery_charge" label="Maximum Delivery Charge (S$, Optional)">
                                    <input
                                        id="maximum_delivery_charge"
                                        type="number"
                                        step="0.01"
                                        min="0"
                                        value={maxCharge}
                                        onChange={(e) => setMaxCharge(e.target.value)}
                                        placeholder="No cap"
                                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums focus:border-teal-700 focus:outline-none"
                                    />
                                </FormField>
                            </>
                        )}

                        {pricingMethod === 'fixed_amount' && (
                            <FormField name="fixed_charge" label="Fixed Delivery Charge (S$)" required>
                                <input
                                    id="fixed_charge"
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    value={fixedCharge}
                                    onChange={(e) => setFixedCharge(e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums focus:border-teal-700 focus:outline-none"
                                />
                            </FormField>
                        )}

                        <div className="md:col-span-2">
                            <p className="text-xs font-medium text-slate-700 mb-2">Connected Modules *</p>
                            <div className="flex flex-wrap gap-2">
                                {modules.map((m) => {
                                    const checked = selectedModuleIds.includes(m.id);
                                    return (
                                        <label
                                            key={m.id}
                                            className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium cursor-pointer ${
                                                checked
                                                    ? 'border-teal-600 bg-teal-50 text-teal-900'
                                                    : 'border-slate-200 bg-white text-slate-700'
                                            }`}
                                        >
                                            <input
                                                type="checkbox"
                                                checked={checked}
                                                onChange={() => toggleModule(m.id)}
                                                className="rounded border-slate-300 text-teal-700 focus:ring-teal-700"
                                            />
                                            {m.module_name}
                                        </label>
                                    );
                                })}
                            </div>
                        </div>

                        {pricingMethod === 'area_wise' && (
                            <div className="md:col-span-2 rounded-lg border border-slate-200 bg-slate-50/70 p-3">
                                <p className="text-xs font-semibold text-slate-800 mb-2">
                                    Area-Wise Fee Overrides ({zoneAreas.length} areas in selected zone)
                                </p>
                                {zoneAreas.length === 0 ? (
                                    <p className="text-xs text-slate-500">
                                        No areas found for this zone. Add areas under Singapore Areas first.
                                    </p>
                                ) : (
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-52 overflow-y-auto pr-1">
                                        {zoneAreas.map((a) => (
                                            <div key={a.id} className="flex items-center justify-between gap-2 rounded bg-white px-2.5 py-1.5 border border-slate-200">
                                                <span className="text-xs font-medium text-slate-700 truncate">{a.name}</span>
                                                <input
                                                    type="number"
                                                    step="0.01"
                                                    min="0"
                                                    value={areaCharges[a.id] ?? ''}
                                                    onChange={(e) =>
                                                        setAreaCharges((prev) => ({ ...prev, [a.id]: e.target.value }))
                                                    }
                                                    placeholder={minCharge}
                                                    className="w-24 rounded border border-slate-300 px-2 py-1 text-xs tabular-nums focus:border-teal-700 focus:outline-none"
                                                />
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        )}

                        {pricingMethod === 'zip_code_wise' && (
                            <div className="md:col-span-2 rounded-lg border border-slate-200 bg-slate-50/70 p-3">
                                <p className="text-xs font-semibold text-slate-800 mb-2">
                                    Postal Code Fee Overrides ({zoneZips.length} codes in selected zone)
                                </p>
                                {zoneZips.length === 0 ? (
                                    <p className="text-xs text-slate-500">
                                        No postal codes found for this zone. Add codes under Postal / Zip Codes first.
                                    </p>
                                ) : (
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-52 overflow-y-auto pr-1">
                                        {zoneZips.map((z) => (
                                            <div key={z.id} className="flex items-center justify-between gap-2 rounded bg-white px-2.5 py-1.5 border border-slate-200">
                                                <span className="font-mono text-xs font-medium text-slate-700">{z.zip_code}</span>
                                                <input
                                                    type="number"
                                                    step="0.01"
                                                    min="0"
                                                    value={zipCharges[z.id] ?? ''}
                                                    onChange={(e) =>
                                                        setZipCharges((prev) => ({ ...prev, [z.id]: e.target.value }))
                                                    }
                                                    placeholder={minCharge}
                                                    className="w-24 rounded border border-slate-300 px-2 py-1 text-xs tabular-nums focus:border-teal-700 focus:outline-none"
                                                />
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        )}
                    </FormSection>

                    <div className="flex justify-end gap-2">
                        {editingId && (
                            <button
                                type="button"
                                onClick={resetForm}
                                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                            >
                                Cancel
                            </button>
                        )}
                        <button
                            type="submit"
                            disabled={saving}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-5 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                        >
                            <Plus className="h-4 w-4" />
                            {saving ? 'Saving...' : editingId ? 'Update Rule' : 'Save Delivery Rule'}
                        </button>
                    </div>
                </form>

                {/* Live Delivery Fee Quote Simulator */}
                <section className="xl:col-span-5 rounded-xl border border-teal-200 bg-white p-5 shadow-xs space-y-4">
                    <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
                        <div className="flex items-center gap-2.5">
                            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-teal-700 text-white">
                                <Calculator className="h-4 w-4" />
                            </div>
                            <div>
                                <h3 className="text-sm font-semibold text-slate-900">Live Delivery Fee Quote Simulator</h3>
                                <p className="text-xs text-slate-500">Test Base → Surge → Free Delivery → Express/Saver pipeline.</p>
                            </div>
                        </div>
                        <span className="inline-flex items-center gap-1 rounded-full bg-teal-50 px-2 py-0.5 text-[10px] font-semibold text-teal-800">
                            <Sparkles className="h-3 w-3" />
                            Live API
                        </span>
                    </div>

                    <form onSubmit={runQuoteSimulation} className="grid grid-cols-2 gap-3">
                        <FormField name="sim_zone" label="Zone" required>
                            <select
                                id="sim_zone"
                                value={simZoneId}
                                onChange={(e) => {
                                    setSimZoneId(e.target.value);
                                    setSimAreaId('');
                                    setSimZipCodeId('');
                                }}
                                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs focus:border-teal-700 focus:outline-none"
                            >
                                {zones.map((z) => (
                                    <option key={z.id} value={z.id}>
                                        {z.name}
                                    </option>
                                ))}
                            </select>
                        </FormField>

                        <FormField name="sim_module" label="Module" required>
                            <select
                                id="sim_module"
                                value={simModuleId}
                                onChange={(e) => setSimModuleId(e.target.value)}
                                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs focus:border-teal-700 focus:outline-none"
                            >
                                {modules.map((m) => (
                                    <option key={m.id} value={m.id}>
                                        {m.module_name}
                                    </option>
                                ))}
                            </select>
                        </FormField>

                        <FormField name="sim_distance" label="Distance (km)">
                            <input
                                id="sim_distance"
                                type="number"
                                step="0.1"
                                min="0"
                                value={simDistanceKm}
                                onChange={(e) => setSimDistanceKm(e.target.value)}
                                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs tabular-nums focus:border-teal-700 focus:outline-none"
                            />
                        </FormField>

                        <FormField name="sim_order_amount" label="Order Subtotal (S$)">
                            <input
                                id="sim_order_amount"
                                type="number"
                                step="0.01"
                                min="0"
                                value={simOrderAmount}
                                onChange={(e) => setSimOrderAmount(e.target.value)}
                                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs tabular-nums focus:border-teal-700 focus:outline-none"
                            />
                        </FormField>

                        <FormField name="sim_area" label="Area (Optional)">
                            <select
                                id="sim_area"
                                value={simAreaId}
                                onChange={(e) => setSimAreaId(e.target.value)}
                                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs focus:border-teal-700 focus:outline-none"
                            >
                                <option value="">Any / Auto</option>
                                {simZoneAreas.map((a) => (
                                    <option key={a.id} value={a.id}>
                                        {a.name}
                                    </option>
                                ))}
                            </select>
                        </FormField>

                        <FormField name="sim_zip" label="Postal Code (Optional)">
                            <select
                                id="sim_zip"
                                value={simZipCodeId}
                                onChange={(e) => setSimZipCodeId(e.target.value)}
                                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs focus:border-teal-700 focus:outline-none"
                            >
                                <option value="">Any / Auto</option>
                                {simZoneZips.map((z) => (
                                    <option key={z.id} value={z.id}>
                                        {z.zip_code}
                                    </option>
                                ))}
                            </select>
                        </FormField>

                        <FormField name="sim_tier" label="Speed Tier" className="col-span-2">
                            <div className="grid grid-cols-3 gap-2">
                                {(['standard', 'express', 'slightly_delay'] as const).map((tier) => (
                                    <button
                                        key={tier}
                                        type="button"
                                        onClick={() => setSimSpeedTier(tier)}
                                        className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium capitalize transition-colors ${
                                            simSpeedTier === tier
                                                ? 'border-teal-700 bg-teal-700 text-white'
                                                : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                                        }`}
                                    >
                                        {tier === 'slightly_delay' ? 'Saver / Delay' : tier}
                                    </button>
                                ))}
                            </div>
                        </FormField>

                        <div className="col-span-2 pt-1">
                            <button
                                type="submit"
                                disabled={simLoading}
                                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                            >
                                <Zap className="h-3.5 w-3.5 text-amber-400" />
                                {simLoading ? 'Calculating Quote...' : 'Simulate Delivery Fee Quote'}
                            </button>
                        </div>
                    </form>

                    {quoteResult && (
                        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                            <div className="flex items-center justify-between">
                                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                                    Step-by-Step Breakdown
                                </span>
                                {quoteResult.eta_text && (
                                    <StatusBadge status="confirmed" label={`ETA: ${quoteResult.eta_text}`} />
                                )}
                            </div>

                            <div className="space-y-2">
                                {normalizedSteps.map((step, idx) => (
                                    <div
                                        key={step.key ?? idx}
                                        className="flex items-start justify-between gap-2 rounded-lg bg-white px-3 py-2 border border-slate-200/80"
                                    >
                                        <div>
                                            <p className="text-xs font-semibold text-slate-800">{step.label}</p>
                                            {step.note && <p className="text-[11px] text-slate-500">{step.note}</p>}
                                        </div>
                                        <span
                                            className={`text-xs font-semibold tabular-nums ${
                                                step.amount < 0
                                                    ? 'text-emerald-700'
                                                    : step.amount > 0
                                                      ? 'text-slate-900'
                                                      : 'text-slate-400'
                                            }`}
                                        >
                                            {step.amount < 0
                                                ? `-${formatCurrency(Math.abs(step.amount))}`
                                                : formatCurrency(step.amount)}
                                        </span>
                                    </div>
                                ))}
                            </div>

                            <div className="flex items-center justify-between border-t border-slate-200 pt-3">
                                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                                    <CheckCircle2 className="h-4 w-4 text-teal-700" />
                                    Final Quoted Delivery Fee
                                </div>
                                <span className="text-lg font-bold text-teal-800 tabular-nums">
                                    {formatCurrency(quotedTotal)}
                                </span>
                            </div>
                        </div>
                    )}
                </section>
            </div>

            <DataTable
                columns={columns}
                data={rules.data}
                search={{
                    value: search,
                    placeholder: 'Search delivery rule name...',
                    onChange: (val) => {
                        setSearch(val);
                        router.get(
                            '/admin/delivery-management/delivery-rule',
                            { search: val, zone_id: zoneFilter || undefined },
                            { preserveState: true, replace: true },
                        );
                    },
                }}
                toolbarSlot={
                    <div className="flex items-center gap-2">
                        <select
                            value={zoneFilter}
                            onChange={(e) => {
                                const next = e.target.value;
                                setZoneFilter(next);
                                router.get(
                                    '/admin/delivery-management/delivery-rule',
                                    { search, zone_id: next || undefined },
                                    { preserveState: true, replace: true },
                                );
                            }}
                            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 focus:border-teal-700 focus:outline-none"
                        >
                            <option value="">All Zones</option>
                            {zones.map((z) => (
                                <option key={z.id} value={z.id}>
                                    {z.name}
                                </option>
                            ))}
                        </select>
                        <a
                            href={`/admin/delivery-management/delivery-rule/export/xlsx?zone_id=${zoneFilter || 'all'}`}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                            <Download className="h-3.5 w-3.5" />
                            Export XLSX
                        </a>
                    </div>
                }
                pagination={{
                    currentPage: rules.current_page,
                    perPage: rules.per_page,
                    total: rules.total,
                    lastPage: rules.last_page,
                    onPageChange: (p) =>
                        router.get(
                            '/admin/delivery-management/delivery-rule',
                            { page: p, search, zone_id: zoneFilter || undefined },
                            { preserveState: true },
                        ),
                }}
                emptyState={{
                    icon: <RouteIcon className="h-8 w-8" />,
                    title: 'No delivery rules configured',
                    description: 'Create a delivery rule to unlock zone activation and checkout delivery fees.',
                }}
            />

            <ConfirmModal
                open={deleteId !== null}
                onOpenChange={(o) => !o && setDeleteId(null)}
                title="Delete Delivery Rule"
                description="Deleting an active rule may affect Z3 readiness for connected modules in this zone."
                confirmLabel="Delete Rule"
                onConfirm={async () => {
                    if (deleteId) {
                        router.delete(`/admin/delivery-management/delivery-rule/delete/${deleteId}`);
                    }
                }}
            />
        </div>
    );
}

export default function DeliveryRules(props: DeliveryRulesProps) {
    return (
        <AdminShell
            title="Delivery Rules & Quote Simulator"
            subtitle="Configure Singapore distance, neighborhood area, postal code, and fixed delivery rules."
        >
            <Head title="Delivery Rules" />
            <DeliveryRulesContent {...props} />
        </AdminShell>
    );
}
