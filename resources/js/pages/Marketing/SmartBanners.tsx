import { Head, router, usePage } from '@inertiajs/react';
import axios from 'axios';
import { Pencil, Plus, Sparkles, Trash2 } from 'lucide-react';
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

interface SmartBannerRow {
    id: number;
    zone_id: number;
    module_id: number;
    title?: string;
    active_days?: string | null;
    start_date: string;
    end_date: string;
    start_time?: string | null;
    end_time?: string | null;
    position: 'top' | 'bottom' | string;
    redirect_type: 'category' | 'store' | string;
    redirect_target_id?: number | null;
    image_full_url?: string | null;
    status: boolean;
    zone?: { id: number; name: string } | null;
    module?: { id: number; module_name: string } | null;
    translations?: TranslationEntry[];
}

interface SmartBannersProps {
    banners: Paginated<SmartBannerRow> | SmartBannerRow[];
    zone?: { id: number; name: string } | null;
    zones?: Array<{ id: number; name: string }>;
    categories?: Array<{ id: number; name: string; module_id?: number }>;
    stores?: Array<{ id: number; name: string; zone_id?: number; module_id?: number }>;
    filters?: {
        search?: string;
        zone_id?: string | number | null;
    };
}

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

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

function parseDays(raw?: string | null): string[] {
    if (!raw) return DAYS;
    try {
        const parsed: unknown = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed.map(String);
    } catch {
        // fallback comma-separated
    }
    return raw.split(',').map((s) => s.trim()).filter(Boolean);
}

