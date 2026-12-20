import { Head, router } from '@inertiajs/react';
import axios from 'axios';
import { Bike, Download, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { DataTable, type ColumnDef } from '@/components/ui/DataTable';
import { FormField, FormSection } from '@/components/ui/FormSection';
import { StatusToggle } from '@/components/ui/StatusToggle';
import { useToast } from '@/components/ui/ToastProvider';
import { AdminShell } from '@/layouts/AdminShell';
import { formatCurrency } from '@/lib/format';
import type { Paginated } from '@/types';

interface VehicleRow {
    id: number;
    type: string;
    name?: string | null;
    starting_coverage_area: number;
    maximum_coverage_area: number;
    max_weight: number;
    extra_charges: number;
    max_length?: number | null;
    max_width?: number | null;
    max_height?: number | null;
    priority?: number | null;
    description?: string | null;
    status: boolean;
    delivery_men_count?: number;
}

interface VehiclesProps {
    vehicles: Paginated<VehicleRow>;
    filters?: {
        search?: string;
    };
}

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

function VehiclesContent({ vehicles, filters }: VehiclesProps) {
    const toast = useToast();
    const [search, setSearch] = useState(filters?.search ?? '');
    const [editingId, setEditingId] = useState<number | null>(null);
    const [deleteId, setDeleteId] = useState<number | null>(null);
    const [saving, setSaving] = useState(false);

    const [type, setType] = useState('');
    const [startingCoverage, setStartingCoverage] = useState('0');
    const [maximumCoverage, setMaximumCoverage] = useState('15');
    const [maxWeight, setMaxWeight] = useState('25');
    const [extraCharges, setExtraCharges] = useState('0.00');
    const [maxLength, setMaxLength] = useState('60');
    const [maxWidth, setMaxWidth] = useState('45');
    const [maxHeight, setMaxHeight] = useState('45');
    const [description, setDescription] = useState('');

    const resetForm = () => {
        setEditingId(null);
        setType('');
        setStartingCoverage('0');
        setMaximumCoverage('15');
        setMaxWeight('25');
        setExtraCharges('0.00');
        setMaxLength('60');
        setMaxWidth('45');
        setMaxHeight('45');
        setDescription('');
    };

    const startEdit = (row: VehicleRow) => {
        setEditingId(row.id);
        setType(row.type);
        setStartingCoverage(String(row.starting_coverage_area ?? 0));
        setMaximumCoverage(String(row.maximum_coverage_area ?? 15));
        setMaxWeight(String(row.max_weight ?? 0));
        setExtraCharges(String(row.extra_charges ?? 0));
        setMaxLength(row.max_length !== null && row.max_length !== undefined ? String(row.max_length) : '');
        setMaxWidth(row.max_width !== null && row.max_width !== undefined ? String(row.max_width) : '');
        setMaxHeight(row.max_height !== null && row.max_height !== undefined ? String(row.max_height) : '');
        setDescription(row.description ?? '');
    };

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        if (!type.trim()) {
            toast.error('Vehicle type required', 'Enter a vehicle category name.');
            return;
        }
        if (Number(maximumCoverage) <= Number(startingCoverage)) {
            toast.error('Invalid coverage band', 'Maximum coverage distance must exceed starting coverage.');
            return;
        }

        const payload = {
            type: type.trim(),
            name: type.trim(),
            starting_coverage_area: Number(startingCoverage || 0),
            maximum_coverage_area: Number(maximumCoverage || 0),
            max_weight: Number(maxWeight || 0),
            extra_charges: Number(extraCharges || 0),
            max_length: maxLength !== '' ? Number(maxLength) : null,
            max_width: maxWidth !== '' ? Number(maxWidth) : null,
            max_height: maxHeight !== '' ? Number(maxHeight) : null,
            description: description.trim() || null,
        };

        setSaving(true);
        try {
            if (editingId) {
                await axios.post(`/admin/delivery-management/vehicle/update/${editingId}`, payload);
                toast.success('Vehicle updated', `${type} saved.`);
            } else {
                await axios.post('/admin/delivery-management/vehicle/store', payload);
                toast.success('Vehicle created', `${type} added.`);
            }
            resetForm();
            router.reload();
        } catch (err) {
            toast.error('Save failed', extractAxiosError(err, 'Unable to save vehicle category.'));
        } finally {
            setSaving(false);
        }
    };

    const columns: ColumnDef<VehicleRow>[] = [
        {
            id: 'type',
            header: 'Vehicle Category',
            accessor: (r) => (
                <div>
                    <p className="font-semibold text-slate-900">{r.type}</p>
                    {r.description && <p className="text-xs text-slate-500 truncate max-w-xs">{r.description}</p>}
                </div>
            ),
        },
        {
            id: 'coverage',
            header: 'Coverage Band',
            accessor: (r) => (
                <span className="text-xs font-medium text-slate-700 tabular-nums">
                    {r.starting_coverage_area} – {r.maximum_coverage_area} km
                </span>
            ),
        },
        {
            id: 'caps',
            header: 'Dimensions & Max Weight',
            accessor: (r) => (
                <div className="text-xs text-slate-700 tabular-nums">
                    <p className="font-semibold">Max {r.max_weight} kg</p>
                    {(r.max_length || r.max_width || r.max_height) && (
                        <p className="text-[11px] text-slate-500">
                            {r.max_length ?? '—'} × {r.max_width ?? '—'} × {r.max_height ?? '—'} cm
                        </p>
                    )}
                </div>
            ),
        },
        {
            id: 'extra_charges',
            header: 'Extra Charge',
            align: 'right',
            accessor: (r) => <span className="font-semibold tabular-nums">{formatCurrency(r.extra_charges)}</span>,
        },
        {
            id: 'riders',
            header: 'Riders',
            align: 'center',
            accessor: (r) => <span className="tabular-nums text-xs">{r.delivery_men_count ?? 0}</span>,
        },
        {
            id: 'status',
            header: 'Active',
            align: 'center',
            accessor: (r) => (
                <StatusToggle
                    checked={Boolean(r.status)}
                    label={`Toggle status for ${r.type}`}
                    onToggle={async (next) => {
                        await axios.post(`/admin/delivery-management/vehicle/status/${r.id}`, {
                            status: next ? 1 : 0,
                        });
                        toast.success('Vehicle updated', `${r.type} is now ${next ? 'Active' : 'Inactive'}.`);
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
                    title={editingId ? 'Update Vehicle Category' : 'Add Delivery Vehicle Category'}
                    description="Define Singapore fleet vehicle coverage distance, parcel dimensions (cm), weight capacity (kg), and extra charges."
                    columns={3}
                >
                    <FormField name="vehicle_type" label="Vehicle Category Name" required>
                        <input
                            id="vehicle_type"
                            type="text"
                            value={type}
                            onChange={(e) => setType(e.target.value)}
                            placeholder="e.g. Cargo Van / E-Bike"
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                        />
                    </FormField>

                    <FormField name="starting_coverage" label="Min Coverage Distance (km)" required>
                        <input
                            id="starting_coverage"
                            type="number"
                            step="0.1"
                            min="0"
                            value={startingCoverage}
                            onChange={(e) => setStartingCoverage(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums focus:border-teal-700 focus:outline-none"
                        />
                    </FormField>

                    <FormField name="maximum_coverage" label="Max Coverage Distance (km)" required>
                        <input
                            id="maximum_coverage"
                            type="number"
                            step="0.1"
                            min="0.1"
                            value={maximumCoverage}
                            onChange={(e) => setMaximumCoverage(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums focus:border-teal-700 focus:outline-none"
                        />
                    </FormField>

                    <FormField name="max_weight" label="Max Weight Cap (kg)" required>
                        <input
                            id="max_weight"
                            type="number"
                            step="0.01"
                            min="0.01"
                            value={maxWeight}
                            onChange={(e) => setMaxWeight(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums focus:border-teal-700 focus:outline-none"
                        />
                    </FormField>

                    <FormField name="extra_charges" label="Extra Vehicle Charge (S$)" required>
                        <input
                            id="extra_charges"
                            type="number"
                            step="0.01"
                            min="0"
                            value={extraCharges}
                            onChange={(e) => setExtraCharges(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums focus:border-teal-700 focus:outline-none"
                        />
                    </FormField>

                    <div className="grid grid-cols-3 gap-2">
                        <FormField name="max_length" label="Length (cm)">
                            <input
                                id="max_length"
                                type="number"
                                min="0"
                                step="0.1"
                                value={maxLength}
                                onChange={(e) => setMaxLength(e.target.value)}
                                className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm tabular-nums focus:border-teal-700 focus:outline-none"
                            />
                        </FormField>
                        <FormField name="max_width" label="Width (cm)">
                            <input
                                id="max_width"
                                type="number"
                                min="0"
                                step="0.1"
                                value={maxWidth}
                                onChange={(e) => setMaxWidth(e.target.value)}
                                className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm tabular-nums focus:border-teal-700 focus:outline-none"
                            />
                        </FormField>
                        <FormField name="max_height" label="Height (cm)">
                            <input
                                id="max_height"
                                type="number"
                                min="0"
                                step="0.1"
                                value={maxHeight}
                                onChange={(e) => setMaxHeight(e.target.value)}
                                className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm tabular-nums focus:border-teal-700 focus:outline-none"
                            />
                        </FormField>
                    </div>

                    <FormField name="description" label="Notes / Description (Optional)" className="md:col-span-3">
                        <input
                            id="description"
                            type="text"
                            value={description}
                            onChange={(e) => setDescription(e.target.value)}
                            placeholder="e.g. Suitable for chilled groceries & bulk carton deliveries"
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                        />
                    </FormField>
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
                        {saving ? 'Saving...' : editingId ? 'Save Vehicle' : 'Add Vehicle Category'}
                    </button>
                </div>
            </form>

            <DataTable
                columns={columns}
                data={vehicles.data}
                search={{
                    value: search,
                    placeholder: 'Search vehicle category...',
                    onChange: (val) => {
                        setSearch(val);
                        router.get('/admin/delivery-management/vehicle', { search: val }, { preserveState: true, replace: true });
                    },
                }}
                toolbarSlot={
                    <a
                        href="/admin/delivery-management/vehicle/export/xlsx"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                        <Download className="h-3.5 w-3.5" />
                        Export XLSX
                    </a>
                }
                pagination={{
                    currentPage: vehicles.current_page,
                    perPage: vehicles.per_page,
                    total: vehicles.total,
                    lastPage: vehicles.last_page,
                    onPageChange: (p) =>
                        router.get('/admin/delivery-management/vehicle', { page: p, search }, { preserveState: true }),
                }}
                emptyState={{
                    icon: <Bike className="h-8 w-8" />,
                    title: 'No vehicle categories',
                    description: 'Define delivery vehicle categories with weight and dimension limits.',
                }}
            />

            <ConfirmModal
                open={deleteId !== null}
                onOpenChange={(o) => !o && setDeleteId(null)}
                title="Delete Vehicle Category"
                description="Vehicle categories assigned to deliverymen or speed tier setups cannot be deleted."
                confirmLabel="Delete Vehicle"
                onConfirm={async () => {
                    if (deleteId) {
                        router.delete(`/admin/delivery-management/vehicle/delete/${deleteId}`);
                    }
                }}
            />
        </div>
    );
}

export default function Vehicles(props: VehiclesProps) {
    return (
        <AdminShell
            title="Delivery Vehicle Categories"
            subtitle="Manage fleet vehicle types, coverage ranges, parcel dimensions, weight caps, and extra fees."
        >
            <Head title="Vehicle Categories" />
            <VehiclesContent {...props} />
        </AdminShell>
    );
}
