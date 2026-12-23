import { Head, router, usePage } from '@inertiajs/react';
import axios from 'axios';
import { CheckCircle2, Film, MonitorPlay, PauseCircle, Pencil, PlayCircle, Plus, Trash2, XCircle } from 'lucide-react';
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

interface AdvertisementRow {
    id: number;
    store_id: number;
    add_type: 'store_promotion' | 'video_promotion' | string;
    title: string;
    description?: string | null;
    start_date: string;
    end_date: string;
    pause_note?: string | null;
    cancellation_note?: string | null;
    cover_image_full_url?: string | null;
    profile_image_full_url?: string | null;
    video_attachment_full_url?: string | null;
    priority?: number | null;
    is_rating_active: boolean;
    is_review_active: boolean;
    is_paid: boolean;
    status: 'pending' | 'approved' | 'running' | 'paused' | 'denied' | 'expired' | string;
    store?: { id: number; name: string } | null;
    translations?: TranslationEntry[];
}

interface AdvertisementsProps {
    adds: Paginated<AdvertisementRow> | AdvertisementRow[];
    stores?: Array<{ id: number; name: string }>;
    filters?: {
        search?: string;
        status?: string;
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

type AdActionModal =
    | { type: 'approve'; ad: AdvertisementRow }
    | { type: 'pause'; ad: AdvertisementRow }
    | { type: 'deny'; ad: AdvertisementRow }
    | { type: 'resume'; ad: AdvertisementRow }
    | null;

function AdvertisementsContent({ adds, stores = [], filters }: AdvertisementsProps) {
    const toast = useToast();
    const { languages } = usePage<SharedPageProps>().props;
    const locales: LanguageOption[] = useMemo(
        () => (languages && languages.length > 0 ? languages : [{ code: 'default', label: 'Default' }, { code: 'en', label: 'English (EN)' }]),
        [languages],
    );

    const rows = unwrapRows(adds);
    const pagination = !Array.isArray(adds) ? adds : null;

    const [search, setSearch] = useState(filters?.search ?? '');
    const [statusTab, setStatusTab] = useState(filters?.status ?? 'all');
    const [activeLocale, setActiveLocale] = useState(locales[0]?.code ?? 'default');
    const [editingId, setEditingId] = useState<number | null>(null);
    const [deleteId, setDeleteId] = useState<number | null>(null);
    const [actionModal, setActionModal] = useState<AdActionModal>(null);
    const [saving, setSaving] = useState(false);

    const [titles, setTitles] = useState<Record<string, string>>({});
    const [descriptions, setDescriptions] = useState<Record<string, string>>({});
    const [storeId, setStoreId] = useState<string>(stores[0]?.id ? String(stores[0].id) : '');
    const [addType, setAddType] = useState<'store_promotion' | 'video_promotion'>('store_promotion');
    const [startDate, setStartDate] = useState('');
    const [endDate, setEndDate] = useState('');
    const [priority, setPriority] = useState('1');
    const [showRating, setShowRating] = useState(true);
    const [showReview, setShowReview] = useState(true);
    const [coverFile, setCoverFile] = useState<File | null>(null);
    const [profileFile, setProfileFile] = useState<File | null>(null);
    const [videoFile, setVideoFile] = useState<File | null>(null);

    const applyFilters = (next: { search?: string; status?: string; page?: number }) => {
        const targetStatus = next.status ?? statusTab;
        router.get(
            '/admin/advertisement',
            {
                search: (next.search ?? search) || undefined,
                status: targetStatus !== 'all' ? targetStatus : undefined,
                page: next.page,
            },
            { preserveState: true, replace: true },
        );
    };

    const resetForm = () => {
        setEditingId(null);
        setTitles({});
        setDescriptions({});
        setStoreId(stores[0]?.id ? String(stores[0].id) : '');
        setAddType('store_promotion');
        setStartDate('');
        setEndDate('');
        setPriority('1');
        setShowRating(true);
        setShowReview(true);
        setCoverFile(null);
        setProfileFile(null);
        setVideoFile(null);
    };

    const startEdit = (row: AdvertisementRow) => {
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
        setStoreId(String(row.store_id ?? ''));
        setAddType(row.add_type === 'video_promotion' ? 'video_promotion' : 'store_promotion');
        setStartDate(row.start_date ? row.start_date.slice(0, 10) : '');
        setEndDate(row.end_date ? row.end_date.slice(0, 10) : '');
        setPriority(String(row.priority ?? 1));
        setShowRating(Boolean(row.is_rating_active));
        setShowReview(Boolean(row.is_review_active));
        setCoverFile(null);
        setProfileFile(null);
        setVideoFile(null);
    };

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        const primaryCode = locales[0]?.code ?? 'default';
        const defaultTitle = (titles[primaryCode] ?? '').trim();

        if (!defaultTitle || !storeId || !startDate || !endDate) {
            toast.error('Missing fields', 'Provide title, store, start date, and end date.');
            return;
        }
        if (endDate < startDate) {
            toast.error('Invalid dates', 'End date must be on or after start date.');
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
        fd.append('store_id', storeId);
        fd.append('add_type', addType);
        fd.append('start_date', startDate);
        fd.append('end_date', endDate);
        fd.append('priority', priority || '1');
        fd.append('is_rating_active', showRating ? '1' : '0');
        fd.append('is_review_active', showReview ? '1' : '0');
        if (coverFile) fd.append('cover_image', coverFile);
        if (profileFile) fd.append('profile_image', profileFile);
        if (videoFile) fd.append('video_attachment', videoFile);

        setSaving(true);
        try {
            if (editingId) {
                await axios.post(`/admin/advertisement/update/${editingId}`, fd);
                toast.success('Advertisement updated');
            } else {
                await axios.post('/admin/advertisement/store', fd);
                toast.success('Advertisement created');
            }
            resetForm();
            router.reload();
        } catch (err) {
            toast.error('Save failed', extractAxiosError(err, 'Unable to save advertisement.'));
        } finally {
            setSaving(false);
        }
    };

    const handleStatusAction = async (note?: string) => {
        if (!actionModal) return;
        const { type, ad } = actionModal;
        const targetStatus = type === 'approve' ? 'approved' : type === 'resume' ? 'running' : type === 'pause' ? 'paused' : 'denied';
        try {
            await axios.post(`/admin/advertisement/status/${ad.id}`, {
                status: targetStatus,
                approved: type === 'approve' ? 1 : undefined,
                pause_note: type === 'pause' ? note : undefined,
                cancellation_note: type === 'deny' ? note : undefined,
            });
            toast.success(`Advertisement ${targetStatus}`);
            router.reload();
        } catch (err) {
            toast.error('Status update failed', extractAxiosError(err, 'Unable to update advertisement status.'));
            throw err;
        }
    };

    const columns: ColumnDef<AdvertisementRow>[] = [
        {
            id: 'title',
            header: 'Advertisement',
            accessor: (a) => (
                <div className="flex items-center gap-3">
                    {a.cover_image_full_url ? (
                        <img src={a.cover_image_full_url} alt={a.title} className="h-10 w-16 rounded-lg object-cover border border-slate-200 shrink-0" />
                    ) : (
                        <div className="flex h-10 w-16 items-center justify-center rounded-lg bg-slate-100 text-slate-400 shrink-0">
                            {a.add_type === 'video_promotion' ? <Film className="h-4 w-4" /> : <MonitorPlay className="h-4 w-4" />}
                        </div>
                    )}
                    <div>
                        <p className="font-semibold text-slate-900">{a.title}</p>
                        <p className="text-xs text-slate-500">
                            {a.store?.name ?? `Store #${a.store_id}`} · {a.add_type.replace(/_/g, ' ')}
                        </p>
                    </div>
                </div>
            ),
        },
        {
            id: 'duration',
            header: 'Duration & Priority',
            accessor: (a) => (
                <div className="text-xs tabular-nums">
                    <p className="text-slate-700">
                        {a.start_date?.slice(0, 10)} → {a.end_date?.slice(0, 10)}
                    </p>
                    <p className="text-slate-400">Priority #{a.priority ?? '—'}</p>
                </div>
            ),
        },
        {
            id: 'paid',
            header: 'Paid Status',
            align: 'center',
            accessor: (a) => (
                <div className="inline-flex items-center gap-2">
                    <StatusToggle
                        checked={Boolean(a.is_paid)}
                        label={`Toggle paid status for ${a.title}`}
                        onToggle={async (next) => {
                            await axios.post(`/admin/advertisement/paidStatus/${a.id}`, {
                                is_paid: next ? 1 : 0,
                            });
                            toast.success(next ? 'Marked as Paid' : 'Marked as Unpaid');
                            router.reload();
                        }}
                    />
                    <StatusBadge status={a.is_paid ? 'paid' : 'unpaid'} />
                </div>
            ),
        },
        {
            id: 'status',
            header: 'Ad Status',
            accessor: (a) => (
                <div>
                    <StatusBadge status={a.status} />
                    {(a.pause_note || a.cancellation_note) && (
                        <p className="mt-1 max-w-[180px] truncate text-[11px] text-rose-600" title={a.pause_note ?? a.cancellation_note ?? ''}>
                            {a.pause_note ?? a.cancellation_note}
                        </p>
                    )}
                </div>
            ),
        },
        {
            id: 'actions',
            header: 'Actions',
            align: 'right',
            accessor: (a) => (
                <div className="inline-flex items-center gap-1">
                    {a.status === 'pending' && (
                        <button
                            type="button"
                            onClick={() => setActionModal({ type: 'approve', ad: a })}
                            className="rounded-md bg-emerald-600 p-1.5 text-white hover:bg-emerald-700"
                            title="Approve ad"
                        >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                        </button>
                    )}
                    {(a.status === 'approved' || a.status === 'running') && (
                        <button
                            type="button"
                            onClick={() => setActionModal({ type: 'pause', ad: a })}
                            className="rounded-md bg-amber-500 p-1.5 text-white hover:bg-amber-600"
                            title="Pause ad"
                        >
                            <PauseCircle className="h-3.5 w-3.5" />
                        </button>
                    )}
                    {a.status === 'paused' && (
                        <button
                            type="button"
                            onClick={() => setActionModal({ type: 'resume', ad: a })}
                            className="rounded-md bg-teal-700 p-1.5 text-white hover:bg-teal-800"
                            title="Resume ad"
                        >
                            <PlayCircle className="h-3.5 w-3.5" />
                        </button>
                    )}
                    {a.status !== 'denied' && (
                        <button
                            type="button"
                            onClick={() => setActionModal({ type: 'deny', ad: a })}
                            className="rounded-md border border-rose-200 bg-rose-50 p-1.5 text-rose-700 hover:bg-rose-100"
                            title="Deny ad"
                        >
                            <XCircle className="h-3.5 w-3.5" />
                        </button>
                    )}
                    <button
                        type="button"
                        onClick={() => startEdit(a)}
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                        title="Edit ad"
                    >
                        <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                        type="button"
                        onClick={() => setDeleteId(a.id)}
                        className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                        title="Delete ad"
                    >
                        <Trash2 className="h-3.5 w-3.5" />
                    </button>
                </div>
            ),
        },
    ];

    return (
        <div className="space-y-5">
            {/* Status Filter Tabs */}
            <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
                {[
                    { key: 'all', label: 'All Ads' },
                    { key: 'pending', label: 'Pending Requests' },
                    { key: 'approved', label: 'Approved / Running' },
                    { key: 'paused', label: 'Paused' },
                    { key: 'denied', label: 'Denied' },
                ].map((t) => (
                    <button
                        key={t.key}
                        type="button"
                        onClick={() => {
                            setStatusTab(t.key);
                            applyFilters({ status: t.key });
                        }}
                        className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                            statusTab === t.key
                                ? 'bg-teal-700 text-white'
                                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                    >
                        {t.label}
                    </button>
                ))}
            </div>

            <form onSubmit={submit} className="space-y-4">
                <FormSection
                    title={editingId ? 'Edit Advertisement' : 'Create Advertisement'}
                    description="Publish sponsored store or video promotions and moderate vendor ad requests."
                    columns={3}
                >
                    <div className="md:col-span-3">
                        <MultiLangTabs locales={locales} activeLocale={activeLocale} onLocaleChange={setActiveLocale}>
                            {(loc) => (
                                <div className="grid gap-4 md:grid-cols-2">
                                    <FormField name={`title_${loc.code}`} label={`Ad Title (${loc.label})`} required={loc.code === locales[0]?.code}>
                                        <input
                                            id={`title_${loc.code}`}
                                            type="text"
                                            value={titles[loc.code] ?? ''}
                                            onChange={(e) => setTitles((prev) => ({ ...prev, [loc.code]: e.target.value }))}
                                            placeholder="e.g. Fresh Seafood Week Spotlight"
                                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                        />
                                    </FormField>
                                    <FormField name={`desc_${loc.code}`} label={`Description (${loc.label})`}>
                                        <input
                                            id={`desc_${loc.code}`}
                                            type="text"
                                            value={descriptions[loc.code] ?? ''}
                                            onChange={(e) => setDescriptions((prev) => ({ ...prev, [loc.code]: e.target.value }))}
                                            placeholder="Short promo subtitle"
                                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                        />
                                    </FormField>
                                </div>
                            )}
                        </MultiLangTabs>
                    </div>

                    <FormField name="store_id" label="Store" required>
                        <select
                            id="store_id"
                            value={storeId}
                            onChange={(e) => setStoreId(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        >
                            <option value="">Select store...</option>
                            {stores.map((s) => (
                                <option key={s.id} value={s.id}>
                                    {s.name}
                                </option>
                            ))}
                        </select>
                    </FormField>

                    <FormField name="add_type" label="Advertisement Type" required>
                        <select
                            id="add_type"
                            value={addType}
                            onChange={(e) => setAddType(e.target.value as 'store_promotion' | 'video_promotion')}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        >
                            <option value="store_promotion">Store Promotion</option>
                            <option value="video_promotion">Video Promotion</option>
                        </select>
                    </FormField>

                    <FormField name="priority" label="Display Priority">
                        <input
                            id="priority"
                            type="number"
                            min="1"
                            value={priority}
                            onChange={(e) => setPriority(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
                        />
                    </FormField>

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

                    <div className="flex items-center gap-4 pt-5">
                        <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                            <input
                                type="checkbox"
                                checked={showRating}
                                onChange={(e) => setShowRating(e.target.checked)}
                                className="rounded border-slate-300 text-teal-700 focus:ring-teal-700"
                            />
                            Show Rating
                        </label>
                        <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                            <input
                                type="checkbox"
                                checked={showReview}
                                onChange={(e) => setShowReview(e.target.checked)}
                                className="rounded border-slate-300 text-teal-700 focus:ring-teal-700"
                            />
                            Show Reviews
                        </label>
                    </div>

                    {addType === 'store_promotion' ? (
                        <>
                            <FormField name="cover_image" label="Cover Image">
                                <input
                                    id="cover_image"
                                    type="file"
                                    accept="image/*"
                                    onChange={(e) => setCoverFile(e.target.files?.[0] ?? null)}
                                    className="block w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-1.5 file:text-xs file:font-semibold"
                                />
                            </FormField>
                            <FormField name="profile_image" label="Profile Logo Image">
                                <input
                                    id="profile_image"
                                    type="file"
                                    accept="image/*"
                                    onChange={(e) => setProfileFile(e.target.files?.[0] ?? null)}
                                    className="block w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-1.5 file:text-xs file:font-semibold"
                                />
                            </FormField>
                        </>
                    ) : (
                        <FormField name="video_attachment" label="Promotional Video (MP4)" className="md:col-span-2">
                            <input
                                id="video_attachment"
                                type="file"
                                accept="video/mp4,video/*"
                                onChange={(e) => setVideoFile(e.target.files?.[0] ?? null)}
                                className="block w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-1.5 file:text-xs file:font-semibold"
                            />
                        </FormField>
                    )}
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
                        {saving ? 'Saving...' : editingId ? 'Update Ad' : 'Create Ad'}
                    </button>
                </div>
            </form>

            <DataTable
                columns={columns}
                data={rows}
                search={{
                    value: search,
                    placeholder: 'Search advertisements or stores...',
                    onChange: (val) => {
                        setSearch(val);
                        applyFilters({ search: val });
                    },
                }}
                pagination={
                    pagination
                        ? {
                              currentPage: pagination.current_page,
                              perPage: pagination.per_page,
                              total: pagination.total,
                              lastPage: pagination.last_page,
                              onPageChange: (p) => applyFilters({ page: p }),
                          }
                        : undefined
                }
                emptyState={{
                    icon: <MonitorPlay className="h-8 w-8" />,
                    title: 'No advertisements found',
                    description: 'Create sponsored store or video ads, or review incoming vendor ad requests.',
                }}
            />

            {/* Approve / Pause / Deny / Resume Modal */}
            <ConfirmModal
                open={actionModal !== null}
                onOpenChange={(o) => !o && setActionModal(null)}
                title={
                    actionModal?.type === 'approve'
                        ? 'Approve Advertisement'
                        : actionModal?.type === 'pause'
                          ? 'Pause Advertisement'
                          : actionModal?.type === 'resume'
                            ? 'Resume Advertisement'
                            : 'Deny Advertisement'
                }
                description={
                    actionModal?.type === 'approve'
                        ? `Approve "${actionModal.ad.title}" so it runs during ${actionModal.ad.start_date} – ${actionModal.ad.end_date}?`
                        : actionModal?.type === 'resume'
                          ? `Resume "${actionModal.ad.title}" on the storefront?`
                          : actionModal?.type === 'pause'
                            ? `Pause "${actionModal.ad.title}"? Provide a pause note for the vendor.`
                            : `Deny "${actionModal?.ad.title ?? ''}"? Provide a cancellation reason for the vendor.`
                }
                confirmLabel={
                    actionModal?.type === 'approve'
                        ? 'Approve Ad'
                        : actionModal?.type === 'pause'
                          ? 'Pause Ad'
                          : actionModal?.type === 'resume'
                            ? 'Resume Ad'
                            : 'Deny Ad'
                }
                tone={actionModal?.type === 'deny' ? 'danger' : actionModal?.type === 'pause' ? 'warning' : 'primary'}
                requireReason={actionModal?.type === 'pause' || actionModal?.type === 'deny'}
                reasonLabel={actionModal?.type === 'pause' ? 'Pause Note (shown to store)' : 'Denial / Cancellation Note'}
                onConfirm={handleStatusAction}
            />

            <ConfirmModal
                open={deleteId !== null}
                onOpenChange={(o) => !o && setDeleteId(null)}
                title="Delete Advertisement"
                description="Permanently delete this advertisement?"
                confirmLabel="Delete Ad"
                tone="danger"
                onConfirm={async () => {
                    if (deleteId) {
                        router.delete(`/admin/advertisement/delete/${deleteId}`, {
                            onSuccess: () => toast.success('Advertisement deleted'),
                        });
                    }
                }}
            />
        </div>
    );
}

export default function Advertisements(props: AdvertisementsProps) {
    return (
        <AdminShell
            title="Advertisements"
            subtitle="Manage sponsored store/video advertisements, payment status, and vendor approval workflows."
        >
            <Head title="Advertisements" />
            <AdvertisementsContent {...props} />
        </AdminShell>
    );
}
