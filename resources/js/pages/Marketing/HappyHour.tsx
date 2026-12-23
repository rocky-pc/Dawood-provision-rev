import { Head, router, usePage } from '@inertiajs/react';
import axios from 'axios';
import { CheckCircle2, Clock, Download, Pencil, Plus, Store, Trash2, X, XCircle } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { DataTable, type ColumnDef } from '@/components/ui/DataTable';
import { FormField, FormSection } from '@/components/ui/FormSection';
import { MultiLangTabs } from '@/components/ui/MultiLangTabs';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { StatusToggle } from '@/components/ui/StatusToggle';
import { useToast } from '@/components/ui/ToastProvider';
import { AdminShell } from '@/layouts/AdminShell';
import { formatCurrency } from '@/lib/format';
import type { LanguageOption, Paginated, SharedPageProps } from '@/types';

type HappyHourScheduleKind = 'daily' | 'dated_weekly' | 'permanent_weekly' | 'custom';

interface TranslationEntry {
    locale: string;
    key: string;
    value: string;
}

interface HappyHourEnrollment {
    id: number;
    happy_hour_id: number;
    store_id: number;
    status: 'pending' | 'approved' | 'rejected' | string;
    store?: { id: number; name: string } | null;
}

interface HappyHourRow {
    id: number;
    title: string;
    short_description?: string | null;
    discount: number;
    min_order_amount: number;
    is_permanent: boolean;
    duration_type: 'daily' | 'weekly' | 'custom';
    weekly_days?: string[] | null;
    custom_days?: string[] | null;
    custom_times?: string[] | null;
    start_date?: string | null;
    end_date?: string | null;
    start_time?: string | null;
    end_time?: string | null;
    cover_image_full_url?: string | null;
    status: boolean;
    enrollments?: HappyHourEnrollment[];
    stores_count?: number;
    translations?: TranslationEntry[];
}

interface HappyHourProps {
    happyHours: Paginated<HappyHourRow> | HappyHourRow[];
    stores?: Array<{ id: number; name: string }>;
    filters?: {
        search?: string;
    };
}

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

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

