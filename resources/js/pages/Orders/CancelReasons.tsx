import { Head, router, usePage } from '@inertiajs/react';
import axios from 'axios';
import { MessageSquareX, Pencil, Plus, Trash2 } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { DataTable, type ColumnDef } from '@/components/ui/DataTable';
import { FormField, FormSection } from '@/components/ui/FormSection';
import { MultiLangTabs } from '@/components/ui/MultiLangTabs';
import { StatusToggle } from '@/components/ui/StatusToggle';
import { useToast } from '@/components/ui/ToastProvider';
import { AdminShell } from '@/layouts/AdminShell';
import type { LanguageOption, Paginated, SharedPageProps } from '@/types';

interface CancelReasonRow {
    id: number;
    reason: string;
    user_type: 'customer' | 'store' | 'deliveryman' | 'admin' | string;
    status: boolean;
    translations?: Array<{ locale: string; key: string; value: string }>;
}

interface CancelReasonsProps {
    reasons: Paginated<CancelReasonRow> | CancelReasonRow[];
    filters?: {
        search?: string;
        user_type?: string;
    };
}

function unwrapRows<T>(source: Paginated<T> | T[]): T[] {
    return Array.isArray(source) ? source : source.data;
}

function extractAxiosError(err: unknown, fallback: string): string {
    if (axios.isAxiosError(err)) {
        const data = err.response?.data as { message?: string; errors?: Record<string, string[]> } | undefined;
        if (data?.errors) {
            const first = Object.keys(data.errors)[0];
            if (first && data.errors[first]?.[0]) return data.errors[first][0];
        }
        if (data?.message) return data.message;
    }
    return err instanceof Error ? err.message : fallback;
}

