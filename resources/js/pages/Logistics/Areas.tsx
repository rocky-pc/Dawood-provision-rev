import { Head, router, useForm } from '@inertiajs/react';
import axios from 'axios';
import { Download, MapPin, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { DataTable, type ColumnDef } from '@/components/ui/DataTable';
import { FormField, FormSection } from '@/components/ui/FormSection';
import { StatusToggle } from '@/components/ui/StatusToggle';
import { useToast } from '@/components/ui/ToastProvider';
import { AdminShell } from '@/layouts/AdminShell';
import type { Paginated } from '@/types';

interface AreaRow {
    id: number;
    zone_id: number;
    name: string;
    display_name?: string | null;
    status: boolean;
    zone?: { id: number; name: string } | null;
}

interface AreasProps {
    areas: Paginated<AreaRow>;
    zones: Array<{ id: number; name: string }>;
    filters?: {
        search?: string;
        zone_id?: string | number | null;
    };
}

function AreasContent({ areas, zones, filters }: AreasProps) {
    const toast = useToast();
    const [editingId, setEditingId] = useState<number | null>(null);
    const [deleteId, setDeleteId] = useState<number | null>(null);
    const [search, setSearch] = useState(filters?.search ?? '');
    const [zoneFilter, setZoneFilter] = useState(filters?.zone_id ? String(filters.zone_id) : '');

    const form = useForm({
        zone_id: zones[0]?.id ? String(zones[0].id) : '',
        name: '',
        display_name: '',
    });

    const startEdit = (row: AreaRow) => {
        setEditingId(row.id);
        form.setData({
            zone_id: String(row.zone_id),
            name: row.name,
            display_name: row.display_name ?? '',
        });
    };

    const submit = (e: FormEvent) => {
        e.preventDefault();
        if (editingId) {
            form.post(`/admin/delivery-management/area/update/${editingId}`, {
                onSuccess: () => {
                    setEditingId(null);
                    form.reset('name', 'display_name');
                },
            });
        } else {
            form.post('/admin/delivery-management/area/store', {
                onSuccess: () => form.reset('name', 'display_name'),
            });
        }
    };

    const columns: ColumnDef<AreaRow>[] = [
        {
            id: 'name',
            header: 'Neighborhood / Area',
            accessor: (r) => (
                <div>
                    <p className="font-semibold text-slate-900">{r.name}</p>
                    {r.display_name && r.display_name !== r.name && (
                        <p className="text-xs text-slate-500">Display: {r.display_name}</p>
                    )}
                </div>
            ),
        },
        {
            id: 'zone',
            header: 'Zone',
            accessor: (r) => (
                <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                    {r.zone?.name ?? `Zone #${r.zone_id}`}
                </span>
            ),
        },
        {
            id: 'status',
            header: 'Status',
            align: 'center',
            accessor: (r) => (
                <StatusToggle
                    checked={Boolean(r.status)}
                    label={`Toggle status for ${r.name}`}
                    onToggle={async (next) => {
                        await axios.post(`/admin/delivery-management/area/status/${r.id}`, {
                            status: next ? 1 : 0,
                        });
                        toast.success('Area updated', `${r.name} is now ${next ? 'Active' : 'Inactive'}.`);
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
                        title="Edit area"
                    >
                        <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                        type="button"
                        onClick={() => setDeleteId(r.id)}
                        className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                        title="Delete area"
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
                    title={editingId ? 'Update Singapore Area' : 'Add Singapore Area'}
                    description="Use full neighborhood names (e.g. Potong Pasir, Toa Payoh, Bishan, Serangoon)."
                    columns={3}
                >
                    <FormField name="zone_id" label="Singapore Zone" required error={form.errors.zone_id}>
                        <select
                            id="zone_id"
                            value={form.data.zone_id}
                            onChange={(e) => form.setData('zone_id', e.target.value)}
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

                    <FormField name="name" label="Full Neighborhood Name" required error={form.errors.name}>
                        <input
                            id="name"
                            type="text"
                            value={form.data.name}
                            onChange={(e) => form.setData('name', e.target.value)}
                            placeholder="e.g. Potong Pasir"
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                        />
                    </FormField>

                    <FormField name="display_name" label="Display Name (Optional)" error={form.errors.display_name}>
                        <input
                            id="display_name"
                            type="text"
                            value={form.data.display_name}
                            onChange={(e) => form.setData('display_name', e.target.value)}
                            placeholder="e.g. Potong Pasir Estate"
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                        />
                    </FormField>
                </FormSection>

                <div className="flex justify-end gap-2">
                    {editingId && (
                        <button
                            type="button"
                            onClick={() => {
                                setEditingId(null);
                                form.reset('name', 'display_name');
                            }}
                            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                        >
                            Cancel
                        </button>
                    )}
                    <button
                        type="submit"
                        disabled={form.processing}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-5 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                    >
                        <Plus className="h-4 w-4" />
                        {editingId ? 'Save Area' : 'Add Area'}
                    </button>
                </div>
            </form>

            <DataTable
                columns={columns}
                data={areas.data}
                search={{
                    value: search,
                    placeholder: 'Search area name...',
                    onChange: (val) => {
                        setSearch(val);
                        router.get(
                            '/admin/delivery-management/area',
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
                                const nextZone = e.target.value;
                                setZoneFilter(nextZone);
                                router.get(
                                    '/admin/delivery-management/area',
                                    { search, zone_id: nextZone || undefined },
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
                            href={`/admin/delivery-management/area/export/xlsx?zone_id=${zoneFilter || 'all'}&search=${encodeURIComponent(search)}`}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                            <Download className="h-3.5 w-3.5" />
                            Export XLSX
                        </a>
                    </div>
                }
                pagination={{
                    currentPage: areas.current_page,
                    perPage: areas.per_page,
                    total: areas.total,
                    lastPage: areas.last_page,
                    onPageChange: (p) =>
                        router.get(
                            '/admin/delivery-management/area',
                            { page: p, search, zone_id: zoneFilter || undefined },
                            { preserveState: true },
                        ),
                }}
                emptyState={{
                    icon: <MapPin className="h-8 w-8" />,
                    title: 'No Singapore areas found',
                    description: 'Add full neighborhood names to enable area-wise delivery pricing.',
                }}
            />

            <ConfirmModal
                open={deleteId !== null}
                onOpenChange={(o) => !o && setDeleteId(null)}
                title="Delete Singapore Area"
                description="Removing this area will delete it from any area-wise delivery rule charges."
                confirmLabel="Delete Area"
                onConfirm={async () => {
                    if (deleteId) {
                        router.delete(`/admin/delivery-management/area/delete/${deleteId}`);
                    }
                }}
            />
        </div>
    );
}

export default function Areas(props: AreasProps) {
    return (
        <AdminShell title="Singapore Areas" subtitle="Configure full neighborhood coverage names per Singapore delivery zone.">
            <Head title="Singapore Areas" />
            <AreasContent {...props} />
        </AdminShell>
    );
}
