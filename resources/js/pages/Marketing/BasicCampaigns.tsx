import { Head, router, usePage } from '@inertiajs/react';
import axios from 'axios';
import { CheckCircle2, Download, Megaphone, Pencil, Plus, Store, Trash2, Users, X, XCircle } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { DataTable, type ColumnDef } from '@/components/ui/DataTable';
import { FormField, FormSection } from '@/components/ui/FormSection';
import { MultiLangTabs } from '@/components/ui/MultiLangTabs';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { StatusToggle } from '@/components/ui/StatusToggle';
import { useToast } from '@/components/ui/ToastProvider';
import { AdminShell } from '@/layouts/AdminShell';
import type { LanguageOption, Paginated, SharedPageProps } from '@/types';

interface TranslationEntry {
    locale: string;
    key: string;
    value: string;
}

interface EnrolledStore {
    id: number;
    name: string;
    phone?: string | null;
    pivot?: {
        campaign_status?: 'pending' | 'confirmed' | 'rejected' | string;
    };
}

interface BasicCampaignRow {
    id: number;
    title: string;
    description?: string | null;
    image?: string | null;
    image_full_url?: string | null;
    start_date?: string | null;
    end_date?: string | null;
    start_time?: string | null;
    end_time?: string | null;
    status: boolean;
    stores?: EnrolledStore[];
    stores_count?: number;
    translations?: TranslationEntry[];
}