function CancelReasonsContent({ reasons, filters }: CancelReasonsProps) {
    const toast = useToast();
    const { languages } = usePage<SharedPageProps>().props;
    const locales: LanguageOption[] = useMemo(
        () => (languages && languages.length > 0 ? languages : [{ code: 'default', label: 'Default' }, { code: 'en', label: 'English (EN)' }]),
        [languages],
    );

    const rows = unwrapRows(reasons);
    const pagination = !Array.isArray(reasons) ? reasons : null;

    const [search, setSearch] = useState(filters?.search ?? '');
    const [userTypeFilter, setUserTypeFilter] = useState(filters?.user_type ?? '');
    const [activeLocale, setActiveLocale] = useState(locales[0]?.code ?? 'default');

    const [editingId, setEditingId] = useState<number | null>(null);
    const [userType, setUserType] = useState<string>('customer');
    const [reasonTexts, setReasonTexts] = useState<Record<string, string>>({});
    const [saving, setSaving] = useState(false);
    const [deleteId, setDeleteId] = useState<number | null>(null);

    const applyFilter = (next: { search?: string; user_type?: string; page?: number }) => {
        router.get(
            '/admin/business-settings/order-cancel-reasons',
            {
                search: (next.search ?? search) || undefined,
                user_type: (next.user_type ?? userTypeFilter) || undefined,
                page: next.page,
            },
            { preserveState: true, replace: true },
        );
    };

    const resetForm = () => {
        setEditingId(null);
        setUserType('customer');
        setReasonTexts({});
    };

    const startEdit = (row: CancelReasonRow) => {
        setEditingId(row.id);
        setUserType(row.user_type || 'customer');
        const map: Record<string, string> = {};
        locales.forEach((loc, idx) => {
            if (idx === 0 || loc.code === 'default') {
                map[loc.code] = row.reason;
            } else {
                map[loc.code] = row.translations?.find((t) => t.locale === loc.code && t.key === 'reason')?.value ?? '';
            }
        });
        setReasonTexts(map);
    };

    const handleSubmit = async (e: FormEvent) => {
        e.preventDefault();
        const primary = locales[0]?.code ?? 'default';
        const defaultReason = (reasonTexts[primary] ?? '').trim();
        if (!defaultReason) {
            toast.error('Reason required', 'Enter a cancellation reason.');
            return;
        }

        const payload = {
            reason_id: editingId ?? undefined,
            user_type: userType,
            reason: locales.map((l) => reasonTexts[l.code] ?? (l.code === primary ? defaultReason : '')),
            lang: locales.map((l) => l.code),
        };

        setSaving(true);
        try {
            if (editingId) {
                await axios.put('/admin/business-settings/order-cancel-reasons/update', payload);
                toast.success('Cancellation reason updated');
            } else {
                await axios.post('/admin/business-settings/order-cancel-reasons/store', payload);
                toast.success('Cancellation reason created');
            }
            resetForm();
            router.reload();
        } catch (err) {
            toast.error('Save failed', extractAxiosError(err, 'Unable to save cancellation reason.'));
        } finally {
            setSaving(false);
        }
    };

    const columns: ColumnDef<CancelReasonRow>[] = [
        { id: 'id', header: 'SL', width: '70px', accessor: (r) => <span className="font-mono text-xs text-slate-500">#{r.id}</span> },
        {
            id: 'reason',
            header: 'Cancellation Reason',
            accessor: (r) => <span className="font-semibold text-slate-900">{r.reason}</span>,
        },
        {
            id: 'user_type',
            header: 'User Type',
            accessor: (r) => (
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium capitalize text-slate-700">
                    {r.user_type}
                </span>
            ),
        },
        {
            id: 'status',
            header: 'Status',
            accessor: (r) => (
                <StatusToggle
                    checked={Boolean(r.status)}
                    label={`Toggle status for ${r.reason}`}
                    onToggle={async (next) => {
                        await axios.get(`/admin/business-settings/order-cancel-reasons/status/${r.id}/${next ? 1 : 0}`);
                        toast.success('Reason status updated');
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
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <form onSubmit={handleSubmit} className="lg:col-span-5">
                <FormSection
                    title={editingId ? 'Edit Cancellation Reason' : 'Add Order Cancellation Reason'}
                    description="Configure preset reasons for customers, stores, deliverymen, and admins."
                    columns={1}
                >
                    <FormField name="user_type" label="Applies To (User Type)" required>
                        <select
                            id="user_type"
                            value={userType}
                            onChange={(e) => setUserType(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                        >
                            <option value="customer">Customer</option>
                            <option value="store">Store / Vendor</option>
                            <option value="deliveryman">Deliveryman</option>
                            <option value="admin">Admin</option>
                        </select>
                    </FormField>

                    <MultiLangTabs locales={locales} activeLocale={activeLocale} onLocaleChange={setActiveLocale}>
                        {(loc) => (
                            <FormField
                                name={`cancel-reason-${loc.code}`}
                                label={`Reason (${loc.label})`}
                                required={loc.code === locales[0]?.code}
                            >
                                <input
                                    id={`cancel-reason-${loc.code}`}
                                    value={reasonTexts[loc.code] ?? ''}
                                    onChange={(e) => setReasonTexts({ ...reasonTexts, [loc.code]: e.target.value })}
                                    placeholder="e.g. Store is closed / Items unavailable"
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                                />
                            </FormField>
                        )}
                    </MultiLangTabs>

                    <div className="flex items-center justify-end gap-2">
                        {editingId && (
                            <button
                                type="button"
                                onClick={resetForm}
                                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
                            >
                                Cancel
                            </button>
                        )}
                        <button
                            type="submit"
                            disabled={saving}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                        >
                            <Plus className="h-3.5 w-3.5" />
                            {saving ? 'Saving...' : editingId ? 'Update Reason' : 'Add Reason'}
                        </button>
                    </div>
                </FormSection>
            </form>

            <div className="lg:col-span-7">
                <DataTable
                    columns={columns}
                    data={rows}
                    search={{
                        value: search,
                        placeholder: 'Search cancellation reasons...',
                        onChange: (val) => {
                            setSearch(val);
                            applyFilter({ search: val, page: 1 });
                        },
                    }}
                    toolbarSlot={
                        <select
                            value={userTypeFilter}
                            onChange={(e) => {
                                setUserTypeFilter(e.target.value);
                                applyFilter({ user_type: e.target.value, page: 1 });
                            }}
                            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs focus:border-teal-700 focus:outline-none"
                        >
                            <option value="">All User Types</option>
                            <option value="customer">Customer</option>
                            <option value="store">Store</option>
                            <option value="deliveryman">Deliveryman</option>
                            <option value="admin">Admin</option>
                        </select>
                    }
                    pagination={
                        pagination
                            ? {
                                  currentPage: pagination.current_page,
                                  perPage: pagination.per_page,
                                  total: pagination.total,
                                  lastPage: pagination.last_page,
                                  onPageChange: (page) => applyFilter({ page }),
                              }
                            : undefined
                    }
                    emptyState={{
                        icon: <MessageSquareX className="h-8 w-8" />,
                        title: 'No cancellation reasons defined',
                        description: 'Create cancellation reasons for customers, stores, and riders.',
                    }}
                />
            </div>

            <ConfirmModal
                open={deleteId !== null}
                onOpenChange={(o) => !o && setDeleteId(null)}
                title="Delete Cancellation Reason"
                description="Are you sure you want to delete this order cancellation reason?"
                confirmLabel="Delete"
                tone="danger"
                onConfirm={async () => {
                    if (!deleteId) return;
                    try {
                        await axios.delete(`/admin/business-settings/order-cancel-reasons/destroy/${deleteId}`);
                        toast.success('Cancellation reason deleted');
                        router.reload();
                    } catch (err) {
                        toast.error('Delete failed', extractAxiosError(err, 'Unable to delete cancellation reason.'));
                    }
                }}
            />
        </div>
    );
}

export default function CancelReasons(props: CancelReasonsProps) {
    return (
        <AdminShell
            title="Order Cancellation Reasons"
            subtitle="Manage multi-language cancellation reasons segmented by customer, store, deliveryman, and admin."
        >
            <Head title="Order Cancellation Reasons" />
            <CancelReasonsContent {...props} />
        </AdminShell>
    );
}
