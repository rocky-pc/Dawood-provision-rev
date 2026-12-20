import { Head, Link, router, useForm } from '@inertiajs/react';
import axios from 'axios';
import {
    Building2,
    CheckCircle2,
    Eye,
    Pencil,
    Plus,
    Store as StoreIcon,
    Trash2,
    UserCheck,
    X,
    XCircle,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { DataTable, type ColumnDef } from '@/components/ui/DataTable';
import { FormField } from '@/components/ui/FormSection';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { StatusToggle } from '@/components/ui/StatusToggle';
import { useToast } from '@/components/ui/ToastProvider';
import { AdminShell } from '@/layouts/AdminShell';
import { formatDateTime } from '@/lib/format';
import type { ModuleSummary, Paginated } from '@/types';

interface VendorRow {
    id: number;
    f_name: string;
    l_name?: string | null;
    phone: string;
    email: string;
    status: boolean;
    approval_status: 'pending' | 'approved' | 'denied' | string;
    rejection_note?: string | null;
    zone_id?: number | null;
    address?: string | null;
    stores_count?: number;
    created_at?: string | null;
    zone?: { id: number; name: string } | null;
}

interface VendorsIndexProps {
    vendors: Paginated<VendorRow>;
    zones: Array<{ id: number; name: string }>;
    modules?: ModuleSummary[];
    filters?: {
        search?: string;
        approval_status?: string;
        zone_id?: string | number | null;
        status?: string | null;
    };
    counts?: {
        all?: number;
        approved?: number;
        pending?: number;
        denied?: number;
    };
}

function extractAxiosError(err: unknown, fallback: string): string {
    if (axios.isAxiosError(err)) {
        const data = err.response?.data as
            | { message?: string; errors?: Record<string, string[]> | Array<{ message?: string }> }
            | undefined;
        if (data?.errors) {
            if (Array.isArray(data.errors) && data.errors[0]?.message) return data.errors[0].message;
            if (!Array.isArray(data.errors)) {
                const k = Object.keys(data.errors)[0];
                if (k && Array.isArray(data.errors[k]) && data.errors[k][0]) return data.errors[k][0];
            }
        }
        if (data?.message) return data.message;
    }
    return err instanceof Error ? err.message : fallback;
}

function VendorsIndexContent({
    vendors,
    zones,
    modules = [],
    filters,
    counts,
}: VendorsIndexProps) {
    const toast = useToast();
    const initialApproval = filters?.approval_status ?? 'approved';
    const [approvalFilter, setApprovalFilter] = useState<'all' | 'approved' | 'pending' | 'denied'>(
        initialApproval === 'pending' || initialApproval === 'denied' || initialApproval === 'all'
            ? initialApproval
            : 'approved',
    );
    const [search, setSearch] = useState(filters?.search ?? '');
    const [zoneFilter, setZoneFilter] = useState(filters?.zone_id ? String(filters.zone_id) : '');

    // Vendor Create / Edit Modal
    const [vendorModalOpen, setVendorModalOpen] = useState(false);
    const [editingVendor, setEditingVendor] = useState<VendorRow | null>(null);
    const vendorForm = useForm({
        f_name: '',
        l_name: '',
        phone: '',
        email: '',
        zone_id: zones[0]?.id ? String(zones[0].id) : '',
        address: '',
        password: '',
        confirm_password: '',
    });

    // Add Store Modal for a Vendor
    const [addStoreVendor, setAddStoreVendor] = useState<VendorRow | null>(null);
    const storeForm = useForm({
        name: '',
        phone: '',
        email: '',
        zone_id: zones[0]?.id ? String(zones[0].id) : '',
        module_id: modules[0]?.id ? String(modules[0].id) : '',
        address: '',
        minimum_delivery_time: '20',
        maximum_delivery_time: '40',
        comission: '10',
    });

    // Approve / Deny / Delete Confirm Modals
    const [approveVendor, setApproveVendor] = useState<VendorRow | null>(null);
    const [denyVendor, setDenyVendor] = useState<VendorRow | null>(null);
    const [deleteVendor, setDeleteVendor] = useState<VendorRow | null>(null);

    const applyFilters = (next: {
        search?: string;
        approval_status?: string;
        zone_id?: string;
        page?: number;
    }) => {
        router.get(
            '/admin/users/vendor/list',
            {
                search: (next.search ?? search) || undefined,
                approval_status: next.approval_status ?? approvalFilter,
                zone_id: (next.zone_id ?? zoneFilter) || undefined,
                page: next.page,
            },
            { preserveState: true, replace: true },
        );
    };

    const openCreateVendor = () => {
        setEditingVendor(null);
        vendorForm.setData({
            f_name: '',
            l_name: '',
            phone: '',
            email: '',
            zone_id: zones[0]?.id ? String(zones[0].id) : '',
            address: '',
            password: '',
            confirm_password: '',
        });
        vendorForm.clearErrors();
        setVendorModalOpen(true);
    };

    const openEditVendor = (v: VendorRow) => {
        setEditingVendor(v);
        vendorForm.setData({
            f_name: v.f_name,
            l_name: v.l_name ?? '',
            phone: v.phone,
            email: v.email,
            zone_id: v.zone_id ? String(v.zone_id) : '',
            address: v.address ?? '',
            password: '',
            confirm_password: '',
        });
        vendorForm.clearErrors();
        setVendorModalOpen(true);
    };

    const submitVendor = (e: FormEvent) => {
        e.preventDefault();
        if (editingVendor) {
            vendorForm.post(`/admin/users/vendor/update/${editingVendor.id}`, {
                onSuccess: () => {
                    setVendorModalOpen(false);
                    toast.success('Vendor updated', `${vendorForm.data.f_name} has been updated.`);
                },
            });
        } else {
            vendorForm.post('/admin/users/vendor/store', {
                onSuccess: () => {
                    setVendorModalOpen(false);
                    toast.success('Vendor created', 'New vendor account added.');
                },
            });
        }
    };

    const openAddStoreModal = (v: VendorRow) => {
        setAddStoreVendor(v);
        const defaultZone = v.zone_id ? String(v.zone_id) : zones[0]?.id ? String(zones[0].id) : '';
        storeForm.setData({
            name: '',
            phone: '',
            email: v.email ?? '',
            zone_id: defaultZone,
            module_id: modules[0]?.id ? String(modules[0].id) : '',
            address: v.address ?? '',
            minimum_delivery_time: '20',
            maximum_delivery_time: '40',
            comission: '10',
        });
        storeForm.clearErrors();
    };

    const submitAddStore = async (e: FormEvent) => {
        e.preventDefault();
        if (!addStoreVendor) return;
        try {
            await axios.post(`/admin/users/vendor/add-store/${addStoreVendor.id}`, {
                ...storeForm.data,
                delivery_time: `${storeForm.data.minimum_delivery_time}-${storeForm.data.maximum_delivery_time} min`,
            });
            toast.success('Store created', `Store added under ${addStoreVendor.f_name}.`);
            setAddStoreVendor(null);
            router.reload();
        } catch (err) {
            toast.error('Failed to add store', extractAxiosError(err, 'Please verify store details.'));
        }
    };

    const isRequestView = approvalFilter === 'pending' || approvalFilter === 'denied';

    const columns: ColumnDef<VendorRow>[] = [
        {
            id: 'vendor',
            header: 'Vendor Owner',
            accessor: (v) => (
                <div className="flex items-center gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-teal-50 text-xs font-bold text-teal-800">
                        {(v.f_name?.[0] ?? 'V').toUpperCase()}
                        {(v.l_name?.[0] ?? '').toUpperCase()}
                    </div>
                    <div>
                        <Link
                            href={`/admin/users/vendor/view/${v.id}`}
                            className="font-semibold text-slate-900 hover:text-teal-700"
                        >
                            {v.f_name} {v.l_name ?? ''}
                        </Link>
                        <p className="text-xs text-slate-500">
                            {v.phone} · {v.email}
                        </p>
                    </div>
                </div>
            ),
        },
        {
            id: 'zone',
            header: 'Primary Zone',
            accessor: (v) => <span className="text-xs font-medium text-slate-700">{v.zone?.name ?? 'All Zones'}</span>,
        },
        {
            id: 'stores_count',
            header: 'Stores',
            align: 'center',
            accessor: (v) => (
                <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-800 tabular-nums">
                    <StoreIcon className="h-3 w-3 text-teal-700" />
                    {v.stores_count ?? 0}
                </span>
            ),
        },
        {
            id: 'approval_or_status',
            header: isRequestView ? 'Application Status' : 'Account Status',
            accessor: (v) =>
                v.approval_status !== 'approved' ? (
                    <div>
                        <StatusBadge status={v.approval_status} />
                        {v.rejection_note && (
                            <p className="mt-1 max-w-xs truncate text-xs text-rose-600" title={v.rejection_note}>
                                Note: {v.rejection_note}
                            </p>
                        )}
                    </div>
                ) : (
                    <div className="flex items-center gap-2.5">
                        <StatusToggle
                            checked={Boolean(v.status)}
                            label={`Toggle active status for ${v.f_name}`}
                            confirm={
                                v.status
                                    ? {
                                          title: 'Suspend Vendor Account?',
                                          description: `Suspending ${v.f_name} will pause all stores owned by this vendor.`,
                                          confirmLabel: 'Suspend Vendor',
                                      }
                                    : undefined
                            }
                            onToggle={async (next) => {
                                try {
                                    await axios.post(`/admin/users/vendor/status/${v.id}`, {
                                        status: next ? 1 : 0,
                                    });
                                    toast.success('Status updated', `${v.f_name} is now ${next ? 'Active' : 'Suspended'}.`);
                                    router.reload();
                                } catch (err) {
                                    throw new Error(extractAxiosError(err, 'Unable to update vendor status.'));
                                }
                            }}
                        />
                        <StatusBadge status={v.status ? 'approved' : 'denied'} label={v.status ? 'Active' : 'Suspended'} />
                    </div>
                ),
        },
        {
            id: 'created_at',
            header: 'Joined / Applied',
            accessor: (v) => <span className="text-xs text-slate-500">{formatDateTime(v.created_at)}</span>,
        },
        {
            id: 'actions',
            header: 'Actions',
            align: 'right',
            accessor: (v) =>
                v.approval_status !== 'approved' ? (
                    <div className="inline-flex items-center gap-1.5">
                        <Link
                            href={`/admin/users/vendor/view/${v.id}`}
                            className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                            title="Inspect application"
                        >
                            <Eye className="h-3.5 w-3.5" />
                        </Link>
                        <button
                            type="button"
                            onClick={() => setApproveVendor(v)}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700"
                        >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Approve
                        </button>
                        {v.approval_status !== 'denied' && (
                            <button
                                type="button"
                                onClick={() => setDenyVendor(v)}
                                className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                            >
                                <XCircle className="h-3.5 w-3.5" />
                                Deny
                            </button>
                        )}
                    </div>
                ) : (
                    <div className="inline-flex items-center gap-1.5">
                        <button
                            type="button"
                            onClick={() => openAddStoreModal(v)}
                            className="inline-flex items-center gap-1 rounded-lg border border-teal-200 bg-teal-50 px-2.5 py-1 text-xs font-semibold text-teal-800 hover:bg-teal-100"
                            title="Add store under this vendor"
                        >
                            <Plus className="h-3 w-3" />
                            Add Store
                        </button>
                        <Link
                            href={`/admin/users/vendor/view/${v.id}`}
                            className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                            title="View vendor 360"
                        >
                            <Eye className="h-3.5 w-3.5" />
                        </Link>
                        <button
                            type="button"
                            onClick={() => openEditVendor(v)}
                            className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                            title="Edit vendor"
                        >
                            <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                            type="button"
                            onClick={() => setDeleteVendor(v)}
                            className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                            title="Delete vendor"
                        >
                            <Trash2 className="h-3.5 w-3.5" />
                        </button>
                    </div>
                ),
        },
    ];

    return (
        <div className="space-y-5">
            {/* Filter Tabs */}
            <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
                {(
                    [
                        { key: 'approved', label: `Approved Vendors (${counts?.approved ?? 0})`, icon: <UserCheck className="h-3.5 w-3.5" /> },
                        { key: 'pending', label: `Pending Requests (${counts?.pending ?? 0})`, icon: <Building2 className="h-3.5 w-3.5" /> },
                        { key: 'denied', label: `Denied (${counts?.denied ?? 0})`, icon: <XCircle className="h-3.5 w-3.5" /> },
                        { key: 'all', label: `All (${counts?.all ?? vendors.total})`, icon: <Building2 className="h-3.5 w-3.5" /> },
                    ] as const
                ).map((t) => (
                    <button
                        key={t.key}
                        type="button"
                        onClick={() => {
                            setApprovalFilter(t.key);
                            applyFilters({ approval_status: t.key, page: 1 });
                        }}
                        className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
                            approvalFilter === t.key
                                ? 'bg-teal-700 text-white'
                                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                    >
                        {t.icon}
                        {t.label}
                    </button>
                ))}
            </div>

            <DataTable
                columns={columns}
                data={vendors.data}
                search={{
                    value: search,
                    placeholder: 'Search vendor name, phone, email...',
                    onChange: (val) => {
                        setSearch(val);
                        applyFilters({ search: val, page: 1 });
                    },
                }}
                toolbarSlot={
                    <div className="flex flex-wrap items-center gap-2">
                        <select
                            value={zoneFilter}
                            onChange={(e) => {
                                setZoneFilter(e.target.value);
                                applyFilters({ zone_id: e.target.value, page: 1 });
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
                        <button
                            type="button"
                            onClick={openCreateVendor}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-teal-800"
                        >
                            <Plus className="h-3.5 w-3.5" />
                            Add Vendor
                        </button>
                    </div>
                }
                pagination={{
                    currentPage: vendors.current_page,
                    perPage: vendors.per_page,
                    total: vendors.total,
                    lastPage: vendors.last_page,
                    onPageChange: (p) => applyFilters({ page: p }),
                }}
                emptyState={{
                    icon: <Building2 className="h-8 w-8" />,
                    title: 'No vendor accounts found',
                    description: 'Create a vendor account or switch tabs to review onboarding requests.',
                }}
            />

            {/* Create / Edit Vendor Modal */}
            {vendorModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
                    <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-2xl overflow-hidden">
                        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
                            <h2 className="text-base font-semibold text-slate-900">
                                {editingVendor ? `Edit Vendor: ${editingVendor.f_name}` : 'Create Vendor Account'}
                            </h2>
                            <button
                                type="button"
                                onClick={() => setVendorModalOpen(false)}
                                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        </div>

                        <form onSubmit={submitVendor} className="p-5 space-y-4">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <FormField name="f_name" label="First Name" required error={vendorForm.errors.f_name}>
                                    <input
                                        id="f_name"
                                        type="text"
                                        required
                                        value={vendorForm.data.f_name}
                                        onChange={(e) => vendorForm.setData('f_name', e.target.value)}
                                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                                    />
                                </FormField>
                                <FormField name="l_name" label="Last Name" error={vendorForm.errors.l_name}>
                                    <input
                                        id="l_name"
                                        type="text"
                                        value={vendorForm.data.l_name}
                                        onChange={(e) => vendorForm.setData('l_name', e.target.value)}
                                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                                    />
                                </FormField>
                                <FormField name="phone" label="Phone" required error={vendorForm.errors.phone}>
                                    <input
                                        id="phone"
                                        type="text"
                                        required
                                        value={vendorForm.data.phone}
                                        onChange={(e) => vendorForm.setData('phone', e.target.value)}
                                        placeholder="+6591234567"
                                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                                    />
                                </FormField>
                                <FormField name="email" label="Email" required error={vendorForm.errors.email}>
                                    <input
                                        id="email"
                                        type="email"
                                        required
                                        value={vendorForm.data.email}
                                        onChange={(e) => vendorForm.setData('email', e.target.value)}
                                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                                    />
                                </FormField>
                                <FormField name="zone_id" label="Primary Singapore Zone" error={vendorForm.errors.zone_id}>
                                    <select
                                        id="zone_id"
                                        value={vendorForm.data.zone_id}
                                        onChange={(e) => vendorForm.setData('zone_id', e.target.value)}
                                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                                    >
                                        <option value="">All / Unassigned</option>
                                        {zones.map((z) => (
                                            <option key={z.id} value={z.id}>
                                                {z.name}
                                            </option>
                                        ))}
                                    </select>
                                </FormField>
                                <FormField name="address" label="Business Address" error={vendorForm.errors.address}>
                                    <input
                                        id="address"
                                        type="text"
                                        value={vendorForm.data.address}
                                        onChange={(e) => vendorForm.setData('address', e.target.value)}
                                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                                    />
                                </FormField>
                                <FormField
                                    name="password"
                                    label={editingVendor ? 'New Password (optional)' : 'Password'}
                                    required={!editingVendor}
                                    error={vendorForm.errors.password}
                                >
                                    <input
                                        id="password"
                                        type="password"
                                        required={!editingVendor}
                                        value={vendorForm.data.password}
                                        onChange={(e) => vendorForm.setData('password', e.target.value)}
                                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                                    />
                                </FormField>
                                <FormField
                                    name="confirm_password"
                                    label="Confirm Password"
                                    required={!editingVendor}
                                    error={vendorForm.errors.confirm_password}
                                >
                                    <input
                                        id="confirm_password"
                                        type="password"
                                        required={!editingVendor}
                                        value={vendorForm.data.confirm_password}
                                        onChange={(e) => vendorForm.setData('confirm_password', e.target.value)}
                                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                                    />
                                </FormField>
                            </div>

                            <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
                                <button
                                    type="button"
                                    onClick={() => setVendorModalOpen(false)}
                                    className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={vendorForm.processing}
                                    className="rounded-lg bg-teal-700 px-5 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                                >
                                    {vendorForm.processing ? 'Saving...' : editingVendor ? 'Update Vendor' : 'Create Vendor'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Add Store for Vendor Modal */}
            {addStoreVendor && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
                    <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-2xl overflow-hidden">
                        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
                            <div>
                                <h2 className="text-base font-semibold text-slate-900">Add Store for Vendor</h2>
                                <p className="text-xs text-slate-500">
                                    Owner: {addStoreVendor.f_name} {addStoreVendor.l_name ?? ''} ({addStoreVendor.phone})
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setAddStoreVendor(null)}
                                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        </div>

                        <form onSubmit={submitAddStore} className="p-5 space-y-4">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <FormField name="store_name" label="Store Name" required className="sm:col-span-2">
                                    <input
                                        id="store_name"
                                        type="text"
                                        required
                                        value={storeForm.data.name}
                                        onChange={(e) => storeForm.setData('name', e.target.value)}
                                        placeholder="e.g. Dawood Fresh Mart - Tampines"
                                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                                    />
                                </FormField>
                                <FormField name="store_zone_id" label="Singapore Zone" required>
                                    <select
                                        id="store_zone_id"
                                        required
                                        value={storeForm.data.zone_id}
                                        onChange={(e) => storeForm.setData('zone_id', e.target.value)}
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
                                <FormField name="module_id" label="Business Module" required>
                                    <select
                                        id="module_id"
                                        required
                                        value={storeForm.data.module_id}
                                        onChange={(e) => storeForm.setData('module_id', e.target.value)}
                                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                                    >
                                        <option value="">Select Module</option>
                                        {modules.map((m) => (
                                            <option key={m.id} value={m.id}>
                                                {m.module_name} ({m.module_type})
                                            </option>
                                        ))}
                                    </select>
                                </FormField>
                                <FormField name="store_phone" label="Store Phone" required>
                                    <input
                                        id="store_phone"
                                        type="text"
                                        required
                                        value={storeForm.data.phone}
                                        onChange={(e) => storeForm.setData('phone', e.target.value)}
                                        placeholder="+6561234567"
                                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                                    />
                                </FormField>
                                <FormField name="store_email" label="Store Email">
                                    <input
                                        id="store_email"
                                        type="email"
                                        value={storeForm.data.email}
                                        onChange={(e) => storeForm.setData('email', e.target.value)}
                                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                                    />
                                </FormField>
                                <FormField name="store_address" label="Store Address" className="sm:col-span-2">
                                    <input
                                        id="store_address"
                                        type="text"
                                        value={storeForm.data.address}
                                        onChange={(e) => storeForm.setData('address', e.target.value)}
                                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                                    />
                                </FormField>
                                <FormField name="min_delivery" label="Min Delivery Time (min)">
                                    <input
                                        id="min_delivery"
                                        type="number"
                                        value={storeForm.data.minimum_delivery_time}
                                        onChange={(e) => storeForm.setData('minimum_delivery_time', e.target.value)}
                                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                                    />
                                </FormField>
                                <FormField name="max_delivery" label="Max Delivery Time (min)">
                                    <input
                                        id="max_delivery"
                                        type="number"
                                        value={storeForm.data.maximum_delivery_time}
                                        onChange={(e) => storeForm.setData('maximum_delivery_time', e.target.value)}
                                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                                    />
                                </FormField>
                            </div>

                            <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
                                <button
                                    type="button"
                                    onClick={() => setAddStoreVendor(null)}
                                    className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    className="rounded-lg bg-teal-700 px-5 py-2 text-sm font-semibold text-white hover:bg-teal-800"
                                >
                                    Create Store
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Approve Confirm */}
            <ConfirmModal
                open={approveVendor !== null}
                onOpenChange={(o) => !o && setApproveVendor(null)}
                title="Approve Vendor Account"
                description={`Approve ${approveVendor?.f_name ?? ''} ${approveVendor?.l_name ?? ''}? Once approved, their stores can be reviewed and activated.`}
                confirmLabel="Approve Vendor"
                tone="primary"
                onConfirm={async () => {
                    if (!approveVendor) return;
                    router.post(`/admin/users/vendor/approve/${approveVendor.id}`);
                }}
            />

            {/* Deny Confirm with Reason */}
            <ConfirmModal
                open={denyVendor !== null}
                onOpenChange={(o) => !o && setDenyVendor(null)}
                title="Deny Vendor Request"
                description={`Provide a rejection reason for ${denyVendor?.f_name ?? ''} ${denyVendor?.l_name ?? ''}.`}
                confirmLabel="Deny Request"
                tone="danger"
                requireReason
                reasonLabel="Rejection Reason"
                onConfirm={async (reason) => {
                    if (!denyVendor) return;
                    router.post(`/admin/users/vendor/deny/${denyVendor.id}`, {
                        rejection_note: reason,
                    });
                }}
            />

            {/* Delete Confirm */}
            <ConfirmModal
                open={deleteVendor !== null}
                onOpenChange={(o) => !o && setDeleteVendor(null)}
                title="Delete Vendor Account"
                description={`Delete vendor ${deleteVendor?.f_name ?? ''}? Vendors with active stores or order history cannot be removed.`}
                confirmLabel="Delete Vendor"
                tone="danger"
                onConfirm={async () => {
                    if (!deleteVendor) return;
                    router.delete(`/admin/users/vendor/delete/${deleteVendor.id}`);
                }}
            />
        </div>
    );
}

export default function Index(props: VendorsIndexProps) {
    return (
        <AdminShell
            title="Vendor Accounts & Onboarding"
            subtitle="Manage multi-store vendor owners, review onboarding requests, and launch new stores across Singapore zones."
        >
            <Head title="Vendor Accounts" />
            <VendorsIndexContent {...props} />
        </AdminShell>
    );
}
