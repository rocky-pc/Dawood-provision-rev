import { Head, router } from '@inertiajs/react';
import axios from 'axios';
import { Clock, Download, Gauge, Pencil, Plus, Trash2, Zap } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { DataTable, type ColumnDef } from '@/components/ui/DataTable';
import { FormField, FormSection } from '@/components/ui/FormSection';
import { StatusToggle } from '@/components/ui/StatusToggle';
import { useToast } from '@/components/ui/ToastProvider';
import { AdminShell } from '@/layouts/AdminShell';
import { formatCurrency } from '@/lib/format';
import type { ModuleSummary, Paginated } from '@/types';

type SpeedTierType = 'express' | 'slightly_delayed' | 'both';
type ChargeType = 'amount' | 'percent';

interface VehicleOption {
    id: number;
    type: string;
}

interface AdditionalChargeRow {
    id: number;
    zone_id: number;
    type?: SpeedTierType | null;
    charge_type?: ChargeType | null;
    charge_amount?: number | null;
    express_extra_charge?: number | null;
    express_reduce_delivery_time?: number | null;
    delay_reduce_charge?: number | null;
    delay_add_delivery_time?: number | null;
    status: boolean;
    zone?: { id: number; name: string } | null;
    modules?: Array<{ id: number; module_name: string }>;
    vehicles?: VehicleOption[];
}

interface AdditionalChargesProps {
    charges?: Paginated<AdditionalChargeRow>;
    setups?: Paginated<AdditionalChargeRow>;
    zones: Array<{ id: number; name: string }>;
    modules: ModuleSummary[];
    vehicles?: VehicleOption[];
    filters?: {
        search?: string;
        zone_id?: string | number | null;
    };
}

const EMPTY_CHARGE_PAGE: Paginated<AdditionalChargeRow> = {
    data: [],
    current_page: 1,
    last_page: 1,
    per_page: 20,
    total: 0,
};

function extractAxiosError(err: unknown, fallback: string): string {
    if (axios.isAxiosError(err)) {
        const data = err.response?.data as
            | { message?: string; errors?: Record<string, string[]> }
            | undefined;
        if (data?.errors) {
            const first = Object.keys(data.errors)[0];
            if (first && data.errors[first]?.[0]) return data.errors[first][0];
        }
        if (data?.message) return data.message;
    }
    return err instanceof Error ? err.message : fallback;
}

