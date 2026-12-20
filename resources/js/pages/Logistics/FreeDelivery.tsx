import { Head, router } from '@inertiajs/react';
import axios from 'axios';
import { Download, Gift, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { DataTable, type ColumnDef } from '@/components/ui/DataTable';
import { FormField, FormSection } from '@/components/ui/FormSection';
import { StatusToggle } from '@/components/ui/StatusToggle';
import { useToast } from '@/components/ui/ToastProvider';
import { AdminShell } from '@/layouts/AdminShell';
import { formatCurrency } from '@/lib/format';
import type { ModuleSummary, Paginated } from '@/types';

type FreeDeliveryType = 'specific_criteria' | 'all_store';

interface FreeDeliveryRow {
    id: number;
    zone_id: number;
    type: FreeDeliveryType;
    minimum_order_amount?: number | null;
    status: boolean;
    zone?: { id: number; name: string } | null;
    modules?: Array<{ id: number; module_name: string }>;
}

interface FreeDeliveryProps {
    rules?: Paginated<FreeDeliveryRow>;
    setups?: Paginated<FreeDeliveryRow>;
    zones: Array<{ id: number; name: string }>;
    modules: ModuleSummary[];
    filters?: {
        search?: string;
        zone_id?: string | number | null;
    };
}

const EMPTY_FREE_DELIVERY_PAGE: Paginated<FreeDeliveryRow> = {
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

function FreeDeliveryContent({ rules, setups, zones, modules, filters }: FreeDeliveryProps) {
    const ruleList = rules ?? setups ?? EMPTY_FREE_DELIVERY_PAGE;
    const toast = useToast();
    const [search, setSearch] = useState(filters?.search ?? '');
    const [zoneFilter, setZoneFilter] = useState(filters?.zone_id ? String(filters.zone_id) : '');
    const [editingId, setEditingId] = useState<number | null>(null);
    const [deleteId, setDeleteId] = useState<number | null>(null);
    const [saving, setSaving] = useState(false);

    const [zoneId, setZoneId] = useState(zones[0]?.id ? String(zones[0].id) : '');
    const [selectedModuleIds, setSelectedModuleIds] = useState<number[]>(modules[0]?.id ? [modules[0].id] : []);
    const [ruleType, setRuleType] = useState<FreeDeliveryType>('specific_criteria');
    const [minOrderAmount, setMinOrderAmount] = useState('50.00');

    const toggleModule = (id: number) => {
        setSelectedModuleIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
    };

    const resetForm = () => {
        setEditingId(null);
        setRuleType('specific_criteria');
        setMinOrderAmount('50.00');
    };

    const startEdit = (row: FreeDeliveryRow) => {
        setEditingId(row.id);
        setZoneId(String(row.zone_id));
        setSelectedModuleIds((row.modules ?? []).map((m) => m.id));
        setRuleType(row.type);
        setMinOrderAmount(
            row.minimum_order_amount !== null && row.minimum_order_amount !== undefined
                ? String(row.minimum_order_amount)
                : '50.00',
        );
    };

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        if (!zoneId || selectedModuleIds.length === 0) {
            toast.error('Missing selection', 'Select a zone and at least one module.');
            return;
        }
        if (ruleType === 'specific_criteria' && (!minOrderAmount || Number(minOrderAmount) < 0)) {
            toast.error('Threshold required', 'Enter a valid minimum order amount.');
            return;
        }

        const payload = {
            zone_id: Number(zoneId),
            module_ids: selectedModuleIds,
            type: ruleType,
            minimum_order_amount: ruleType === 'specific_criteria' ? Number(minOrderAmount) : null,
        };

        setSaving(true);
        try {
            if (editingId) {
                await axios.post(`/admin/delivery-management/free-delivery/update/${editingId}`, payload);
                toast.success('Free delivery updated', 'Threshold rule saved.');
            } else {
                await axios.post('/admin/delivery-management/free-delivery/store', payload);
                toast.success('Free delivery created', 'Threshold rule saved.');
            }
            resetForm();
            router.reload();
        } catch (err) {
            toast.error('Save failed', extractAxiosError(err, 'Unable to save free delivery rule.'));
        } finally {
            setSaving(false);
        }
    };

    const columns: ColumnDef<FreeDeliveryRow>[] = [
        {
            id: 'zone',
            header: 'Zone',
            accessor: (r) => <span className="font-semibold text-slate-900">{r.zone?.name ?? `Zone #${r.zone_id}`}</span>,
        },
        {
            id: 'modules',
            header: 'Modules',
            accessor: (r) =>
                r.modules && r.modules.length > 0 ? (
                    <div className="flex flex-wrap gap-1">
                        {r.modules.map((m) => (
                            <span key={m.id} className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                                {m.module_name}
                            </span>
                        ))}
                    </div>
                ) : (
                    '—'
                ),
        },
        {
            id: 'type',
            header: 'Rule Type',
            accessor: (r) => (
                <span
                    className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        r.type === 'all_store' ? 'bg-emerald-50 text-emerald-800' : 'bg-teal-50 text-teal-800'
                    }`}
                >
                    {r.type === 'all_store' ? 'All Store (Always Free)' : 'Minimum Order Criteria'}
                </span>
            ),
        },
        {
            id: 'minimum_order_amount',
            header: 'Min Order Threshold',
            align: 'right',
            accessor: (r) => (
                <span className="font-semibold tabular-nums text-slate-900">
                    {r.type === 'specific_criteria' && r.minimum_order_amount !== null && r.minimum_order_amount !== undefined
                        ? formatCurrency(r.minimum_order_amount)
                        : 'No Minimum'}
                </span>
            ),
        },
        {
            id: 'status',
            header: 'Active',
            align: 'center',
            accessor: (r) => (
                <StatusToggle
                    checked={Boolean(r.status)}
                    label={`Toggle free delivery rule #${r.id}`}
                    onToggle={async (next) => {
                        await axios.post(`/admin/delivery-management/free-delivery/status/${r.id}`, {
                            status: next ? 1 : 0,
                        });
                        toast.success('Rule updated', `Free delivery rule is now ${next ? 'Active' : 'Inactive'}.`);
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
                    title={editingId ? 'Update Free Delivery Rule' : 'Create Free Delivery Threshold Rule'}
                    description="One rule per (Zone, Module) combination. Waives base delivery fee when criteria are met."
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

                    <FormField name="rule_type" label="Eligibility Mode" required>
                        <select
                            id="rule_type"
                            value={ruleType}
                            onChange={(e) => setRuleType(e.target.value as FreeDeliveryType)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                        >
                            <option value="specific_criteria">Minimum Order Amount</option>
                            <option value="all_store">All Orders (Always Free)</option>
                        </select>
                    </FormField>

                    <FormField
                        name="minimum_order_amount"
                        label="Minimum Order Amount (S$)"
                        required={ruleType === 'specific_criteria'}
                    >
                        <input
                            id="minimum_order_amount"
                            type="number"
                            step="0.01"
                            min="0"
                            disabled={ruleType === 'all_store'}
                            value={ruleType === 'all_store' ? '' : minOrderAmount}
                            onChange={(e) => setMinOrderAmount(e.target.value)}
                            placeholder={ruleType === 'all_store' ? 'Not required for All Orders' : '50.00'}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums disabled:bg-slate-100 focus:border-teal-700 focus:outline-none"
                        />
                    </FormField>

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
                        {saving ? 'Saving...' : editingId ? 'Save Rule' : 'Add Free Delivery Rule'}
                    </button>
                </div>
            </form>

            <DataTable
                columns={columns}
                data={ruleList.data}
                search={{
                    value: search,
                    placeholder: 'Search zone or rule...',
                    onChange: (val) => {
                        setSearch(val);
                        router.get(
                            '/admin/delivery-management/free-delivery',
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
                                    '/admin/delivery-management/free-delivery',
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
                            href="/admin/delivery-management/free-delivery/export/xlsx"
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                            <Download className="h-3.5 w-3.5" />
                            Export XLSX
                        </a>
                    </div>
                }
                pagination={{
                    currentPage: ruleList.current_page,
                    perPage: ruleList.per_page,
                    total: ruleList.total,
                    lastPage: ruleList.last_page,
                    onPageChange: (p) =>
                        router.get(
                            '/admin/delivery-management/free-delivery',
                            { page: p, search, zone_id: zoneFilter || undefined },
                            { preserveState: true },
                        ),
                }}
                emptyState={{
                    icon: <Gift className="h-8 w-8" />,
                    title: 'No free delivery rules',
                    description: 'Add a minimum basket threshold for free Singapore delivery.',
                }}
            />

            <ConfirmModal
                open={deleteId !== null}
                onOpenChange={(o) => !o && setDeleteId(null)}
                title="Delete Free Delivery Rule"
                description="Are you sure you want to delete this free delivery setup?"
                confirmLabel="Delete Rule"
                onConfirm={async () => {
                    if (deleteId) {
                        router.delete(`/admin/delivery-management/free-delivery/delete/${deleteId}`);
                    }
                }}
            />
        </div>
    );
}

export default function FreeDelivery(props: FreeDeliveryProps) {
    return (
        <AdminShell
            title="Free Delivery Thresholds"
            subtitle="Configure minimum order amounts for free delivery waivers across zones and modules."
        >
            <Head title="Free Delivery" />
            <FreeDeliveryContent {...props} />
        </AdminShell>
    );
}