interface BasicCampaignsProps {
    campaigns: Paginated<BasicCampaignRow> | BasicCampaignRow[];
    stores?: Array<{ id: number; name: string }>;
    filters?: {
        search?: string;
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

function BasicCampaignsContent({ campaigns, stores = [], filters }: BasicCampaignsProps) {
    const toast = useToast();
    const { languages } = usePage<SharedPageProps>().props;
    const locales: LanguageOption[] = useMemo(
        () => (languages && languages.length > 0 ? languages : [{ code: 'default', label: 'Default' }, { code: 'en', label: 'English (EN)' }]),
        [languages],
    );

    const rows = unwrapRows(campaigns);
    const pagination = !Array.isArray(campaigns) ? campaigns : null;

    const [search, setSearch] = useState(filters?.search ?? '');
    const [activeLocale, setActiveLocale] = useState(locales[0]?.code ?? 'default');
    const [editingId, setEditingId] = useState<number | null>(null);
    const [deleteId, setDeleteId] = useState<number | null>(null);
    const [saving, setSaving] = useState(false);

    const [titles, setTitles] = useState<Record<string, string>>({});
    const [descriptions, setDescriptions] = useState<Record<string, string>>({});
    const [startDate, setStartDate] = useState('');
    const [endDate, setEndDate] = useState('');
    const [startTime, setStartTime] = useState('00:00');
    const [endTime, setEndTime] = useState('23:59');
    const [imageFile, setImageFile] = useState<File | null>(null);

    const [enrollCampaign, setEnrollCampaign] = useState<BasicCampaignRow | null>(null);
    const [selectedStoreId, setSelectedStoreId] = useState<string>(stores[0]?.id ? String(stores[0].id) : '');
    const [enrollBusy, setEnrollBusy] = useState(false);

    const applySearch = (val: string, page?: number) => {
        router.get(
            '/admin/campaign/basic/list',
            { search: val || undefined, page },
            { preserveState: true, replace: true },
        );
    };

    const resetForm = () => {
        setEditingId(null);
        setTitles({});
        setDescriptions({});
        setStartDate('');
        setEndDate('');
        setStartTime('00:00');
        setEndTime('23:59');
        setImageFile(null);
    };

    const startEdit = (row: BasicCampaignRow) => {
        setEditingId(row.id);
        const titleMap: Record<string, string> = {};
        const descMap: Record<string, string> = {};
        locales.forEach((loc, idx) => {
            if (idx === 0 || loc.code === 'default') {
                titleMap[loc.code] = row.title;
                descMap[loc.code] = row.description ?? '';
            } else {
                titleMap[loc.code] = row.translations?.find((t) => t.locale === loc.code && t.key === 'title')?.value ?? '';
                descMap[loc.code] = row.translations?.find((t) => t.locale === loc.code && t.key === 'description')?.value ?? '';
            }
        });
        setTitles(titleMap);
        setDescriptions(descMap);
        setStartDate(row.start_date ? row.start_date.slice(0, 10) : '');
        setEndDate(row.end_date ? row.end_date.slice(0, 10) : '');
        setStartTime((row.start_time ?? '00:00').slice(0, 5));
        setEndTime((row.end_time ?? '23:59').slice(0, 5));
        setImageFile(null);
    };

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        const primaryCode = locales[0]?.code ?? 'default';
        const defaultTitle = (titles[primaryCode] ?? '').trim();

        if (!defaultTitle) {
            toast.error('Title required', 'Enter a campaign title in the primary language tab.');
            return;
        }
        if (!startDate || !endDate) {
            toast.error('Dates required', 'Select start and end dates.');
            return;
        }
        if (endDate < startDate) {
            toast.error('Invalid date range', 'End date must be on or after start date.');
            return;
        }
        if (!editingId && !imageFile) {
            toast.error('Banner image required', 'Upload a campaign banner image.');
            return;
        }

        const fd = new FormData();
        fd.append('title', defaultTitle);
        fd.append('description', (descriptions[primaryCode] ?? '').trim());
        locales.forEach((loc) => {
            fd.append('lang[]', loc.code);
            fd.append('title_translations[]', titles[loc.code] ?? (loc.code === primaryCode ? defaultTitle : ''));
            fd.append('description_translations[]', descriptions[loc.code] ?? '');
        });
        fd.append('start_date', startDate);
        fd.append('end_date', endDate);
        fd.append('start_time', startTime);
        fd.append('end_time', endTime);
        if (imageFile) fd.append('image', imageFile);

        setSaving(true);
        try {
            if (editingId) {
                await axios.post(`/admin/campaign/basic/update/${editingId}`, fd);
                toast.success('Campaign updated', `${defaultTitle} saved.`);
            } else {
                await axios.post('/admin/campaign/store/basic', fd);
                toast.success('Campaign created', `${defaultTitle} published.`);
            }
            resetForm();
            router.reload();
        } catch (err) {
            toast.error('Save failed', extractAxiosError(err, 'Unable to save basic campaign.'));
        } finally {
            setSaving(false);
        }
    };

    const handleEnrollStore = async () => {
        if (!enrollCampaign || !selectedStoreId) return;
        setEnrollBusy(true);
        try {
            await axios.post(`/admin/campaign/add-store/${enrollCampaign.id}`, {
                store_id: Number(selectedStoreId),
            });
            toast.success('Store enrolled');
            router.reload({
                onSuccess: (page) => {
                    const nextList = unwrapRows((page.props as unknown as BasicCampaignsProps).campaigns);
                    const updated = nextList.find((c) => c.id === enrollCampaign.id) ?? null;
                    setEnrollCampaign(updated);
                },
            });
        } catch (err) {
            toast.error('Enrollment failed', extractAxiosError(err, 'Unable to enroll store.'));
        } finally {
            setEnrollBusy(false);
        }
    };

    const handleEnrollmentDecision = async (campaignId: number, storeId: number, status: 'confirmed' | 'rejected') => {
        setEnrollBusy(true);
        try {
            await axios.post(`/admin/campaign/add-store/${campaignId}`, {
                store_id: storeId,
                campaign_status: status,
            });
            toast.success(`Store ${status}`);
            router.reload({
                onSuccess: (page) => {
                    const nextList = unwrapRows((page.props as unknown as BasicCampaignsProps).campaigns);
                    setEnrollCampaign(nextList.find((c) => c.id === campaignId) ?? null);
                },
            });
        } catch (err) {
            toast.error('Update failed', extractAxiosError(err, 'Unable to update store enrollment.'));
        } finally {
            setEnrollBusy(false);
        }
    };

    const handleRemoveStore = async (campaignId: number, storeId: number) => {
        setEnrollBusy(true);
        try {
            await axios.delete(`/admin/campaign/remove-store/${campaignId}/${storeId}`);
            toast.success('Store removed from campaign');
            router.reload({
                onSuccess: (page) => {
                    const nextList = unwrapRows((page.props as unknown as BasicCampaignsProps).campaigns);
                    setEnrollCampaign(nextList.find((c) => c.id === campaignId) ?? null);
                },
            });
        } catch (err) {
            toast.error('Remove failed', extractAxiosError(err, 'Unable to remove store.'));
        } finally {
            setEnrollBusy(false);
        }
    };

    const columns: ColumnDef<BasicCampaignRow>[] = [
        {
            id: 'title',
            header: 'Campaign',
            accessor: (c) => (
                <div className="flex items-center gap-3">
                    {c.image_full_url ? (
                        <img src={c.image_full_url} alt={c.title} className="h-10 w-16 rounded-lg object-cover border border-slate-200 shrink-0" />
                    ) : (
                        <div className="flex h-10 w-16 items-center justify-center rounded-lg bg-slate-100 text-slate-400 shrink-0">
                            <Megaphone className="h-4 w-4" />
                        </div>
                    )}
                    <div>
                        <p className="font-semibold text-slate-900">{c.title}</p>
                        {c.description && <p className="max-w-xs truncate text-xs text-slate-500">{c.description}</p>}
                    </div>
                </div>
            ),
        },
        {
            id: 'schedule',
            header: 'Date & Daily Window',
            accessor: (c) => (
                <div className="text-xs tabular-nums">
                    <p className="font-medium text-slate-800">
                        {c.start_date?.slice(0, 10) ?? '—'} → {c.end_date?.slice(0, 10) ?? '—'}
                    </p>
                    <p className="text-slate-500">
                        {(c.start_time ?? '00:00').slice(0, 5)} – {(c.end_time ?? '23:59').slice(0, 5)}
                    </p>
                </div>
            ),
        },
        {
            id: 'stores',
            header: 'Enrolled Stores',
            align: 'center',
            accessor: (c) => {
                const count = c.stores?.length ?? c.stores_count ?? 0;
                return (
                    <button
                        type="button"
                        onClick={() => setEnrollCampaign(c)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-teal-200 bg-teal-50 px-2.5 py-1 text-xs font-semibold text-teal-800 hover:bg-teal-100"
                    >
                        <Store className="h-3.5 w-3.5" />
                        {count} Store{count === 1 ? '' : 's'}
                    </button>
                );
            },
        },
        {
            id: 'status',
            header: 'Status',
            accessor: (c) => (
                <div className="flex items-center gap-2">
                    <StatusToggle
                        checked={Boolean(c.status)}
                        label={`Toggle campaign ${c.title}`}
                        onToggle={async (next) => {
                            await axios.post(`/admin/campaign/status/basic/${c.id}`, { status: next ? 1 : 0 });
                            toast.success('Campaign status updated');
                            router.reload();
                        }}
                    />
                    <StatusBadge status={c.status ? 'approved' : 'denied'} label={c.status ? 'Active' : 'Inactive'} />
                </div>
            ),
        },
        {
            id: 'actions',
            header: 'Actions',
            align: 'right',
            accessor: (c) => (
                <div className="inline-flex items-center gap-1.5">
                    <button
                        type="button"
                        onClick={() => setEnrollCampaign(c)}
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                        title="Manage enrolled stores"
                    >
                        <Users className="h-3.5 w-3.5" />
                    </button>
                    <button
                        type="button"
                        onClick={() => startEdit(c)}
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                        title="Edit campaign"
                    >
                        <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                        type="button"
                        onClick={() => setDeleteId(c.id)}
                        className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                        title="Delete campaign"
                    >
                        <Trash2 className="h-3.5 w-3.5" />
                    </button>
                </div>
            ),
        },
    ];

    return (
        <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-xs">
                <div className="flex items-center gap-2">
                    <span className="rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white">
                        Basic Campaigns
                    </span>
                    <button
                        type="button"
                        onClick={() => router.visit('/admin/campaign/item/list')}
                        className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                        Switch to Item Campaigns
                    </button>
                </div>
                <a
                    href="/admin/campaign/basic-campaign-export"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                    <Download className="h-3.5 w-3.5" />
                    Export XLSX
                </a>
            </div>

            <form onSubmit={submit} className="space-y-4">
                <FormSection
                    title={editingId ? 'Edit Basic Campaign' : 'Create Basic Campaign'}
                    description="Launch store-wide promotional campaigns with scheduled date and daily hour windows."
                    columns={2}
                >
                    <div className="md:col-span-2">
                        <MultiLangTabs locales={locales} activeLocale={activeLocale} onLocaleChange={setActiveLocale}>
                            {(loc) => (
                                <div className="grid gap-4 md:grid-cols-2">
                                    <FormField name={`title_${loc.code}`} label={`Campaign Title (${loc.label})`} required={loc.code === locales[0]?.code}>
                                        <input
                                            id={`title_${loc.code}`}
                                            type="text"
                                            value={titles[loc.code] ?? ''}
                                            onChange={(e) => setTitles((prev) => ({ ...prev, [loc.code]: e.target.value }))}
                                            placeholder="e.g. Great Singapore Food Festival"
                                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                        />
                                    </FormField>
                                    <FormField name={`desc_${loc.code}`} label={`Short Description (${loc.label})`}>
                                        <input
                                            id={`desc_${loc.code}`}
                                            type="text"
                                            value={descriptions[loc.code] ?? ''}
                                            onChange={(e) => setDescriptions((prev) => ({ ...prev, [loc.code]: e.target.value }))}
                                            placeholder="Campaign highlights shown on banner details"
                                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                        />
                                    </FormField>
                                </div>
                            )}
                        </MultiLangTabs>
                    </div>

                    <FormField name="start_date" label="Start Date" required>
                        <input
                            id="start_date"
                            type="date"
                            required
                            value={startDate}
                            onChange={(e) => setStartDate(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                    </FormField>

                    <FormField name="end_date" label="End Date" required>
                        <input
                            id="end_date"
                            type="date"
                            required
                            value={endDate}
                            onChange={(e) => setEndDate(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                    </FormField>

                    <FormField name="start_time" label="Daily Start Time" required>
                        <input
                            id="start_time"
                            type="time"
                            required
                            value={startTime}
                            onChange={(e) => setStartTime(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                    </FormField>

                    <FormField name="end_time" label="Daily End Time" required>
                        <input
                            id="end_time"
                            type="time"
                            required
                            value={endTime}
                            onChange={(e) => setEndTime(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                    </FormField>

                    <FormField name="image" label="Campaign Banner Image (2:1 ratio)" required={!editingId} className="md:col-span-2">
                        <input
                            id="image"
                            type="file"
                            accept="image/*"
                            onChange={(e) => setImageFile(e.target.files?.[0] ?? null)}
                            className="block w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-slate-700 hover:file:bg-slate-200"
                        />
                    </FormField>
                </FormSection>

                <div className="flex justify-end gap-2">
                    {editingId && (
                        <button
                            type="button"
                            onClick={resetForm}
                            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700"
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
                        {saving ? 'Saving...' : editingId ? 'Update Campaign' : 'Create Campaign'}
                    </button>
                </div>
            </form>

            <DataTable
                columns={columns}
                data={rows}
                search={{
                    value: search,
                    placeholder: 'Search basic campaigns...',
                    onChange: (val) => {
                        setSearch(val);
                        applySearch(val);
                    },
                }}
                pagination={
                    pagination
                        ? {
                              currentPage: pagination.current_page,
                              perPage: pagination.per_page,
                              total: pagination.total,
                              lastPage: pagination.last_page,
                              onPageChange: (p) => applySearch(search, p),
                          }
                        : undefined
                }
                emptyState={{
                    icon: <Megaphone className="h-8 w-8" />,
                    title: 'No basic campaigns found',
                    description: 'Create a store-wide campaign and enroll participating merchants.',
                }}
            />

            {/* Store Enrollment Modal */}
            {enrollCampaign && (
                <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
                    <div className="w-full max-w-2xl rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
                        <div className="flex items-start justify-between border-b border-slate-100 pb-3">
                            <div>
                                <h2 className="text-base font-semibold text-slate-900">
                                    Enrolled Stores — {enrollCampaign.title}
                                </h2>
                                <p className="text-xs text-slate-500">
                                    Add stores directly or approve/reject vendor campaign join requests.
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setEnrollCampaign(null)}
                                className="text-slate-400 hover:text-slate-600"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        </div>

                        <div className="mt-4 flex flex-wrap items-end gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
                            <div className="flex-1 min-w-[200px]">
                                <label className="mb-1 block text-xs font-medium text-slate-700">Enroll Store</label>
                                <select
                                    value={selectedStoreId}
                                    onChange={(e) => setSelectedStoreId(e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                                >
                                    <option value="">Select store...</option>
                                    {stores.map((s) => (
                                        <option key={s.id} value={s.id}>
                                            {s.name}
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <button
                                type="button"
                                disabled={enrollBusy || !selectedStoreId}
                                onClick={handleEnrollStore}
                                className="rounded-lg bg-teal-700 px-4 py-1.5 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                            >
                                {enrollBusy ? 'Enrolling...' : 'Add Store'}
                            </button>
                        </div>

                        <div className="mt-4 max-h-72 overflow-y-auto divide-y divide-slate-100 rounded-lg border border-slate-200">
                            {(enrollCampaign.stores ?? []).length === 0 ? (
                                <p className="p-6 text-center text-xs text-slate-500">No stores enrolled in this campaign yet.</p>
                            ) : (
                                (enrollCampaign.stores ?? []).map((st) => {
                                    const stStatus = st.pivot?.campaign_status ?? 'confirmed';
                                    return (
                                        <div key={st.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                                            <div>
                                                <p className="font-semibold text-slate-900">{st.name}</p>
                                                {st.phone && <p className="text-xs text-slate-500">{st.phone}</p>}
                                            </div>
                                            <div className="flex items-center gap-2">
                                                <StatusBadge status={stStatus} />
                                                {stStatus === 'pending' && (
                                                    <>
                                                        <button
                                                            type="button"
                                                            disabled={enrollBusy}
                                                            onClick={() => handleEnrollmentDecision(enrollCampaign.id, st.id, 'confirmed')}
                                                            className="rounded-md bg-emerald-600 p-1 text-white hover:bg-emerald-700"
                                                            title="Approve store"
                                                        >
                                                            <CheckCircle2 className="h-3.5 w-3.5" />
                                                        </button>
                                                        <button
                                                            type="button"
                                                            disabled={enrollBusy}
                                                            onClick={() => handleEnrollmentDecision(enrollCampaign.id, st.id, 'rejected')}
                                                            className="rounded-md bg-rose-600 p-1 text-white hover:bg-rose-700"
                                                            title="Reject store"
                                                        >
                                                            <XCircle className="h-3.5 w-3.5" />
                                                        </button>
                                                    </>
                                                )}
                                                <button
                                                    type="button"
                                                    disabled={enrollBusy}
                                                    onClick={() => handleRemoveStore(enrollCampaign.id, st.id)}
                                                    className="rounded-md border border-rose-200 p-1 text-rose-600 hover:bg-rose-50"
                                                    title="Remove store"
                                                >
                                                    <Trash2 className="h-3.5 w-3.5" />
                                                </button>
                                            </div>
                                        </div>
                                    );
                                })
                            )}
                        </div>

                        <div className="mt-4 flex justify-end">
                            <button
                                type="button"
                                onClick={() => setEnrollCampaign(null)}
                                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                            >
                                Close
                            </button>
                        </div>
                    </div>
                </div>
            )}

            <ConfirmModal
                open={deleteId !== null}
                onOpenChange={(o) => !o && setDeleteId(null)}
                title="Delete Basic Campaign"
                description="Delete this basic campaign and unenroll all participating stores?"
                confirmLabel="Delete Campaign"
                tone="danger"
                onConfirm={async () => {
                    if (deleteId) {
                        router.delete(`/admin/campaign/delete/${deleteId}`, {
                            onSuccess: () => toast.success('Campaign deleted'),
                        });
                    }
                }}
            />
        </div>
    );
}

export default function BasicCampaigns(props: BasicCampaignsProps) {
    return (
        <AdminShell
            title="Basic Campaigns"
            subtitle="Create scheduled multi-store promotional campaigns and manage store enrollment requests."
        >
            <Head title="Basic Campaigns" />
            <BasicCampaignsContent {...props} />
        </AdminShell>
    );
}
