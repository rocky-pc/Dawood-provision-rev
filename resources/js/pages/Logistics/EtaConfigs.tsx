import { Head, router } from '@inertiajs/react';
import axios from 'axios';
import { Clock, Download, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { DataTable, type ColumnDef } from '@/components/ui/DataTable';
import { FormField, FormSection } from '@/components/ui/FormSection';
import { StatusToggle } from '@/components/ui/StatusToggle';
import { useToast } from '@/components/ui/ToastProvider';
import { AdminShell } from '@/layouts/AdminShell';
import type { ModuleSummary, Paginated } from '@/types';

type EtaMethod = 'distance_based' | 'fixed_delivery_time';

interface EtaConfigRow {
    id: number;
    name: string;
    zone_id: number;
    calculation_method: EtaMethod;
    minimum_delivery_time: number;
    preparation_buffer?: number;
    prep_buffer?: number;
    transit_buffer: number;
    time_gap?: number | null;
    status: boolean;
    zone?: { id: number; name: string } | null;
    modules?: Array<{ id: number; module_name: string }>;
}

interface EtaConfigsProps {
    configs?: Paginated<EtaConfigRow>;
    configurations?: Paginated<EtaConfigRow>;
    zones: Array<{ id: number; name: string }>;
    modules: ModuleSummary[];
    filters?: {
        search?: string;
    };
}

const EMPTY_ETA_PAGE: Paginated<EtaConfigRow> = {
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

function EtaConfigsContent({ configs, configurations, zones, modules, filters }: EtaConfigsProps) {
    const configList = configs ?? configurations ?? EMPTY_ETA_PAGE;
    const toast = useToast();
    const [search, setSearch] = useState(filters?.search ?? '');
    const [editingId, setEditingId] = useState<number | null>(null);
    const [deleteId, setDeleteId] = useState<number | null>(null);
    const [saving, setSaving] = useState(false);

    const [name, setName] = useState('');
    const [zoneId, setZoneId] = useState(zones[0]?.id ? String(zones[0].id) : '');
    const [selectedModuleIds, setSelectedModuleIds] = useState<number[]>(modules[0]?.id ? [modules[0].id] : []);
    const [method, setMethod] = useState<EtaMethod>('distance_based');
    const [minDeliveryTime, setMinDeliveryTime] = useState('25');
    const [prepBuffer, setPrepBuffer] = useState('10');
    const [transitBuffer, setTransitBuffer] = useState('10');
    const [timeGap, setTimeGap] = useState('10');

    const toggleModule = (id: number) => {
        setSelectedModuleIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
    };

    const resetForm = () => {
        setEditingId(null);
        setName('');
        setMethod('distance_based');
        setMinDeliveryTime('25');
        setPrepBuffer('10');
        setTransitBuffer('10');
        setTimeGap('10');
    };

    const startEdit = (row: EtaConfigRow) => {
        setEditingId(row.id);
        setName(row.name);
        setZoneId(String(row.zone_id));
        setSelectedModuleIds((row.modules ?? []).map((m) => m.id));
        setMethod(row.calculation_method);
        setMinDeliveryTime(String(row.minimum_delivery_time));
        setPrepBuffer(String(row.preparation_buffer ?? row.prep_buffer ?? 0));
        setTransitBuffer(String(row.transit_buffer ?? 0));
        setTimeGap(row.time_gap !== null && row.time_gap !== undefined ? String(row.time_gap) : '5');
    };

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        if (!name.trim() || !zoneId || selectedModuleIds.length === 0) {
            toast.error('Missing fields', 'Enter a configuration name, zone, and at least one module.');
            return;
        }

        const payload = {
            name: name.trim(),
            zone_id: Number(zoneId),
            module_ids: selectedModuleIds,
            calculation_method: method,
            minimum_delivery_time: Number(minDeliveryTime || 1),
            preparation_buffer: Number(prepBuffer || 0),
            prep_buffer: Number(prepBuffer || 0),
            transit_buffer: Number(transitBuffer || 0),
            time_gap: method === 'distance_based' ? Number(timeGap || 0) : null,
        };

        setSaving(true);
        try {
            if (editingId) {
                await axios.post(`/admin/delivery-management/eta/update/${editingId}`, payload);
                toast.success('ETA configuration updated', `${name} saved.`);
            } else {
                await axios.post('/admin/delivery-management/eta/store', payload);
                toast.success('ETA configuration created', `${name} saved.`);
            }
            resetForm();
            router.reload();
        } catch (err) {
            toast.error('Save failed', extractAxiosError(err, 'Unable to save ETA configuration.'));
        } finally {
            setSaving(false);
        }
    };

    const computedMin = Math.max(Number(prepBuffer || 0) + Number(transitBuffer || 0), Number(minDeliveryTime || 1));
    const computedMax = method === 'distance_based' ? computedMin + Number(timeGap || 0) : null;

    const columns: ColumnDef<EtaConfigRow>[] = [
        {
            id: 'name',
            header: 'Configuration',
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
            id: 'method',
            header: 'Method & Window',
            accessor: (r) => {
                const prep = r.preparation_buffer ?? r.prep_buffer ?? 0;
                const minEta = Math.max(prep + r.transit_buffer, r.minimum_delivery_time);
                const maxEta = r.calculation_method === 'distance_based' ? minEta + (r.time_gap ?? 5) : null;
                return (
                    <div>
                        <span className="inline-flex rounded-full bg-teal-50 px-2.5 py-0.5 text-xs font-medium text-teal-800">
                            {r.calculation_method === 'distance_based' ? 'Distance Based' : 'Fixed Delivery Time'}
                        </span>
                        <p className="mt-1 text-xs text-slate-500 tabular-nums">
                            ETA: {maxEta ? `${minEta}–${maxEta} min` : `${minEta} min`} · Prep {prep}m + Transit {r.transit_buffer}m
                        </p>
                    </div>
                );
            },
        },
        {
            id: 'status',
            header: 'Active',
            align: 'center',
            accessor: (r) => (
                <StatusToggle
                    checked={Boolean(r.status)}
                    label={`Toggle ETA status for ${r.name}`}
                    onToggle={async (next) => {
                        try {
                            await axios.post(`/admin/delivery-management/eta/status/${r.id}`, {
                                status: next ? 1 : 0,
                            });
                            toast.success('ETA status updated', `${r.name} is now ${next ? 'Active' : 'Inactive'}.`);
                            router.reload();
                        } catch (err) {
                            throw new Error(extractAxiosError(err, 'Cannot deactivate the only active ETA config for a module in this zone.'));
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
                        title="Edit ETA config"
                    >
                        <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                        type="button"
                        onClick={() => setDeleteId(r.id)}
                        className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                        title="Delete ETA config"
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
                    title={editingId ? 'Update ETA Configuration' : 'Create ETA Configuration'}
                    description="All durations are in minutes. Required per (Zone, Module) for Z3 zone activation."
                    columns={3}
                >
                    <FormField name="eta_name" label="Configuration Name" required>
                        <input
                            id="eta_name"
                            type="text"
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            placeholder="e.g. Central SG Grocery ETA"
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
                            {zones.map((z) => (
                                <option key={z.id} value={z.id}>
                                    {z.name}
                                </option>
                            ))}
                        </select>
                    </FormField>

                    <FormField name="calculation_method" label="Calculation Method" required>
                        <select
                            id="calculation_method"
                            value={method}
                            onChange={(e) => setMethod(e.target.value as EtaMethod)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                        >
                            <option value="distance_based">Distance Based (Range Window)</option>
                            <option value="fixed_delivery_time">Fixed Delivery Time</option>
                        </select>
                    </FormField>

                    <FormField name="minimum_delivery_time" label="Minimum Delivery Time (min)" required>
                        <input
                            id="minimum_delivery_time"
                            type="number"
                            min="1"
                            value={minDeliveryTime}
                            onChange={(e) => setMinDeliveryTime(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums focus:border-teal-700 focus:outline-none"
                        />
                    </FormField>

                    <FormField name="prep_buffer" label="Preparation Buffer (min)" required>
                        <input
                            id="prep_buffer"
                            type="number"
                            min="0"
                            value={prepBuffer}
                            onChange={(e) => setPrepBuffer(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums focus:border-teal-700 focus:outline-none"
                        />
                    </FormField>

                    <FormField name="transit_buffer" label="Transit Buffer (min)" required>
                        <input
                            id="transit_buffer"
                            type="number"
                            min="0"
                            value={transitBuffer}
                            onChange={(e) => setTransitBuffer(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums focus:border-teal-700 focus:outline-none"
                        />
                    </FormField>

                    {method === 'distance_based' && (
                        <FormField name="time_gap" label="Time Gap Window (min)" hint="Added above min ETA to display a range">
                            <input
                                id="time_gap"
                                type="number"
                                min="0"
                                value={timeGap}
                                onChange={(e) => setTimeGap(e.target.value)}
                                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums focus:border-teal-700 focus:outline-none"
                            />
                        </FormField>
                    )}

                    <div className="md:col-span-2">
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

                    <div className="md:col-span-3 flex items-center justify-between rounded-lg bg-slate-50 border border-slate-200 px-4 py-2.5 text-xs">
                        <span className="text-slate-600">Preview Baseline Estimate:</span>
                        <span className="font-semibold text-teal-800 tabular-nums">
                            {computedMax ? `${computedMin} – ${computedMax} mins` : `${computedMin} mins`}
                        </span>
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
                        {saving ? 'Saving...' : editingId ? 'Save ETA Config' : 'Create ETA Config'}
                    </button>
                </div>
            </form>

            <DataTable
                columns={columns}
                data={configList.data}
                search={{
                    value: search,
                    placeholder: 'Search ETA configuration...',
                    onChange: (val) => {
                        setSearch(val);
                        router.get('/admin/delivery-management/eta', { search: val }, { preserveState: true, replace: true });
                    },
                }}
                toolbarSlot={
                    <a
                        href="/admin/delivery-management/eta/export/xlsx"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                        <Download className="h-3.5 w-3.5" />
                        Export XLSX
                    </a>
                }
                pagination={{
                    currentPage: configList.current_page,
                    perPage: configList.per_page,
                    total: configList.total,
                    lastPage: configList.last_page,
                    onPageChange: (p) =>
                        router.get('/admin/delivery-management/eta', { page: p, search }, { preserveState: true }),
                }}
                emptyState={{
                    icon: <Clock className="h-8 w-8" />,
                    title: 'No ETA configurations',
                    description: 'Create an ETA configuration so customers see accurate Singapore delivery windows.',
                }}
            />

            <ConfirmModal
                open={deleteId !== null}
                onOpenChange={(o) => !o && setDeleteId(null)}
                title="Delete ETA Configuration"
                description="Deleting the only ETA config for an active zone-module pair is prevented by Z3 readiness rules."
                confirmLabel="Delete ETA Config"
                onConfirm={async () => {
                    if (deleteId) {
                        router.delete(`/admin/delivery-management/eta/delete/${deleteId}`);
                    }
                }}
            />
        </div>
    );
}

export default function EtaConfigs(props: EtaConfigsProps) {
    return (
        <AdminShell
            title="ETA Configurations"
            subtitle="Configure preparation buffers, transit buffers, and distance-based or fixed delivery windows."
        >
            <Head title="ETA Configurations" />
            <EtaConfigsContent {...props} />
        </AdminShell>
    );
}