function AdditionalChargesContent({
    charges,
    setups,
    zones,
    modules,
    vehicles = [],
    filters,
}: AdditionalChargesProps) {
    const chargeList = charges ?? setups ?? EMPTY_CHARGE_PAGE;
    const toast = useToast();
    const [search, setSearch] = useState(filters?.search ?? '');
    const [zoneFilter, setZoneFilter] = useState(filters?.zone_id ? String(filters.zone_id) : '');
    const [editingId, setEditingId] = useState<number | null>(null);
    const [deleteId, setDeleteId] = useState<number | null>(null);
    const [saving, setSaving] = useState(false);

    const [zoneId, setZoneId] = useState(zones[0]?.id ? String(zones[0].id) : '');
    const [selectedModuleIds, setSelectedModuleIds] = useState<number[]>(modules[0]?.id ? [modules[0].id] : []);
    const [selectedVehicleIds, setSelectedVehicleIds] = useState<number[]>([]);
    const [tierType, setTierType] = useState<SpeedTierType>('both');
    const [chargeType, setChargeType] = useState<ChargeType>('amount');
    const [expressExtraCharge, setExpressExtraCharge] = useState('2.50');
    const [expressReduceTime, setExpressReduceTime] = useState('15');
    const [delayReduceCharge, setDelayReduceCharge] = useState('1.50');
    const [delayAddTime, setDelayAddTime] = useState('20');

    const toggleModule = (id: number) => {
        setSelectedModuleIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
    };

    const toggleVehicle = (id: number) => {
        setSelectedVehicleIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
    };

    const resetForm = () => {
        setEditingId(null);
        setTierType('both');
        setChargeType('amount');
        setSelectedVehicleIds([]);
        setExpressExtraCharge('2.50');
        setExpressReduceTime('15');
        setDelayReduceCharge('1.50');
        setDelayAddTime('20');
    };

    const startEdit = (row: AdditionalChargeRow) => {
        setEditingId(row.id);
        setZoneId(String(row.zone_id));
        setSelectedModuleIds((row.modules ?? []).map((m) => m.id));
        setSelectedVehicleIds((row.vehicles ?? []).map((v) => v.id));
        setTierType(row.type ?? 'both');
        setChargeType(row.charge_type ?? 'amount');
        setExpressExtraCharge(String(row.express_extra_charge ?? row.charge_amount ?? 0));
        setExpressReduceTime(String(row.express_reduce_delivery_time ?? 15));
        setDelayReduceCharge(String(row.delay_reduce_charge ?? 0));
        setDelayAddTime(String(row.delay_add_delivery_time ?? 20));
    };

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        if (!zoneId || selectedModuleIds.length === 0) {
            toast.error('Missing selection', 'Select a zone and at least one module.');
            return;
        }

        const primaryCharge =
            tierType === 'slightly_delayed' ? Number(delayReduceCharge || 0) : Number(expressExtraCharge || 0);

        const payload = {
            zone_id: Number(zoneId),
            module_ids: selectedModuleIds,
            vehicle_ids: selectedVehicleIds,
            type: tierType,
            charge_type: chargeType,
            charge_amount: primaryCharge,
            express_extra_charge: tierType !== 'slightly_delayed' ? Number(expressExtraCharge || 0) : 0,
            express_reduce_delivery_time: tierType !== 'slightly_delayed' ? Number(expressReduceTime || 0) : 0,
            express_reduce_delivery_time_unit: 'min',
            delay_reduce_charge: tierType !== 'express' ? Number(delayReduceCharge || 0) : 0,
            delay_add_delivery_time: tierType !== 'express' ? Number(delayAddTime || 0) : 0,
            delay_add_delivery_time_unit: 'min',
        };

        setSaving(true);
        try {
            if (editingId) {
                await axios.post(`/admin/delivery-management/additional-charge/update/${editingId}`, payload);
                toast.success('Speed tier updated', 'Express / Saver configuration saved.');
            } else {
                await axios.post('/admin/delivery-management/additional-charge/store', payload);
                toast.success('Speed tier created', 'Express / Saver configuration saved.');
            }
            resetForm();
            router.reload();
        } catch (err) {
            toast.error('Save failed', extractAxiosError(err, 'Unable to save speed tier configuration.'));
        } finally {
            setSaving(false);
        }
    };

    const columns: ColumnDef<AdditionalChargeRow>[] = [
        {
            id: 'zone',
            header: 'Zone & Modules',
            accessor: (r) => (
                <div>
                    <p className="font-semibold text-slate-900">{r.zone?.name ?? `Zone #${r.zone_id}`}</p>
                    <div className="mt-1 flex flex-wrap gap-1">
                        {(r.modules ?? []).map((m) => (
                            <span key={m.id} className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                                {m.module_name}
                            </span>
                        ))}
                    </div>
                </div>
            ),
        },
        {
            id: 'express',
            header: 'Express Tier',
            accessor: (r) =>
                Number(r.express_extra_charge ?? 0) > 0 || r.type === 'express' ? (
                    <div className="text-xs">
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 font-semibold text-amber-800">
                            <Zap className="h-3 w-3" />+
                            {r.charge_type === 'percent'
                                ? `${r.express_extra_charge ?? r.charge_amount ?? 0}%`
                                : formatCurrency(r.express_extra_charge ?? r.charge_amount ?? 0)}
                        </span>
                        <p className="mt-1 text-slate-500 tabular-nums">
                            Saves {r.express_reduce_delivery_time ?? 0} mins
                        </p>
                    </div>
                ) : (
                    <span className="text-xs text-slate-400">—</span>
                ),
        },
        {
            id: 'delay',
            header: 'Saver / Slightly Delayed',
            accessor: (r) =>
                Number(r.delay_reduce_charge ?? 0) > 0 || r.type === 'slightly_delayed' ? (
                    <div className="text-xs">
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-800">
                            <Clock className="h-3 w-3" />-
                            {r.charge_type === 'percent'
                                ? `${r.delay_reduce_charge ?? r.charge_amount ?? 0}%`
                                : formatCurrency(r.delay_reduce_charge ?? r.charge_amount ?? 0)}
                        </span>
                        <p className="mt-1 text-slate-500 tabular-nums">
                            +{r.delay_add_delivery_time ?? 0} mins
                        </p>
                    </div>
                ) : (
                    <span className="text-xs text-slate-400">—</span>
                ),
        },
        {
            id: 'vehicles',
            header: 'Vehicles Filter',
            accessor: (r) =>
                r.vehicles && r.vehicles.length > 0 ? (
                    <div className="flex flex-wrap gap-1">
                        {r.vehicles.map((v) => (
                            <span key={v.id} className="rounded bg-sky-50 px-2 py-0.5 text-[11px] font-medium text-sky-800">
                                {v.type}
                            </span>
                        ))}
                    </div>
                ) : (
                    <span className="text-xs text-slate-500">All Vehicles</span>
                ),
        },
        {
            id: 'status',
            header: 'Active',
            align: 'center',
            accessor: (r) => (
                <StatusToggle
                    checked={Boolean(r.status)}
                    label={`Toggle speed tier #${r.id}`}
                    onToggle={async (next) => {
                        await axios.post(`/admin/delivery-management/additional-charge/status/${r.id}`, {
                            status: next ? 1 : 0,
                        });
                        toast.success('Speed tier updated', `Configuration is now ${next ? 'Active' : 'Inactive'}.`);
                        router.reload();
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
                    >
                        <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                        type="button"
                        onClick={() => setDeleteId(r.id)}
                        className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                    >
                        <Trash2 className="h-3.5 w-3.5" />
                    </button>
                </div>
            ),
        },
    ];

    return (
        <div className="space-y-5">
            <form onSubmit={submit} className="space-y-4">
                <FormSection
                    title={editingId ? 'Update Speed Tier Setup' : 'Create Express & Saver Speed Tier'}
                    description="Configure Express priority surcharge and Slightly Delayed (Saver) discount per (Zone, Module)."
                    columns={3}
                >
                    <FormField name="zone_id" label="Singapore Zone" required>
                        <select
                            id="zone_id"
                            value={zoneId}
                            onChange={(e) => setZoneId(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                        >
                            {zones.map((z) => (
                                <option key={z.id} value={z.id}>
                                    {z.name}
                                </option>
                            ))}
                        </select>
                    </FormField>

                    <FormField name="tier_type" label="Enabled Speed Tiers" required>
                        <select
                            id="tier_type"
                            value={tierType}
                            onChange={(e) => setTierType(e.target.value as SpeedTierType)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                        >
                            <option value="both">Both Express & Slightly Delayed</option>
                            <option value="express">Express Priority Only</option>
                            <option value="slightly_delayed">Slightly Delayed (Saver) Only</option>
                        </select>
                    </FormField>

                    <FormField name="charge_type" label="Adjustment Basis" required>
                        <select
                            id="charge_type"
                            value={chargeType}
                            onChange={(e) => setChargeType(e.target.value as ChargeType)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                        >
                            <option value="amount">Fixed Amount (S$)</option>
                            <option value="percent">Percentage (%)</option>
                        </select>
                    </FormField>

                    {tierType !== 'slightly_delayed' && (
                        <>
                            <FormField
                                name="express_extra_charge"
                                label={`Express Extra Charge (${chargeType === 'percent' ? '%' : 'S$'})`}
                                required
                            >
                                <input
                                    id="express_extra_charge"
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    value={expressExtraCharge}
                                    onChange={(e) => setExpressExtraCharge(e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums focus:border-teal-700 focus:outline-none"
                                />
                            </FormField>
                            <FormField name="express_reduce_time" label="Express Time Saved (mins)" required>
                                <input
                                    id="express_reduce_time"
                                    type="number"
                                    min="1"
                                    value={expressReduceTime}
                                    onChange={(e) => setExpressReduceTime(e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums focus:border-teal-700 focus:outline-none"
                                />
                            </FormField>
                            <div className="hidden md:block" />
                        </>
                    )}

                    {tierType !== 'express' && (
                        <>
                            <FormField
                                name="delay_reduce_charge"
                                label={`Saver Fee Discount (${chargeType === 'percent' ? '%' : 'S$'})`}
                                required
                            >
                                <input
                                    id="delay_reduce_charge"
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    value={delayReduceCharge}
                                    onChange={(e) => setDelayReduceCharge(e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums focus:border-teal-700 focus:outline-none"
                                />
                            </FormField>
                            <FormField name="delay_add_time" label="Saver Extra Time (mins)" required>
                                <input
                                    id="delay_add_time"
                                    type="number"
                                    min="1"
                                    value={delayAddTime}
                                    onChange={(e) => setDelayAddTime(e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums focus:border-teal-700 focus:outline-none"
                                />
                            </FormField>
                            <div className="hidden md:block" />
                        </>
                    )}

                    <div className="md:col-span-3">
                        <p className="text-xs font-medium text-slate-700 mb-2">Modules Covered *</p>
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

                    {vehicles.length > 0 && (
                        <div className="md:col-span-3">
                            <p className="text-xs font-medium text-slate-700 mb-2">
                                Eligible Express Vehicle Categories (Optional — leave unchecked for all)
                            </p>
                            <div className="flex flex-wrap gap-2">
                                {vehicles.map((v) => {
                                    const checked = selectedVehicleIds.includes(v.id);
                                    return (
                                        <label
                                            key={v.id}
                                            className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium cursor-pointer ${
                                                checked
                                                    ? 'border-sky-600 bg-sky-50 text-sky-900'
                                                    : 'border-slate-200 bg-white text-slate-700'
                                            }`}
                                        >
                                            <input
                                                type="checkbox"
                                                checked={checked}
                                                onChange={() => toggleVehicle(v.id)}
                                                className="rounded border-slate-300 text-sky-700 focus:ring-sky-700"
                                            />
                                            {v.type}
                                        </label>
                                    );
                                })}
                            </div>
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
                        {saving ? 'Saving...' : editingId ? 'Save Speed Tier' : 'Add Speed Tier'}
                    </button>
                </div>
            </form>

            <DataTable
                columns={columns}
                data={chargeList.data}
                search={{
                    value: search,
                    placeholder: 'Search zone or module...',
                    onChange: (val) => {
                        setSearch(val);
                        router.get(
                            '/admin/delivery-management/additional-charge',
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
                                    '/admin/delivery-management/additional-charge',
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
                            href="/admin/delivery-management/additional-charge/export/xlsx"
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                            <Download className="h-3.5 w-3.5" />
                            Export XLSX
                        </a>
                    </div>
                }
                pagination={{
                    currentPage: chargeList.current_page,
                    perPage: chargeList.per_page,
                    total: chargeList.total,
                    lastPage: chargeList.last_page,
                    onPageChange: (p) =>
                        router.get(
                            '/admin/delivery-management/additional-charge',
                            { page: p, search, zone_id: zoneFilter || undefined },
                            { preserveState: true },
                        ),
                }}
                emptyState={{
                    icon: <Gauge className="h-8 w-8" />,
                    title: 'No speed tiers configured',
                    description: 'Add Express and Slightly Delayed delivery options per zone and module.',
                }}
            />

            <ConfirmModal
                open={deleteId !== null}
                onOpenChange={(o) => !o && setDeleteId(null)}
                title="Delete Speed Tier Setup"
                description="Are you sure you want to remove this Express / Saver configuration?"
                confirmLabel="Delete Setup"
                onConfirm={async () => {
                    if (deleteId) {
                        router.delete(`/admin/delivery-management/additional-charge/delete/${deleteId}`);
                    }
                }}
            />
        </div>
    );
}

export default function AdditionalCharges(props: AdditionalChargesProps) {
    return (
        <AdminShell
            title="Speed Tiers (Express & Saver)"
            subtitle="Configure express delivery surcharges and slightly delayed saver discounts."
        >
            <Head title="Speed Tiers" />
            <AdditionalChargesContent {...props} />
        </AdminShell>
    );
}
