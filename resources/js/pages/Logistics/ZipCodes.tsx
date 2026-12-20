import { Head, router, useForm } from '@inertiajs/react';
import axios from 'axios';
import { Download, Hash, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { DataTable, type ColumnDef } from '@/components/ui/DataTable';
import { FormField, FormSection } from '@/components/ui/FormSection';
import { StatusToggle } from '@/components/ui/StatusToggle';
import { useToast } from '@/components/ui/ToastProvider';
import { AdminShell } from '@/layouts/AdminShell';
import type { Paginated } from '@/types';

interface ZipCodeRow {
    id: number;
    zone_id: number;
    zip_code: string;
    prefix?: string | null;
    status: boolean;
    zone?: { id: number; name: string } | null;
}

interface ZipCodesProps {
    zipCodes: Paginated<ZipCodeRow>;
    zones: Array<{ id: number; name: string }>;
    filters?: {
        search?: string;
        zone_id?: string | number | null;
    };
}

function ZipCodesContent({ zipCodes, zones, filters }: ZipCodesProps) {
    const toast = useToast();
    const [editingId, setEditingId] = useState<number | null>(null);
    const [deleteId, setDeleteId] = useState<number | null>(null);
    const [search, setSearch] = useState(filters?.search ?? '');
    const [zoneFilter, setZoneFilter] = useState(filters?.zone_id ? String(filters.zone_id) : '');

    const form = useForm({
        zone_id: zones[0]?.id ? String(zones[0].id) : '',
        zip_code: '',
        prefix: '',
    });

    const startEdit = (row: ZipCodeRow) => {
        setEditingId(row.id);
        form.setData({
            zone_id: String(row.zone_id),
            zip_code: row.zip_code,
            prefix: row.prefix ?? row.zip_code.slice(0, 2),
        });
    };

    const handleZipChange = (val: string) => {
        const cleaned = val.trim();
        form.setData({
            ...form.data,
            zip_code: cleaned,
            prefix: cleaned.length >= 2 ? cleaned.slice(0, 2) : form.data.prefix,
        });
    };

    const submit = (e: FormEvent) => {
        e.preventDefault();
        if (editingId) {
            form.post(`/admin/delivery-management/zip-code/update/${editingId}`, {
                onSuccess: () => {
                    setEditingId(null);
                    form.reset('zip_code', 'prefix');
                },
            });
        } else {
            form.post('/admin/delivery-management/zip-code/store', {
                onSuccess: () => form.reset('zip_code', 'prefix'),
            });
        }
    };

    const columns: ColumnDef<ZipCodeRow>[] = [
        {
            id: 'zip_code',
            header: 'Postal / Zip Code',
            accessor: (r) => (
                <div className="flex items-center gap-2">
                    <span className="font-mono font-semibold text-slate-900">{r.zip_code}</span>
                    <span className="rounded bg-teal-50 px-2 py-0.5 text-[11px] font-medium text-teal-800">
                        Sector {r.prefix ?? r.zip_code.slice(0, 2)}
                    </span>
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
                    label={`Toggle status for ${r.zip_code}`}
                    onToggle={async (next) => {
                        await axios.post(`/admin/delivery-management/zip-code/status/${r.id}`, {
                            status: next ? 1 : 0,
                        });
                        toast.success('Postal code updated', `${r.zip_code} is now ${next ? 'Active' : 'Inactive'}.`);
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
                        title="Edit postal code"
                    >
                        <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                        type="button"
                        onClick={() => setDeleteId(r.id)}
                        className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                        title="Delete postal code"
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
                    title={editingId ? 'Update Singapore Postal / Sector Code' : 'Add Singapore Postal / Sector Code'}
                    description="Enter a 6-digit Singapore postal code (e.g. 350137) or 2-digit postal sector prefix (e.g. 35)."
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

                    <FormField
                        name="zip_code"
                        label="Postal Code / Sector"
                        required
                        error={form.errors.zip_code}
                        hint="e.g. 350137 (Potong Pasir) or sector prefix 35"
                    >
                        <input
                            id="zip_code"
                            type="text"
                            value={form.data.zip_code}
                            onChange={(e) => handleZipChange(e.target.value)}
                            placeholder="350137"
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-teal-700 focus:outline-none"
                        />
                    </FormField>

                    <FormField
                        name="prefix"
                        label="Sector Prefix"
                        error={form.errors.prefix}
                        hint="Auto-derived from first 2 digits"
                    >
                        <input
                            id="prefix"
                            type="text"
                            maxLength={6}
                            value={form.data.prefix}
                            onChange={(e) => form.setData('prefix', e.target.value)}
                            placeholder="35"
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-teal-700 focus:outline-none"
                        />
                    </FormField>
                </FormSection>

                <div className="flex justify-end gap-2">
                    {editingId && (
                        <button
                            type="button"
                            onClick={() => {
                                setEditingId(null);
                                form.reset('zip_code', 'prefix');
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
                        {editingId ? 'Save Postal Code' : 'Add Postal Code'}
                    </button>
                </div>
            </form>

            <DataTable
                columns={columns}
                data={zipCodes.data}
                search={{
                    value: search,
                    placeholder: 'Search postal code or sector...',
                    onChange: (val) => {
                        setSearch(val);
                        router.get(
                            '/admin/delivery-management/zip-code',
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
                                    '/admin/delivery-management/zip-code',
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
                            href={`/admin/delivery-management/zip-code/export/xlsx?zone_id=${zoneFilter || 'all'}&search=${encodeURIComponent(search)}`}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                            <Download className="h-3.5 w-3.5" />
                            Export XLSX
                        </a>
                    </div>
                }
                pagination={{
                    currentPage: zipCodes.current_page,
                    perPage: zipCodes.per_page,
                    total: zipCodes.total,
                    lastPage: zipCodes.last_page,
                    onPageChange: (p) =>
                        router.get(
                            '/admin/delivery-management/zip-code',
                            { page: p, search, zone_id: zoneFilter || undefined },
                            { preserveState: true },
                        ),
                }}
                emptyState={{
                    icon: <Hash className="h-8 w-8" />,
                    title: 'No postal codes configured',
                    description: 'Add Singapore postal sectors or 6-digit codes like 350137.',
                }}
            />

            <ConfirmModal
                open={deleteId !== null}
                onOpenChange={(o) => !o && setDeleteId(null)}
                title="Delete Postal Code"
                description="Deleting this postal code will remove it from zip-code-wise delivery rules."
                confirmLabel="Delete Postal Code"
                onConfirm={async () => {
                    if (deleteId) {
                        router.delete(`/admin/delivery-management/zip-code/delete/${deleteId}`);
                    }
                }}
            />
        </div>
    );
}

export default function ZipCodes(props: ZipCodesProps) {
    return (
        <AdminShell
            title="Singapore Postal / Zip Codes"
            subtitle="Manage Singapore 6-digit postal codes and 2-digit sector prefixes per zone."
        >
            <Head title="Postal / Zip Codes" />
            <ZipCodesContent {...props} />
        </AdminShell>
    );
}
