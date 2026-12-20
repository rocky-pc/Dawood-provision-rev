import { Head, router, useForm } from '@inertiajs/react';
import { Download, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { DataTable, type ColumnDef } from '@/components/ui/DataTable';
import { FormField, FormSection } from '@/components/ui/FormSection';
import { AdminShell } from '@/layouts/AdminShell';
import type { Paginated } from '@/types';

interface EmployeeRow {
    id: number;
    f_name: string;
    l_name: string;
    email: string;
    phone: string;
    role_id: number;
    zone_id: number | null;
    role?: { id: number; name: string } | null;
    zones?: { id: number; name: string } | null;
}

export default function Staff({
    employees,
    roles,
    zones,
    filters,
}: {
    employees: Paginated<EmployeeRow>;
    roles: Array<{ id: number; name: string }>;
    zones: Array<{ id: number; name: string }>;
    filters: { search: string };
}) {
    const [editingId, setEditingId] = useState<number | null>(null);
    const [deleteId, setDeleteId] = useState<number | null>(null);
    const [search, setSearch] = useState(filters.search ?? '');

    const form = useForm({
        f_name: '',
        l_name: '',
        email: '',
        phone: '',
        role_id: roles[0]?.id ? String(roles[0].id) : '',
        zone_id: '',
        password: '',
    });

    const startEdit = (r: EmployeeRow) => {
        setEditingId(r.id);
        form.setData({
            f_name: r.f_name,
            l_name: r.l_name,
            email: r.email,
            phone: r.phone,
            role_id: String(r.role_id),
            zone_id: r.zone_id ? String(r.zone_id) : '',
            password: '',
        });
    };

    const submit = (e: FormEvent) => {
        e.preventDefault();
        if (editingId) {
            form.post(`/admin/users/employee/update/${editingId}`, {
                onSuccess: () => {
                    setEditingId(null);
                    form.reset();
                },
            });
        } else {
            form.post('/admin/users/employee/store', {
                onSuccess: () => form.reset(),
            });
        }
    };

    const columns: ColumnDef<EmployeeRow>[] = [
        {
            id: 'name',
            header: 'Staff Member',
            accessor: (r) => (
                <div>
                    <p className="font-semibold text-slate-900">
                        {r.f_name} {r.l_name}
                    </p>
                    <p className="text-xs text-slate-500">{r.email}</p>
                </div>
            ),
        },
        { id: 'phone', header: 'Phone', accessor: 'phone' },
        { id: 'role', header: 'Role', accessor: (r) => r.role?.name ?? '—' },
        {
            id: 'zone',
            header: 'Zone Scope',
            accessor: (r) =>
                r.zones ? (
                    <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800">{r.zones.name}</span>
                ) : (
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">All Zones</span>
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
        <AdminShell
            title="Admin Employees"
            subtitle="Manage staff accounts, roles, and Singapore zone isolation."
            actions={
                <a
                    href="/admin/users/employee/export/xlsx"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                    <Download className="h-3.5 w-3.5" />
                    Export XLSX
                </a>
            }
        >
            <Head title="Admin Employees" />

            <form onSubmit={submit} className="space-y-4">
                <FormSection title={editingId ? 'Update Employee' : 'Add Admin Employee'} columns={3}>
                    <FormField name="f_name" label="First Name" required error={form.errors.f_name}>
                        <input
                            id="f_name"
                            type="text"
                            value={form.data.f_name}
                            onChange={(e) => form.setData('f_name', e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                        />
                    </FormField>
                    <FormField name="l_name" label="Last Name" required error={form.errors.l_name}>
                        <input
                            id="l_name"
                            type="text"
                            value={form.data.l_name}
                            onChange={(e) => form.setData('l_name', e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                        />
                    </FormField>
                    <FormField name="phone" label="Phone" required error={form.errors.phone}>
                        <input
                            id="phone"
                            type="text"
                            value={form.data.phone}
                            onChange={(e) => form.setData('phone', e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                        />
                    </FormField>
                    <FormField name="email" label="Email" required error={form.errors.email}>
                        <input
                            id="email"
                            type="email"
                            value={form.data.email}
                            onChange={(e) => form.setData('email', e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                        />
                    </FormField>
                    <FormField name="role_id" label="Assigned Role" required error={form.errors.role_id}>
                        <select
                            id="role_id"
                            value={form.data.role_id}
                            onChange={(e) => form.setData('role_id', e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                        >
                            <option value="">Select Role</option>
                            {roles.map((r) => (
                                <option key={r.id} value={r.id}>
                                    {r.name}
                                </option>
                            ))}
                        </select>
                    </FormField>
                    <FormField name="zone_id" label="Zone Scope (Optional)" error={form.errors.zone_id}>
                        <select
                            id="zone_id"
                            value={form.data.zone_id}
                            onChange={(e) => form.setData('zone_id', e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                        >
                            <option value="">All Zones</option>
                            {zones.map((z) => (
                                <option key={z.id} value={z.id}>
                                    {z.name}
                                </option>
                            ))}
                        </select>
                    </FormField>
                    <FormField
                        name="password"
                        label={editingId ? 'New Password (optional)' : 'Password'}
                        required={!editingId}
                        error={form.errors.password}
                    >
                        <input
                            id="password"
                            type="password"
                            value={form.data.password}
                            onChange={(e) => form.setData('password', e.target.value)}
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
                                form.reset();
                            }}
                            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700"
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
                        {editingId ? 'Save Changes' : 'Create Employee'}
                    </button>
                </div>
            </form>

            <DataTable
                columns={columns}
                data={employees.data}
                search={{
                    value: search,
                    placeholder: 'Search name, email, phone...',
                    onChange: (val) => {
                        setSearch(val);
                        router.get('/admin/users/employee/list', { search: val }, { preserveState: true, replace: true });
                    },
                }}
                pagination={{
                    currentPage: employees.current_page,
                    perPage: employees.per_page,
                    total: employees.total,
                    lastPage: employees.last_page,
                    onPageChange: (p) => router.get('/admin/users/employee/list', { page: p, search }, { preserveState: true }),
                }}
            />

            <ConfirmModal
                open={deleteId !== null}
                onOpenChange={(o) => !o && setDeleteId(null)}
                title="Delete Admin Employee"
                description="This will permanently revoke admin panel access for this staff account."
                confirmLabel="Delete Employee"
                onConfirm={async () => {
                    if (deleteId) {
                        router.delete(`/admin/users/employee/delete/${deleteId}`);
                    }
                }}
            />
        </AdminShell>
    );
}
