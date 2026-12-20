import { Head, Link, router, useForm } from '@inertiajs/react';
import axios from 'axios';
import { Check, Eye, Layers, Pencil, Plus, Settings, Trash2, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { DataTable, type ColumnDef } from '@/components/ui/DataTable';
import { FormField } from '@/components/ui/FormSection';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { StatusToggle } from '@/components/ui/StatusToggle';
import { useToast } from '@/components/ui/ToastProvider';
import { AdminShell } from '@/layouts/AdminShell';
import { formatCurrency } from '@/lib/format';
import type { Paginated } from '@/types';

interface PackageRow {
    id: number;
    package_name: string;
    price: number;
    validity: number;
    max_order: string;
    max_product: string;
    pos: boolean;
    mobile_app: boolean;
    chat: boolean;
    review: boolean;
    self_delivery: boolean;
    status: boolean;
    default?: boolean;
    colour?: string | null;
    text?: string | null;
    module_type?: string | null;
    active_subscribers_count?: number;
    current_subscribers_count?: number;
}

interface TrialSettings {
    subscription_free_trial_status?: boolean | number | string | null;
    subscription_free_trial_days?: number | string | null;
    subscription_free_trial_type?: string | null;
    subscription_deadline_warning_days?: number | string | null;
    subscription_deadline_warning_message?: string | null;
}

interface PackagesProps {
    packages: Paginated<PackageRow> | PackageRow[];
    settings?: TrialSettings;
    filters?: {
        search?: string;
        module_type?: string;
    };
}

function unwrapRows<T>(source: Paginated<T> | T[]): T[] {
    return Array.isArray(source) ? source : source.data;
}

function extractAxiosError(err: unknown, fallback: string): string {
    if (axios.isAxiosError(err)) {
        const data = err.response?.data as { message?: string } | undefined;
        if (data?.message) return data.message;
    }
    return err instanceof Error ? err.message : fallback;
}

function PackagesContent({ packages, settings, filters }: PackagesProps) {
    const toast = useToast();
    const rows = unwrapRows(packages);
    const [search, setSearch] = useState(filters?.search ?? '');
    const [moduleType, setModuleType] = useState(filters?.module_type ?? 'all');
    const [modalOpen, setModalOpen] = useState(false);
    const [editingPkg, setEditingPkg] = useState<PackageRow | null>(null);
    const [deletePkg, setDeletePkg] = useState<PackageRow | null>(null);
    const [trialModalOpen, setTrialModalOpen] = useState(false);

    const form = useForm({
        package_name: '',
        price: '49.00',
        validity: '30',
        max_order: 'unlimited',
        max_product: 'unlimited',
        module_type: 'all',
        colour: '#0f766e',
        text: '',
        pos: true,
        mobile_app: true,
        chat: true,
        review: true,
        self_delivery: false,
    });

    const trialForm = useForm({
        subscription_free_trial_status: Boolean(Number(settings?.subscription_free_trial_status ?? 1)),
        subscription_free_trial_days: String(settings?.subscription_free_trial_days ?? 7),
        subscription_free_trial_type: settings?.subscription_free_trial_type ?? 'day',
        subscription_deadline_warning_days: String(settings?.subscription_deadline_warning_days ?? 5),
        subscription_deadline_warning_message:
            settings?.subscription_deadline_warning_message ?? 'Your store subscription is expiring soon.',
    });

    const openCreate = () => {
        setEditingPkg(null);
        form.setData({
            package_name: '',
            price: '49.00',
            validity: '30',
            max_order: 'unlimited',
            max_product: 'unlimited',
            module_type: moduleType !== 'all' ? moduleType : 'all',
            colour: '#0f766e',
            text: '',
            pos: true,
            mobile_app: true,
            chat: true,
            review: true,
            self_delivery: false,
        });
        form.clearErrors();
        setModalOpen(true);
    };

    const openEdit = (pkg: PackageRow) => {
        setEditingPkg(pkg);
        form.setData({
            package_name: pkg.package_name,
            price: String(pkg.price),
            validity: String(pkg.validity),
            max_order: String(pkg.max_order),
            max_product: String(pkg.max_product),
            module_type: pkg.module_type ?? 'all',
            colour: pkg.colour ?? '#0f766e',
            text: pkg.text ?? '',
            pos: Boolean(pkg.pos),
            mobile_app: Boolean(pkg.mobile_app),
            chat: Boolean(pkg.chat),
            review: Boolean(pkg.review),
            self_delivery: Boolean(pkg.self_delivery),
        });
        form.clearErrors();
        setModalOpen(true);
    };

    const submitPackage = (e: FormEvent) => {
        e.preventDefault();
        if (editingPkg) {
            form.put(`/admin/business-settings/subscription/package/update/${editingPkg.id}`, {
                onSuccess: () => {
                    setModalOpen(false);
                    toast.success('Package updated', `${form.data.package_name} saved.`);
                },
            });
        } else {
            form.post('/admin/business-settings/subscription/package/store', {
                onSuccess: () => {
                    setModalOpen(false);
                    toast.success('Package created', `${form.data.package_name} added.`);
                },
            });
        }
    };

    const submitTrialSettings = (e: FormEvent) => {
        e.preventDefault();
        trialForm.post('/admin/business-settings/subscription/settings', {
            onSuccess: () => {
                setTrialModalOpen(false);
                toast.success('Trial settings saved', 'Free trial and expiry warning preferences updated.');
            },
        });
    };

    const applyFilters = (next: { search?: string; module_type?: string; page?: number }) => {
        router.get(
            '/admin/business-settings/subscription/subscription-package',
            {
                search: (next.search ?? search) || undefined,
                module_type: (next.module_type ?? moduleType) !== 'all' ? next.module_type ?? moduleType : undefined,
                page: next.page,
            },
            { preserveState: true, replace: true },
        );
    };

    const columns: ColumnDef<PackageRow>[] = [
        {
            id: 'package',
            header: 'Package Name',
            accessor: (p) => (
                <div className="flex items-center gap-3">
                    <span className="h-3 w-3 rounded-full shrink-0" style={{ backgroundColor: p.colour ?? '#0f766e' }} />
                    <div>
                        <Link
                            href={`/admin/business-settings/subscription/package/show/${p.id}`}
                            className="font-semibold text-slate-900 hover:text-teal-700"
                        >
                            {p.package_name}
                        </Link>
                        {p.text && <p className="text-xs text-slate-500 truncate max-w-xs">{p.text}</p>}
                    </div>
                </div>
            ),
        },
        {
            id: 'pricing',
            header: 'Price & Validity',
            accessor: (p) => (
                <div className="tabular-nums text-xs">
                    <p className="font-semibold text-slate-900">{formatCurrency(p.price)}</p>
                    <p className="text-slate-500">{p.validity} days</p>
                </div>
            ),
        },
        {
            id: 'limits',
            header: 'Limits',
            accessor: (p) => (
                <div className="text-xs text-slate-600">
                    <p>Orders: {p.max_order}</p>
                    <p>Products: {p.max_product}</p>
                </div>
            ),
        },
        {
            id: 'features',
            header: 'Included Features',
            accessor: (p) => (
                <div className="flex flex-wrap gap-1">
                    {p.pos && <span className="rounded bg-teal-50 px-1.5 py-0.5 text-[11px] font-medium text-teal-800">POS</span>}
                    {p.mobile_app && <span className="rounded bg-sky-50 px-1.5 py-0.5 text-[11px] font-medium text-sky-800">App</span>}
                    {p.chat && <span className="rounded bg-violet-50 px-1.5 py-0.5 text-[11px] font-medium text-violet-800">Chat</span>}
                    {p.review && <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[11px] font-medium text-amber-800">Reviews</span>}
                    {p.self_delivery && (
                        <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[11px] font-medium text-emerald-800">Self-Del</span>
                    )}
                </div>
            ),
        },
        {
            id: 'subscribers',
            header: 'Subscribers',
            align: 'center',
            accessor: (p) => (
                <span className="tabular-nums font-semibold text-slate-900">
                    {p.active_subscribers_count ?? p.current_subscribers_count ?? 0}
                </span>
            ),
        },
        {
            id: 'status',
            header: 'Status',
            accessor: (p) => (
                <div className="flex items-center gap-2">
                    <StatusToggle
                        checked={Boolean(p.status)}
                        label={`Toggle status for ${p.package_name}`}
                        onToggle={async (next) => {
                            try {
                                await axios.post(`/admin/business-settings/subscription/package/status/${p.id}`, {
                                    status: next ? 1 : 0,
                                });
                                toast.success('Updated', `${p.package_name} status changed.`);
                                router.reload();
                            } catch (err) {
                                throw new Error(extractAxiosError(err, 'Unable to update package status.'));
                            }
                        }}
                    />
                    <StatusBadge status={p.status ? 'online' : 'offline'} label={p.status ? 'Active' : 'Inactive'} />
                </div>
            ),
        },
        {
            id: 'actions',
            header: 'Actions',
            align: 'right',
            accessor: (p) => (
                <div className="inline-flex items-center gap-1.5">
                    <Link
                        href={`/admin/business-settings/subscription/package/show/${p.id}`}
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                        title="Package overview & transactions"
                    >
                        <Eye className="h-3.5 w-3.5" />
                    </Link>
                    <button
                        type="button"
                        onClick={() => openEdit(p)}
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                        title="Edit package"
                    >
                        <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                        type="button"
                        onClick={() => setDeletePkg(p)}
                        className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                        title="Delete package"
                    >
                        <Trash2 className="h-3.5 w-3.5" />
                    </button>
                </div>
            ),
        },
    ];

    return (
        <div className="space-y-5">
            {/* Trial Status Banner */}
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-teal-50 text-teal-700">
                        <Layers className="h-5 w-5" />
                    </div>
                    <div>
                        <p className="text-sm font-semibold text-slate-900">
                            Free Trial Policy:{' '}
                            <span className="text-teal-700">
                                {trialForm.data.subscription_free_trial_status
                                    ? `Enabled (${trialForm.data.subscription_free_trial_days} ${trialForm.data.subscription_free_trial_type}(s))`
                                    : 'Disabled'}
                            </span>
                        </p>
                        <p className="text-xs text-slate-500">
                            Deadline warning triggered {trialForm.data.subscription_deadline_warning_days} days before expiry.
                        </p>
                    </div>
                </div>
                <div className="flex items-center gap-3">
                    <StatusToggle
                        checked={trialForm.data.subscription_free_trial_status}
                        label="Toggle free trial status"
                        onToggle={async (next) => {
                            try {
                                await axios.post('/admin/business-settings/subscription/settings', {
                                    subscription_free_trial_status: next ? 1 : 0,
                                });
                                trialForm.setData('subscription_free_trial_status', next);
                                toast.success('Trial status updated');
                            } catch (err) {
                                throw new Error(extractAxiosError(err, 'Unable to update trial status.'));
                            }
                        }}
                    />
                    <button
                        type="button"
                        onClick={() => setTrialModalOpen(true)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                        <Settings className="h-3.5 w-3.5" />
                        Configure Trial
                    </button>
                </div>
            </div>

            <DataTable
                columns={columns}
                data={rows}
                search={{
                    value: search,
                    placeholder: 'Search package name...',
                    onChange: (val) => {
                        setSearch(val);
                        applyFilters({ search: val });
                    },
                }}
                toolbarSlot={
                    <div className="flex flex-wrap items-center gap-2">
                        <select
                            value={moduleType}
                            onChange={(e) => {
                                setModuleType(e.target.value);
                                applyFilters({ module_type: e.target.value });
                            }}
                            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
                        >
                            <option value="all">All Modules</option>
                            <option value="rental">Rental</option>
                            <option value="service">Service</option>
                        </select>
                        <button
                            type="button"
                            onClick={openCreate}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-teal-800"
                        >
                            <Plus className="h-3.5 w-3.5" />
                            Add Package
                        </button>
                    </div>
                }
                pagination={
                    !Array.isArray(packages)
                        ? {
                              currentPage: packages.current_page,
                              perPage: packages.per_page,
                              total: packages.total,
                              lastPage: packages.last_page,
                              onPageChange: (p) => applyFilters({ page: p }),
                          }
                        : undefined
                }
                emptyState={{
                    icon: <Layers className="h-8 w-8" />,
                    title: 'No subscription packages configured',
                    description: 'Create your first merchant subscription plan to offer fixed-fee billing.',
                }}
            />

            {/* Create/Edit Package Modal */}
            {modalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
                    <div className="w-full max-w-xl rounded-xl border border-slate-200 bg-white shadow-2xl overflow-hidden">
                        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
                            <h2 className="text-base font-semibold text-slate-900">
                                {editingPkg ? `Edit Package: ${editingPkg.package_name}` : 'Create Subscription Package'}
                            </h2>
                            <button
                                type="button"
                                onClick={() => setModalOpen(false)}
                                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        </div>

                        <form onSubmit={submitPackage} className="p-5 space-y-4 max-h-[80vh] overflow-y-auto">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <FormField name="package_name" label="Package Name" required error={form.errors.package_name}>
                                    <input
                                        id="package_name"
                                        type="text"
                                        required
                                        value={form.data.package_name}
                                        onChange={(e) => form.setData('package_name', e.target.value)}
                                        placeholder="Growth Monthly"
                                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                    />
                                </FormField>
                                <FormField name="module_type" label="Module Scope" required>
                                    <select
                                        id="module_type"
                                        value={form.data.module_type}
                                        onChange={(e) => form.setData('module_type', e.target.value)}
                                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                    >
                                        <option value="all">All Modules</option>
                                        <option value="rental">Rental</option>
                                        <option value="service">Service</option>
                                    </select>
                                </FormField>
                                <FormField name="price" label="Package Price (S$)" required error={form.errors.price}>
                                    <input
                                        id="price"
                                        type="number"
                                        step="0.01"
                                        min="0"
                                        required
                                        value={form.data.price}
                                        onChange={(e) => form.setData('price', e.target.value)}
                                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                    />
                                </FormField>
                                <FormField name="validity" label="Validity (Days)" required error={form.errors.validity}>
                                    <input
                                        id="validity"
                                        type="number"
                                        min="1"
                                        required
                                        value={form.data.validity}
                                        onChange={(e) => form.setData('validity', e.target.value)}
                                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                    />
                                </FormField>
                                <FormField name="max_order" label="Max Orders ('unlimited' or number)" required>
                                    <input
                                        id="max_order"
                                        type="text"
                                        required
                                        value={form.data.max_order}
                                        onChange={(e) => form.setData('max_order', e.target.value)}
                                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                    />
                                </FormField>
                                <FormField name="max_product" label="Max Products ('unlimited' or number)" required>
                                    <input
                                        id="max_product"
                                        type="text"
                                        required
                                        value={form.data.max_product}
                                        onChange={(e) => form.setData('max_product', e.target.value)}
                                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                    />
                                </FormField>
                                <FormField name="colour" label="Accent Colour">
                                    <input
                                        id="colour"
                                        type="color"
                                        value={form.data.colour}
                                        onChange={(e) => form.setData('colour', e.target.value)}
                                        className="h-9 w-full rounded-lg border border-slate-300 px-1 py-1"
                                    />
                                </FormField>
                                <FormField name="text" label="Tagline / Description">
                                    <input
                                        id="text"
                                        type="text"
                                        value={form.data.text}
                                        onChange={(e) => form.setData('text', e.target.value)}
                                        placeholder="Best for expanding Singapore stores"
                                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                    />
                                </FormField>
                            </div>

                            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                                <p className="text-xs font-semibold text-slate-700 mb-2">Included Capabilities</p>
                                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                                    {(
                                        [
                                            { key: 'pos', label: 'POS System' },
                                            { key: 'mobile_app', label: 'Vendor Mobile App' },
                                            { key: 'chat', label: 'Live Chat' },
                                            { key: 'review', label: 'Reviews' },
                                            { key: 'self_delivery', label: 'Self Delivery' },
                                        ] as const
                                    ).map((feat) => (
                                        <label key={feat.key} className="inline-flex items-center gap-2 cursor-pointer">
                                            <input
                                                type="checkbox"
                                                checked={Boolean(form.data[feat.key])}
                                                onChange={(e) => form.setData(feat.key, e.target.checked)}
                                                className="h-4 w-4 rounded border-slate-300 text-teal-700"
                                            />
                                            <span className="text-slate-700">{feat.label}</span>
                                        </label>
                                    ))}
                                </div>
                            </div>

                            <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
                                <button
                                    type="button"
                                    onClick={() => setModalOpen(false)}
                                    className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={form.processing}
                                    className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-5 py-2 text-sm font-semibold text-white hover:bg-teal-800"
                                >
                                    <Check className="h-4 w-4" />
                                    {form.processing ? 'Saving...' : editingPkg ? 'Update Package' : 'Create Package'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Trial Settings Modal */}
            {trialModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
                    <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-2xl overflow-hidden">
                        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
                            <h2 className="text-base font-semibold text-slate-900">Trial & Expiry Warning Settings</h2>
                            <button
                                type="button"
                                onClick={() => setTrialModalOpen(false)}
                                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        </div>

                        <form onSubmit={submitTrialSettings} className="p-5 space-y-4">
                            <div className="grid grid-cols-2 gap-3">
                                <FormField name="subscription_free_trial_days" label="Trial Duration">
                                    <input
                                        id="subscription_free_trial_days"
                                        type="number"
                                        min="1"
                                        value={trialForm.data.subscription_free_trial_days}
                                        onChange={(e) => trialForm.setData('subscription_free_trial_days', e.target.value)}
                                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                    />
                                </FormField>
                                <FormField name="subscription_free_trial_type" label="Unit">
                                    <select
                                        id="subscription_free_trial_type"
                                        value={trialForm.data.subscription_free_trial_type}
                                        onChange={(e) => trialForm.setData('subscription_free_trial_type', e.target.value)}
                                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                    >
                                        <option value="day">Days</option>
                                        <option value="month">Months</option>
                                        <option value="year">Years</option>
                                    </select>
                                </FormField>
                            </div>
                            <FormField name="subscription_deadline_warning_days" label="Deadline Warning Lead (Days)">
                                <input
                                    id="subscription_deadline_warning_days"
                                    type="number"
                                    min="0"
                                    value={trialForm.data.subscription_deadline_warning_days}
                                    onChange={(e) => trialForm.setData('subscription_deadline_warning_days', e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                />
                            </FormField>
                            <FormField name="subscription_deadline_warning_message" label="Warning Banner Message">
                                <textarea
                                    id="subscription_deadline_warning_message"
                                    rows={3}
                                    value={trialForm.data.subscription_deadline_warning_message}
                                    onChange={(e) => trialForm.setData('subscription_deadline_warning_message', e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                />
                            </FormField>
                            <div className="flex justify-end gap-2 pt-2">
                                <button
                                    type="button"
                                    onClick={() => setTrialModalOpen(false)}
                                    className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={trialForm.processing}
                                    className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800"
                                >
                                    Save Trial Settings
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            <ConfirmModal
                open={deletePkg !== null}
                onOpenChange={(o) => !o && setDeletePkg(null)}
                title="Delete Subscription Package"
                description={`Delete "${deletePkg?.package_name ?? ''}"? Packages with active subscribers cannot be removed.`}
                confirmLabel="Delete Package"
                tone="danger"
                onConfirm={async () => {
                    if (deletePkg) {
                        router.delete(`/admin/business-settings/subscription/package/delete/${deletePkg.id}`);
                    }
                }}
            />
        </div>
    );
}

export default function Packages(props: PackagesProps) {
    return (
        <AdminShell
            title="Store Subscription Packages"
            subtitle="Manage store SaaS subscription tiers, trial durations, and capability flags."
        >
            <Head title="Subscription Packages" />
            <PackagesContent {...props} />
        </AdminShell>
    );
}