function HappyHourContent({ happyHours, stores = [], filters }: HappyHourProps) {
    const toast = useToast();
    const { languages } = usePage<SharedPageProps>().props;
    const locales: LanguageOption[] = useMemo(
        () => (languages && languages.length > 0 ? languages : [{ code: 'default', label: 'Default' }, { code: 'en', label: 'English (EN)' }]),
        [languages],
    );

    const rows = unwrapRows(happyHours);
    const pagination = !Array.isArray(happyHours) ? happyHours : null;

    const [search, setSearch] = useState(filters?.search ?? '');
    const [activeLocale, setActiveLocale] = useState(locales[0]?.code ?? 'default');
    const [editingId, setEditingId] = useState<number | null>(null);
    const [deleteId, setDeleteId] = useState<number | null>(null);
    const [saving, setSaving] = useState(false);

    const [titles, setTitles] = useState<Record<string, string>>({});
    const [shortDescriptions, setShortDescriptions] = useState<Record<string, string>>({});
    const [discount, setDiscount] = useState('15');
    const [minOrderAmount, setMinOrderAmount] = useState('15');
    const [scheduleKind, setScheduleKind] = useState<HappyHourScheduleKind>('daily');
    const [startDate, setStartDate] = useState('');
    const [endDate, setEndDate] = useState('');
    const [startTime, setStartTime] = useState('14:00');
    const [endTime, setEndTime] = useState('17:00');
    const [weeklyDays, setWeeklyDays] = useState<string[]>(['Monday', 'Tuesday', 'Wednesday', 'Thursday']);
    const [customDateInput, setCustomDateInput] = useState('');
    const [customDays, setCustomDays] = useState<string[]>([]);
    const [coverFile, setCoverFile] = useState<File | null>(null);

    const [enrollHour, setEnrollHour] = useState<HappyHourRow | null>(null);
    const [selectedStoreIds, setSelectedStoreIds] = useState<number[]>([]);
    const [enrollBusy, setEnrollBusy] = useState(false);

    const applySearch = (val: string, page?: number) => {
        router.get('/admin/happy-hour', { search: val || undefined, page }, { preserveState: true, replace: true });
    };

    const toggleWeekday = (day: string) => {
        setWeeklyDays((prev) => (prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]));
    };

    const addCustomDate = () => {
        if (!customDateInput) return;
        if (!customDays.includes(customDateInput)) {
            setCustomDays((prev) => [...prev, customDateInput].sort());
        }
        setCustomDateInput('');
    };

    const resetForm = () => {
        setEditingId(null);
        setTitles({});
        setShortDescriptions({});
        setDiscount('15');
        setMinOrderAmount('15');
        setScheduleKind('daily');
        setStartDate('');
        setEndDate('');
        setStartTime('14:00');
        setEndTime('17:00');
        setWeeklyDays(['Monday', 'Tuesday', 'Wednesday', 'Thursday']);
        setCustomDays([]);
        setCoverFile(null);
    };

    const startEdit = (row: HappyHourRow) => {
        setEditingId(row.id);
        const titleMap: Record<string, string> = {};
        const descMap: Record<string, string> = {};
        locales.forEach((loc, idx) => {
            if (idx === 0 || loc.code === 'default') {
                titleMap[loc.code] = row.title;
                descMap[loc.code] = row.short_description ?? '';
            } else {
                titleMap[loc.code] = row.translations?.find((t) => t.locale === loc.code && t.key === 'title')?.value ?? '';
                descMap[loc.code] = row.translations?.find((t) => t.locale === loc.code && t.key === 'short_description')?.value ?? '';
            }
        });
        setTitles(titleMap);
        setShortDescriptions(descMap);
        setDiscount(String(row.discount ?? 0));
        setMinOrderAmount(String(row.min_order_amount ?? 0));
        if (row.duration_type === 'weekly') {
            setScheduleKind(row.is_permanent ? 'permanent_weekly' : 'dated_weekly');
        } else if (row.duration_type === 'custom') {
            setScheduleKind('custom');
        } else {
            setScheduleKind('daily');
        }
        setStartDate(row.start_date ? row.start_date.slice(0, 10) : '');
        setEndDate(row.end_date ? row.end_date.slice(0, 10) : '');
        setStartTime((row.start_time ?? '14:00').slice(0, 5));
        setEndTime((row.end_time ?? '17:00').slice(0, 5));
        setWeeklyDays(row.weekly_days ?? []);
        setCustomDays(row.custom_days ?? []);
        setCoverFile(null);
    };

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        const primaryCode = locales[0]?.code ?? 'default';
        const defaultTitle = (titles[primaryCode] ?? '').trim();

        if (!defaultTitle) {
            toast.error('Title required', 'Enter a Happy Hour title.');
            return;
        }
        if (Number(discount) <= 0 || Number(discount) > 100) {
            toast.error('Invalid discount', 'Enter a discount percentage between 1 and 100.');
            return;
        }
        if ((scheduleKind === 'daily' || scheduleKind === 'dated_weekly') && (!startDate || !endDate)) {
            toast.error('Dates required', 'Select start and end dates.');
            return;
        }
        if ((scheduleKind === 'dated_weekly' || scheduleKind === 'permanent_weekly') && weeklyDays.length === 0) {
            toast.error('Weekdays required', 'Select at least one active weekday.');
            return;
        }
        if (scheduleKind === 'custom' && customDays.length === 0) {
            toast.error('Custom dates required', 'Add at least one custom date.');
            return;
        }

        const durationType: 'daily' | 'weekly' | 'custom' =
            scheduleKind === 'daily' ? 'daily' : scheduleKind === 'custom' ? 'custom' : 'weekly';
        const isPermanent = scheduleKind === 'permanent_weekly';

        const fd = new FormData();
        fd.append('title', defaultTitle);
        fd.append('short_description', (shortDescriptions[primaryCode] ?? '').trim());
        locales.forEach((loc) => {
            fd.append('lang[]', loc.code);
            fd.append('title_translations[]', titles[loc.code] ?? (loc.code === primaryCode ? defaultTitle : ''));
            fd.append('short_description_translations[]', shortDescriptions[loc.code] ?? '');
        });
        fd.append('discount', discount);
        fd.append('min_order_amount', minOrderAmount || '0');
        fd.append('duration_type', durationType);
        fd.append('is_permanent', isPermanent ? '1' : '0');
        if (!isPermanent && durationType !== 'custom') {
            fd.append('start_date', startDate);
            fd.append('end_date', endDate);
        }
        fd.append('start_time', startTime);
        fd.append('end_time', endTime);
        if (durationType === 'weekly') {
            weeklyDays.forEach((d) => fd.append('weekly_days[]', d));
        }
        if (durationType === 'custom') {
            customDays.forEach((d) => fd.append('custom_days[]', d));
            fd.append('custom_times[]', `${startTime} - ${endTime}`);
        }
        if (coverFile) fd.append('cover_image', coverFile);

        setSaving(true);
        try {
            if (editingId) {
                await axios.post(`/admin/happy-hour/update/${editingId}`, fd);
                toast.success('Happy Hour updated');
            } else {
                await axios.post('/admin/happy-hour/store', fd);
                toast.success('Happy Hour created');
            }
            resetForm();
            router.reload();
        } catch (err) {
            toast.error('Save failed', extractAxiosError(err, 'Unable to save Happy Hour campaign.'));
        } finally {
            setSaving(false);
        }
    };

    const refreshModal = (pageProps: unknown, hourId: number) => {
        const list = unwrapRows((pageProps as HappyHourProps).happyHours);
        setEnrollHour(list.find((h) => h.id === hourId) ?? null);
    };

    const handleBatchEnroll = async () => {
        if (!enrollHour || selectedStoreIds.length === 0) {
            toast.error('Select stores', 'Pick at least one store to enroll.');
            return;
        }
        setEnrollBusy(true);
        try {
            await axios.post(`/admin/happy-hour/add-store/${enrollHour.id}`, {
                store_ids: selectedStoreIds,
            });
            toast.success('Stores enrolled in Happy Hour');
            setSelectedStoreIds([]);
            router.reload({
                onSuccess: (page) => refreshModal(page.props, enrollHour.id),
            });
        } catch (err) {
            toast.error('Enrollment failed', extractAxiosError(err, 'Unable to enroll stores.'));
        } finally {
            setEnrollBusy(false);
        }
    };

    const handleEnrollmentStatus = async (hourId: number, enrollmentId: number, status: 'approved' | 'rejected') => {
        setEnrollBusy(true);
        try {
            await axios.post(`/admin/happy-hour/confirmation/${hourId}/${enrollmentId}/${status}`);
            toast.success(`Enrollment ${status}`);
            router.reload({
                onSuccess: (page) => refreshModal(page.props, hourId),
            });
        } catch (err) {
            toast.error('Action failed', extractAxiosError(err, 'Unable to update status.'));
        } finally {
            setEnrollBusy(false);
        }
    };

    const handleRemoveEnrollment = async (hourId: number, enrollmentId: number) => {
        setEnrollBusy(true);
        try {
            await axios.delete(`/admin/happy-hour/remove-store/${hourId}/${enrollmentId}`);
            toast.success('Store removed');
            router.reload({
                onSuccess: (page) => refreshModal(page.props, hourId),
            });
        } catch (err) {
            toast.error('Remove failed', extractAxiosError(err, 'Unable to remove store.'));
        } finally {
            setEnrollBusy(false);
        }
    };

    const describeSchedule = (r: HappyHourRow) => {
        if (r.duration_type === 'daily') return 'Daily';
        if (r.duration_type === 'custom') return `Custom (${(r.custom_days ?? []).length} dates)`;
        return r.is_permanent ? 'Permanent Weekly' : 'Dated Weekly';
    };

    const columns: ColumnDef<HappyHourRow>[] = [
        {
            id: 'title',
            header: 'Happy Hour Campaign',
            accessor: (h) => (
                <div className="flex items-center gap-2.5">
                    <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-teal-50 text-teal-700 shrink-0">
                        <Clock className="h-4 w-4" />
                    </div>
                    <div>
                        <p className="font-semibold text-slate-900">{h.title}</p>
                        {h.short_description && <p className="max-w-xs truncate text-xs text-slate-500">{h.short_description}</p>}
                    </div>
                </div>
            ),
        },
        {
            id: 'discount',
            header: 'Offer Terms',
            accessor: (h) => (
                <div className="text-xs tabular-nums">
                    <p className="font-semibold text-teal-700">{h.discount}% OFF</p>
                    <p className="text-slate-500">Min order {formatCurrency(h.min_order_amount)}</p>
                </div>
            ),
        },
        {
            id: 'schedule',
            header: 'Schedule & Time Window',
            accessor: (h) => (
                <div className="text-xs tabular-nums">
                    <p className="font-semibold text-slate-800">{describeSchedule(h)}</p>
                    <p className="text-slate-500">
                        {(h.start_time ?? '00:00').slice(0, 5)} – {(h.end_time ?? '23:59').slice(0, 5)}
                        {!h.is_permanent && h.start_date && h.end_date
                            ? ` · ${h.start_date.slice(0, 10)} to ${h.end_date.slice(0, 10)}`
                            : ''}
                    </p>
                </div>
            ),
        },
        {
            id: 'stores',
            header: 'Enrolled Stores',
            align: 'center',
            accessor: (h) => {
                const count = h.enrollments?.length ?? h.stores_count ?? 0;
                return (
                    <button
                        type="button"
                        onClick={() => {
                            setEnrollHour(h);
                            setSelectedStoreIds([]);
                        }}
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
            accessor: (h) => (
                <StatusToggle
                    checked={Boolean(h.status)}
                    label={`Toggle happy hour ${h.title}`}
                    onToggle={async (next) => {
                        await axios.post(`/admin/happy-hour/status/${h.id}`, { status: next ? 1 : 0 });
                        toast.success('Happy Hour status updated');
                        router.reload();
                    }}
                />
            ),
        },
        {
            id: 'actions',
            header: 'Actions',
            align: 'right',
            accessor: (h) => (
                <div className="inline-flex items-center gap-1.5">
                    <button
                        type="button"
                        onClick={() => startEdit(h)}
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                    >
                        <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                        type="button"
                        onClick={() => setDeleteId(h.id)}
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
                    title={editingId ? 'Edit Happy Hour Campaign' : 'Create Happy Hour Campaign'}
                    description="Configure non-overlapping happy hour discount windows across daily, weekly, or custom date schedules."
                    columns={3}
                >
                    <div className="md:col-span-3">
                        <MultiLangTabs locales={locales} activeLocale={activeLocale} onLocaleChange={setActiveLocale}>
                            {(loc) => (
                                <div className="grid gap-4 md:grid-cols-2">
                                    <FormField name={`title_${loc.code}`} label={`Campaign Title (${loc.label})`} required={loc.code === locales[0]?.code}>
                                        <input
                                            id={`title_${loc.code}`}
                                            type="text"
                                            value={titles[loc.code] ?? ''}
                                            onChange={(e) => setTitles((prev) => ({ ...prev, [loc.code]: e.target.value }))}
                                            placeholder="e.g. Afternoon Tea Happy Hour"
                                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                        />
                                    </FormField>
                                    <FormField name={`short_desc_${loc.code}`} label={`Short Description (${loc.label})`}>
                                        <input
                                            id={`short_desc_${loc.code}`}
                                            type="text"
                                            value={shortDescriptions[loc.code] ?? ''}
                                            onChange={(e) => setShortDescriptions((prev) => ({ ...prev, [loc.code]: e.target.value }))}
                                            placeholder="2–5 PM special discount"
                                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                        />
                                    </FormField>
                                </div>
                            )}
                        </MultiLangTabs>
                    </div>

                    <FormField name="discount" label="Discount (%)" required>
                        <input
                            id="discount"
                            type="number"
                            step="0.01"
                            min="1"
                            max="100"
                            required
                            value={discount}
                            onChange={(e) => setDiscount(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
                        />
                    </FormField>

                    <FormField name="min_order_amount" label="Min Order Amount (S$)" required>
                        <input
                            id="min_order_amount"
                            type="number"
                            step="0.01"
                            min="0"
                            required
                            value={minOrderAmount}
                            onChange={(e) => setMinOrderAmount(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
                        />
                    </FormField>

                    <FormField name="schedule_kind" label="Schedule Type" required>
                        <select
                            id="schedule_kind"
                            value={scheduleKind}
                            onChange={(e) => setScheduleKind(e.target.value as HappyHourScheduleKind)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        >
                            <option value="daily">Daily (Date Range)</option>
                            <option value="dated_weekly">Dated Weekly</option>
                            <option value="permanent_weekly">Permanent Weekly</option>
                            <option value="custom">Custom Dates</option>
                        </select>
                    </FormField>

                    <div className="grid grid-cols-2 gap-2">
                        <FormField name="start_time" label="Start Time" required>
                            <input
                                id="start_time"
                                type="time"
                                required
                                value={startTime}
                                onChange={(e) => setStartTime(e.target.value)}
                                className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm"
                            />
                        </FormField>
                        <FormField name="end_time" label="End Time" required>
                            <input
                                id="end_time"
                                type="time"
                                required
                                value={endTime}
                                onChange={(e) => setEndTime(e.target.value)}
                                className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm"
                            />
                        </FormField>
                    </div>

                    {(scheduleKind === 'daily' || scheduleKind === 'dated_weekly') && (
                        <>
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
                        </>
                    )}

                    {(scheduleKind === 'dated_weekly' || scheduleKind === 'permanent_weekly') && (
                        <div className="md:col-span-3">
                            <p className="mb-2 text-xs font-medium text-slate-700">Active Weekdays *</p>
                            <div className="flex flex-wrap gap-2">
                                {WEEKDAYS.map((day) => {
                                    const active = weeklyDays.includes(day);
                                    return (
                                        <button
                                            key={day}
                                            type="button"
                                            onClick={() => toggleWeekday(day)}
                                            className={`rounded-lg border px-3 py-1.5 text-xs font-medium ${
                                                active
                                                    ? 'border-teal-700 bg-teal-50 text-teal-900'
                                                    : 'border-slate-200 bg-white text-slate-600'
                                            }`}
                                        >
                                            {day}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    )}

                    {scheduleKind === 'custom' && (
                        <div className="md:col-span-3 space-y-2">
                            <p className="text-xs font-medium text-slate-700">Custom Dates *</p>
                            <div className="flex flex-wrap items-center gap-2">
                                <input
                                    type="date"
                                    value={customDateInput}
                                    onChange={(e) => setCustomDateInput(e.target.value)}
                                    className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                                />
                                <button
                                    type="button"
                                    onClick={addCustomDate}
                                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                                >
                                    Add Date
                                </button>
                            </div>
                            {customDays.length > 0 && (
                                <div className="flex flex-wrap gap-1.5">
                                    {customDays.map((d) => (
                                        <span
                                            key={d}
                                            className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700"
                                        >
                                            {d}
                                            <button
                                                type="button"
                                                onClick={() => setCustomDays((prev) => prev.filter((x) => x !== d))}
                                                className="text-slate-400 hover:text-rose-600"
                                            >
                                                <X className="h-3 w-3" />
                                            </button>
                                        </span>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}

                    <FormField name="cover_image" label="Cover Image" className="md:col-span-3">
                        <input
                            id="cover_image"
                            type="file"
                            accept="image/*"
                            onChange={(e) => setCoverFile(e.target.files?.[0] ?? null)}
                            className="block w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-slate-700"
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
                        {saving ? 'Saving...' : editingId ? 'Update Happy Hour' : 'Create Happy Hour'}
                    </button>
                </div>
            </form>

            <DataTable
                columns={columns}
                data={rows}
                search={{
                    value: search,
                    placeholder: 'Search happy hours...',
                    onChange: (val) => {
                        setSearch(val);
                        applySearch(val);
                    },
                }}
                toolbarSlot={
                    <a
                        href="/admin/happy-hour/export"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                        <Download className="h-3.5 w-3.5" />
                        Export XLSX
                    </a>
                }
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
                    icon: <Clock className="h-8 w-8" />,
                    title: 'No Happy Hour campaigns yet',
                    description: 'Create recurring off-peak or peak happy hour discount windows.',
                }}
            />

            {/* Store Enrollment Modal */}
            {enrollHour && (
                <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
                    <div className="w-full max-w-2xl rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
                        <div className="flex items-start justify-between border-b border-slate-100 pb-3">
                            <div>
                                <h2 className="text-base font-semibold text-slate-900">
                                    Enrolled Stores — {enrollHour.title}
                                </h2>
                                <p className="text-xs text-slate-500">
                                    Select multiple stores to invite/enroll into this Happy Hour window.
                                </p>
                            </div>
                            <button type="button" onClick={() => setEnrollHour(null)} className="text-slate-400 hover:text-slate-600">
                                <X className="h-4 w-4" />
                            </button>
                        </div>

                        <div className="mt-4 space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
                            <p className="text-xs font-medium text-slate-700">Batch Enroll Stores</p>
                            <div className="flex max-h-32 flex-wrap gap-1.5 overflow-y-auto">
                                {stores.map((s) => {
                                    const picked = selectedStoreIds.includes(s.id);
                                    return (
                                        <button
                                            key={s.id}
                                            type="button"
                                            onClick={() =>
                                                setSelectedStoreIds((prev) =>
                                                    prev.includes(s.id) ? prev.filter((x) => x !== s.id) : [...prev, s.id],
                                                )
                                            }
                                            className={`rounded-md border px-2.5 py-1 text-xs ${
                                                picked
                                                    ? 'border-teal-700 bg-teal-50 font-semibold text-teal-900'
                                                    : 'border-slate-200 bg-white text-slate-600'
                                            }`}
                                        >
                                            {s.name}
                                        </button>
                                    );
                                })}
                            </div>
                            <div className="flex justify-end pt-1">
                                <button
                                    type="button"
                                    disabled={enrollBusy || selectedStoreIds.length === 0}
                                    onClick={handleBatchEnroll}
                                    className="rounded-lg bg-teal-700 px-4 py-1.5 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                                >
                                    {enrollBusy ? 'Enrolling...' : `Enroll ${selectedStoreIds.length} Selected`}
                                </button>
                            </div>
                        </div>

                        <div className="mt-4 max-h-64 overflow-y-auto divide-y divide-slate-100 rounded-lg border border-slate-200">
                            {(enrollHour.enrollments ?? []).length === 0 ? (
                                <p className="p-6 text-center text-xs text-slate-500">No stores enrolled yet.</p>
                            ) : (
                                (enrollHour.enrollments ?? []).map((en) => (
                                    <div key={en.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs">
                                        <span className="font-semibold text-slate-900">
                                            {en.store?.name ?? `Store #${en.store_id}`}
                                        </span>
                                        <div className="flex items-center gap-2">
                                            <StatusBadge status={en.status} />
                                            {en.status === 'pending' && (
                                                <>
                                                    <button
                                                        type="button"
                                                        disabled={enrollBusy}
                                                        onClick={() => handleEnrollmentStatus(enrollHour.id, en.id, 'approved')}
                                                        className="rounded bg-emerald-600 p-1 text-white"
                                                    >
                                                        <CheckCircle2 className="h-3.5 w-3.5" />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        disabled={enrollBusy}
                                                        onClick={() => handleEnrollmentStatus(enrollHour.id, en.id, 'rejected')}
                                                        className="rounded bg-rose-600 p-1 text-white"
                                                    >
                                                        <XCircle className="h-3.5 w-3.5" />
                                                    </button>
                                                </>
                                            )}
                                            <button
                                                type="button"
                                                disabled={enrollBusy}
                                                onClick={() => handleRemoveEnrollment(enrollHour.id, en.id)}
                                                className="rounded border border-rose-200 p-1 text-rose-600 hover:bg-rose-50"
                                            >
                                                <Trash2 className="h-3.5 w-3.5" />
                                            </button>
                                        </div>
                                    </div>
                                ))
                            )}
                        </div>
                    </div>
                </div>
            )}

            <ConfirmModal
                open={deleteId !== null}
                onOpenChange={(o) => !o && setDeleteId(null)}
                title="Delete Happy Hour"
                description="Delete this Happy Hour campaign? Currently running windows cannot be deleted while baskets depend on them."
                confirmLabel="Delete Happy Hour"
                tone="danger"
                onConfirm={async () => {
                    if (deleteId) {
                        router.delete(`/admin/happy-hour/delete/${deleteId}`, {
                            onSuccess: () => toast.success('Happy Hour deleted'),
                        });
                    }
                }}
            />
        </div>
    );
}

export default function HappyHour(props: HappyHourProps) {
    return (
        <AdminShell
            title="Happy Hour Campaigns"
            subtitle="Schedule non-overlapping time-window discounts and enroll participating merchants."
        >
            <Head title="Happy Hours" />
            <HappyHourContent {...props} />
        </AdminShell>
    );
}
