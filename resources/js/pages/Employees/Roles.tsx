import { Head, router, useForm } from '@inertiajs/react';
import { Pencil, Plus, ShieldCheck, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { DataTable, type ColumnDef } from '@/components/ui/DataTable';
import { FormField, FormSection } from '@/components/ui/FormSection';
import { AdminShell } from '@/layouts/AdminShell';
import type { Paginated } from '@/types';

interface RoleRow {
    id: number;
    name: string;
    modules: string | string[];
    employees_count: number;
}

export default function Roles({
    roles,
    permissionGroups,
    filters,
}: {
    roles: Paginated<RoleRow>;
    permissionGroups: Record<string, Record<string, string>>;
    filters: { search: string };
}) {
    const [editingId, setEditingId] = useState<number | null>(null);
    const [deleteId, setDeleteId] = useState<number | null>(null);
    const [search, setSearch] = useState(filters.search ?? '');

    const form = useForm<{ name: string; modules: string[] }>({
        name: '',
        modules: [],
    });

    const parseModules = (raw: string | string[]): string[] => {
        if (Array.isArray(raw)) return raw;
        try {
            return JSON.parse(raw) as string[];
        } catch {
            return [];
        }
    };

    const togglePerm = (key: string) => {
        if (form.data.modules.includes(key)) {
            form.setData(
                'modules',
                form.data.modules.filter((k) => k !== key),
            );
        } else {
            form.setData('modules', [...form.data.modules, key]);
        }
    };

    const startEdit = (row: RoleRow) => {
        setEditingId(row.id);
        form.setData({
            name: row.name,
            modules: parseModules(row.modules),
        });
    };

    const submit = (e: FormEvent) => {
        e.preventDefault();
        if (editingId) {
            form.put(`/admin/users/custom-role/update/${editingId}`, {
                onSuccess: () => {
                    setEditingId(null);
                    form.reset();
                },
            });
        } else {
            form.post('/admin/users/custom-role/store', {
                onSuccess: () => form.reset(),
            });
        }
    };

    const columns: ColumnDef<RoleRow>[] = [
        { id: 'name', header: 'Role Name', accessor: (r) => <span className="font-semibold text-slate-900">{r.name}</span> },
        {
            id: 'modules',
            header: 'Granted Permissions',
            accessor: (r) => (
                <span className="inline-flex items-center gap-1 rounded-full bg-teal-50 px-2.5 py-0.5 text-xs font-medium text-teal-800">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    {parseModules(r.modules).length} modules
                </span>
            ),
        },
        { id: 'employees', header: 'Assigned Staff', accessor: (r) => <span className="tabular-nums">{r.employees_count}</span> },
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
                        title="Edit role"
                    >
                        <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                        type="button"
                        onClick={() => setDeleteId(r.id)}
                        className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                        title="Delete role"
                    >
                        <Trash2 className="h-3.5 w-3.5" />
                    </button>
                </div>
            ),
        },
    ];

    return (
        <AdminShell title="Custom RBAC Roles" subtitle="Define granular module permissions for Admin Employees.">
            <Head title="Custom Roles" />

            <form onSubmit={submit} className="space-y-4">
                <FormSection title={editingId ? 'Edit Role' : 'Create Custom Role'} columns={1}>
                    <FormField name="name" label="Role Name" required error={form.errors.name}>
                        <input
                            id="name"
                            type="text"
                            value={form.data.name}
                            onChange={(e) => form.setData('name', e.target.value)}
                            placeholder="e.g., Singapore Operations Manager"
                            className="w-full max-w-md rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                        />
                    </FormField>

                    <div>
                        <p className="text-xs font-medium text-slate-700 mb-2">Permission Matrix</p>
                        {form.errors.modules && <p className="mb-2 text-xs text-rose-600">{form.errors.modules}</p>}
                        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                            {Object.entries(permissionGroups).map(([groupName, perms]) => (
                                <div key={groupName} className="rounded-lg border border-slate-200 bg-slate-50/50 p-3.5">
                                    <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-700 mb-2">{groupName}</h4>
                                    <div className="space-y-1.5">
                                        {Object.entries(perms).map(([key, label]) => (
                                            <label key={key} className="flex items-start gap-2 text-xs text-slate-700 cursor-pointer">
                                                <input
                                                    type="checkbox"
                                                    checked={form.data.modules.includes(key)}
                                                    onChange={() => togglePerm(key)}
                                                    className="mt-0.5 rounded border-slate-300 text-teal-700 focus:ring-teal-700"
                                                />
                                                <span>{label}</span>
                                            </label>
                                        ))}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                </FormSection>

                <div className="flex items-center justify-end gap-2">
                    {editingId && (
                        <button
                            type="button"
                            onClick={() => {
                                setEditingId(null);
                                form.reset();
                            }}
                            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                        >
                            Cancel Edit
                        </button>
                    )}
                    <button
                        type="submit"
                        disabled={form.processing}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-5 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                    >
                        <Plus className="h-4 w-4" />
                        {editingId ? 'Update Role' : 'Create Role'}
                    </button>
                </div>
            </form>

            <DataTable
                columns={columns}
                data={roles.data}
                search={{
                    value: search,
                    placeholder: 'Search role name...',
                    onChange: (val) => {
                        setSearch(val);
                        router.get('/admin/users/custom-role/create', { search: val }, { preserveState: true, replace: true });
                    },
                }}
                pagination={{
                    currentPage: roles.current_page,
                    perPage: roles.per_page,
                    total: roles.total,
                    lastPage: roles.last_page,
                    onPageChange: (p) => router.get('/admin/users/custom-role/create', { page: p, search }, { preserveState: true }),
                }}
            />

            <ConfirmModal
                open={deleteId !== null}
                onOpenChange={(o) => !o && setDeleteId(null)}
                title="Delete Custom Role"
                description="Are you sure you want to delete this role? Roles assigned to active employees cannot be deleted."
                confirmLabel="Delete Role"
                onConfirm={async () => {
                    if (deleteId) {
                        router.delete(`/admin/users/custom-role/delete/${deleteId}`);
                    }
                }}
            />
        </AdminShell>
    );
}