function SmartBannersContent({ banners, zone, zones = [], categories = [], stores = [], filters }: SmartBannersProps) {
    const toast = useToast();
    const { languages, modules } = usePage<SharedPageProps>().props;
    const locales: LanguageOption[] = useMemo(
        () => (languages && languages.length > 0 ? languages : [{ code: 'default', label: 'Default' }, { code: 'en', label: 'English (EN)' }]),
        [languages],
    );

    const rows = unwrapRows(banners);
    const pagination = !Array.isArray(banners) ? banners : null;

    const initialZoneId = zone?.id ? String(zone.id) : filters?.zone_id ? String(filters.zone_id) : zones[0]?.id ? String(zones[0].id) : '';
    const [search, setSearch] = useState(filters?.search ?? '');
    const [zoneFilter, setZoneFilter] = useState(initialZoneId);
    const [activeLocale, setActiveLocale] = useState(locales[0]?.code ?? 'default');
    const [editingId, setEditingId] = useState<number | null>(null);
    const [deleteId, setDeleteId] = useState<number | null>(null);
    const [saving, setSaving] = useState(false);

    const [titles, setTitles] = useState<Record<string, string>>({});
    const [zoneId, setZoneId] = useState(initialZoneId);
    const [moduleId, setModuleId] = useState<string>(modules[0]?.id ? String(modules[0].id) : '');
    const [position, setPosition] = useState<'top' | 'bottom'>('top');
    const [redirectType, setRedirectType] = useState<'category' | 'store'>('category');
    const [redirectTargetId, setRedirectTargetId] = useState('');
    const [activeDays, setActiveDays] = useState<string[]>(DAYS);
    const [startDate, setStartDate] = useState('');
    const [endDate, setEndDate] = useState('');
    const [startTime, setStartTime] = useState('00:00');
    const [endTime, setEndTime] = useState('23:59');
    const [imageFile, setImageFile] = useState<File | null>(null);

    const scopedCategories = useMemo(
        () => categories.filter((c) => !moduleId || !c.module_id || String(c.module_id) === moduleId),
        [categories, moduleId],
    );

    const scopedStores = useMemo(
        () =>
            stores.filter(
                (s) =>
                    (!moduleId || !s.module_id || String(s.module_id) === moduleId) &&
                    (!zoneId || !s.zone_id || String(s.zone_id) === zoneId),
            ),
        [stores, moduleId, zoneId],
    );

    const applyFilters = (next: { search?: string; zone_id?: string; page?: number }) => {
        const targetZone = next.zone_id ?? zoneFilter;
        router.get(
            '/admin/business-settings/zone/smart-banner',
            {
                search: (next.search ?? search) || undefined,
                zone_id: targetZone || undefined,
                page: next.page,
            },
            { preserveState: true, replace: true },
        );
    };

    const toggleDay = (day: string) => {
        setActiveDays((prev) => (prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]));
    };

    const resetForm = () => {
        setEditingId(null);
        setTitles({});
        setPosition('top');
        setRedirectType('category');
        setRedirectTargetId('');
        setActiveDays(DAYS);
        setStartDate('');
        setEndDate('');
        setStartTime('00:00');
        setEndTime('23:59');
        setImageFile(null);
    };

    const startEdit = (row: SmartBannerRow) => {
        setEditingId(row.id);
        const map: Record<string, string> = {};
        locales.forEach((loc, idx) => {
            if (idx === 0 || loc.code === 'default') {
                map[loc.code] = row.title ?? '';
            } else {
                map[loc.code] = row.translations?.find((t) => t.locale === loc.code && t.key === 'title')?.value ?? '';
            }
        });
        setTitles(map);
        setZoneId(String(row.zone_id));
        setModuleId(String(row.module_id));
        setPosition(row.position === 'bottom' ? 'bottom' : 'top');
        setRedirectType(row.redirect_type === 'store' ? 'store' : 'category');
        setRedirectTargetId(row.redirect_target_id ? String(row.redirect_target_id) : '');
        setActiveDays(parseDays(row.active_days));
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

        if (!zoneId || !moduleId || !startDate || !endDate) {
            toast.error('Missing required fields', 'Select zone, module, start date, and end date.');
            return;
        }
        if (activeDays.length === 0) {
            toast.error('Active days required', 'Select at least one active weekday.');
            return;
        }
        if (endDate < startDate) {
            toast.error('Invalid date range', 'End date must be on or after start date.');
            return;
        }
        if (!editingId && !imageFile) {
            toast.error('Image required', 'Upload a smart banner image.');
            return;
        }

        const fd = new FormData();
        fd.append('title', defaultTitle || 'Smart Banner');
        locales.forEach((loc) => {
            fd.append('lang[]', loc.code);
            fd.append('title_translations[]', titles[loc.code] ?? (loc.code === primaryCode ? defaultTitle : ''));
        });
        fd.append('zone_id', zoneId);
        fd.append('module_id', moduleId);
        fd.append('position', position);
        fd.append('redirect_type', redirectType);
        if (redirectTargetId) fd.append('redirect_target_id', redirectTargetId);
        activeDays.forEach((d) => fd.append('active_days[]', d));
        fd.append('start_date', startDate);
        fd.append('end_date', endDate);
        fd.append('start_time', startTime);
        fd.append('end_time', endTime);
        if (imageFile) fd.append('image', imageFile);

        setSaving(true);
        try {
            if (editingId) {
                await axios.post(`/admin/business-settings/zone/smart-banner/update/${editingId}`, fd);
                toast.success('Smart banner updated');
            } else {
                await axios.post(`/admin/business-settings/zone/smart-banner/store/${zoneId}`, fd);
                toast.success('Smart banner created');
            }
            resetForm();
            router.reload();
        } catch (err) {
            toast.error('Save failed', extractAxiosError(err, 'Unable to save smart banner.'));
        } finally {
            setSaving(false);
        }
    };

    const columns: ColumnDef<SmartBannerRow>[] = [
        {
            id: 'banner',
            header: 'Smart Banner',
            accessor: (b) => (
                <div className="flex items-center gap-3">
                    {b.image_full_url ? (
                        <img src={b.image_full_url} alt={b.title ?? 'Smart banner'} className="h-10 w-20 rounded-lg object-cover border border-slate-200 shrink-0" />
                    ) : (
                        <div className="flex h-10 w-20 items-center justify-center rounded-lg bg-teal-50 text-teal-700 shrink-0">
                            <Sparkles className="h-4 w-4" />
                        </div>
                    )}
                    <div>
                        <p className="font-semibold text-slate-900">{b.title || `Smart Banner #${b.id}`}</p>
                        <p className="text-xs text-slate-500">
                            {b.zone?.name ?? `Zone #${b.zone_id}`} · {b.module?.module_name ?? `Module #${b.module_id}`}
                        </p>
                    </div>
                </div>
            ),
        },
        {
            id: 'placement',
            header: 'Placement & Redirect',
            accessor: (b) => (
                <div className="text-xs">
                    <p className="font-semibold uppercase text-slate-800">{b.position} slot</p>
                    <p className="text-slate-500 capitalize">
                        {b.redirect_type} {b.redirect_target_id ? `#${b.redirect_target_id}` : ''}
                    </p>
                </div>
            ),
        },
        {
            id: 'schedule',
            header: 'Schedule',
            accessor: (b) => (
                <div className="text-xs tabular-nums">
                    <p className="text-slate-700">
                        {b.start_date?.slice(0, 10)} → {b.end_date?.slice(0, 10)}
                    </p>
                    <p className="text-slate-400">
                        {(b.start_time ?? '00:00').slice(0, 5)} – {(b.end_time ?? '23:59').slice(0, 5)}
                    </p>
                </div>
            ),
        },
        {
            id: 'status',
            header: 'Status',
            accessor: (b) => (
                <div className="flex items-center gap-2">
                    <StatusToggle
                        checked={Boolean(b.status)}
                        label={`Toggle smart banner ${b.id}`}
                        onToggle={async (next) => {
                            await axios.post(`/admin/business-settings/zone/smart-banner/status/${b.id}`, { status: next ? 1 : 0 });
                            toast.success('Smart banner status updated');
                            router.reload();
                        }}
                    />
                    <StatusBadge status={b.status ? 'approved' : 'denied'} label={b.status ? 'Active' : 'Inactive'} />
                </div>
            ),
        },
        {
            id: 'actions',
            header: 'Actions',
            align: 'right',
            accessor: (b) => (
                <div className="inline-flex items-center gap-1.5">
                    <button
                        type="button"
                        onClick={() => startEdit(b)}
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                    >
                        <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                        type="button"
                        onClick={() => setDeleteId(b.id)}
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
                    title={editingId ? 'Edit Smart Banner' : 'Create Zone Smart Banner'}
                    description="Schedule non-overlapping top/bottom banners scoped by Singapore Zone, Business Module, and deep-linked Category or Store."
                    columns={3}
                >
                    <div className="md:col-span-3">
                        <MultiLangTabs locales={locales} activeLocale={activeLocale} onLocaleChange={setActiveLocale}>
                            {(loc) => (
                                <FormField name={`title_${loc.code}`} label={`Banner Title (${loc.label})`}>
                                    <input
                                        id={`title_${loc.code}`}
                                        type="text"
                                        value={titles[loc.code] ?? ''}
                                        onChange={(e) => setTitles((prev) => ({ ...prev, [loc.code]: e.target.value }))}
                                        placeholder="e.g. Jurong Lunch Express Spotlight"
                                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                    />
                                </FormField>
                            )}
                        </MultiLangTabs>
                    </div>

                    <FormField name="zone_id" label="Singapore Zone" required>
                        <select
                            id="zone_id"
                            value={zoneId}
                            onChange={(e) => {
                                setZoneId(e.target.value);
                                setRedirectTargetId('');
                            }}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        >
                            <option value="">Select zone...</option>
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
                            value={moduleId}
                            onChange={(e) => {
                                setModuleId(e.target.value);
                                setRedirectTargetId('');
                            }}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        >
                            <option value="">Select module...</option>
                            {modules.map((m) => (
                                <option key={m.id} value={m.id}>
                                    {m.module_name}
                                </option>
                            ))}
                        </select>
                    </FormField>

                    <FormField name="position" label="Screen Position" required>
                        <select
                            id="position"
                            value={position}
                            onChange={(e) => setPosition(e.target.value as 'top' | 'bottom')}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        >
                            <option value="top">Top Slot</option>
                            <option value="bottom">Bottom Slot</option>
                        </select>
                    </FormField>

                    <FormField name="redirect_type" label="Redirect Target Type" required>
                        <select
                            id="redirect_type"
                            value={redirectType}
                            onChange={(e) => {
                                setRedirectType(e.target.value as 'category' | 'store');
                                setRedirectTargetId('');
                            }}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        >
                            <option value="category">Category</option>
                            <option value="store">Store</option>
                        </select>
                    </FormField>

                    <FormField name="redirect_target_id" label={redirectType === 'category' ? 'Target Category' : 'Target Store'} className="md:col-span-2">
                        <select
                            id="redirect_target_id"
                            value={redirectTargetId}
                            onChange={(e) => setRedirectTargetId(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        >
                            <option value="">Select {redirectType}...</option>
                            {redirectType === 'category'
                                ? scopedCategories.map((c) => (
                                      <option key={c.id} value={c.id}>
                                          {c.name}
                                      </option>
                                  ))
                                : scopedStores.map((s) => (
                                      <option key={s.id} value={s.id}>
                                          {s.name}
                                      </option>
                                  ))}
                        </select>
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

                    <div className="grid grid-cols-2 gap-2">
                        <FormField name="start_time" label="Start Time">
                            <input
                                id="start_time"
                                type="time"
                                value={startTime}
                                onChange={(e) => setStartTime(e.target.value)}
                                className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm"
                            />
                        </FormField>
                        <FormField name="end_time" label="End Time">
                            <input
                                id="end_time"
                                type="time"
                                value={endTime}
                                onChange={(e) => setEndTime(e.target.value)}
                                className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm"
                            />
                        </FormField>
                    </div>

                    <div className="md:col-span-3">
                        <p className="mb-2 text-xs font-medium text-slate-700">Active Days *</p>
                        <div className="flex flex-wrap gap-2">
                            {DAYS.map((day) => {
                                const active = activeDays.includes(day);
                                return (
                                    <button
                                        key={day}
                                        type="button"
                                        onClick={() => toggleDay(day)}
                                        className={`rounded-lg border px-3 py-1.5 text-xs font-medium ${
                                            active
                                                ? 'border-teal-700 bg-teal-50 text-teal-900'
                                                : 'border-slate-200 bg-white text-slate-600'
                                        }`}
                                    >
                                        {day.slice(0, 3)}
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    <FormField name="image" label="Smart Banner Image" required={!editingId} className="md:col-span-3">
                        <input
                            id="image"
                            type="file"
                            accept="image/*"
                            onChange={(e) => setImageFile(e.target.files?.[0] ?? null)}
                            className="block w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-1.5 file:text-xs file:font-semibold"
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
                        {saving ? 'Saving...' : editingId ? 'Update Smart Banner' : 'Create Smart Banner'}
                    </button>
                </div>
            </form>

            <DataTable
                columns={columns}
                data={rows}
                search={{
                    value: search,
                    placeholder: 'Search smart banners...',
                    onChange: (val) => {
                        setSearch(val);
                        applyFilters({ search: val });
                    },
                }}
                toolbarSlot={
                    <select
                        value={zoneFilter}
                        onChange={(e) => {
                            setZoneFilter(e.target.value);
                            applyFilters({ zone_id: e.target.value });
                        }}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
                    >
                        <option value="">All Zones</option>
                        {zones.map((z) => (
                            <option key={z.id} value={z.id}>
                                {z.name}
                            </option>
                        ))}
                    </select>
                }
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
                    icon: <Sparkles className="h-8 w-8" />,
                    title: 'No smart banners configured',
                    description: 'Schedule zone + module targeted top/bottom banners for categories or stores.',
                }}
            />

            <ConfirmModal
                open={deleteId !== null}
                onOpenChange={(o) => !o && setDeleteId(null)}
                title="Delete Smart Banner"
                description="Remove this zone smart banner?"
                confirmLabel="Delete Smart Banner"
                tone="danger"
                onConfirm={async () => {
                    if (deleteId) {
                        router.delete(`/admin/business-settings/zone/smart-banner/delete/${deleteId}`, {
                            onSuccess: () => toast.success('Smart banner deleted'),
                        });
                    }
                }}
            />
        </div>
    );
}

export default function SmartBanners(props: SmartBannersProps) {
    return (
        <AdminShell
            title="Zone Smart Banners"
            subtitle="Configure time-windowed top/bottom smart banners targeted by zone, module, and category or store."
        >
            <Head title="Smart Banners" />
            <SmartBannersContent {...props} />
        </AdminShell>
    );
}
