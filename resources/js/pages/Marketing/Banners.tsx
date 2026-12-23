import { Head, router, usePage } from '@inertiajs/react';
import axios from 'axios';
import { Image as ImageIcon, Pencil, Plus, Star, Trash2 } from 'lucide-react';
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

interface BannerRow {
    id: number;
    title: string;
    type: 'store_wise' | 'item_wise' | 'default' | string;
    time_period?: 'always' | 'limited' | string;
    start_date?: string | null;
    end_date?: string | null;
    image?: string | null;
    image_full_url?: string | null;
    data?: string | null;
    zone_id?: number | null;
    module_id?: number | null;
    default_link?: string | null;
    featured: boolean;
    status: boolean;
    zone?: { id: number; name: string } | null;
    module?: { id: number; module_name: string } | null;
    translations?: TranslationEntry[];
}

interface BannersProps {
    banners: Paginated<BannerRow> | BannerRow[];
    zones?: Array<{ id: number; name: string }>;
    stores?: Array<{ id: number; name: string; zone_id?: number; module_id?: number }>;
    items?: Array<{ id: number; name: string; store_id?: number; module_id?: number }>;
    filters?: {
        search?: string;
        zone_id?: string | number | null;
        type?: string;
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

function BannersContent({ banners, zones = [], stores = [], items = [], filters }: BannersProps) {
    const toast = useToast();
    const { languages, modules, activeModule } = usePage<SharedPageProps>().props;
    const locales: LanguageOption[] = useMemo(
        () => (languages && languages.length > 0 ? languages : [{ code: 'default', label: 'Default' }, { code: 'en', label: 'English (EN)' }]),
        [languages],
    );

    const rows = unwrapRows(banners);
    const pagination = !Array.isArray(banners) ? banners : null;

    const [search, setSearch] = useState(filters?.search ?? '');
    const [zoneFilter, setZoneFilter] = useState(filters?.zone_id ? String(filters.zone_id) : '');
    const [activeLocale, setActiveLocale] = useState(locales[0]?.code ?? 'default');
    const [editingId, setEditingId] = useState<number | null>(null);
    const [deleteId, setDeleteId] = useState<number | null>(null);
    const [saving, setSaving] = useState(false);

    const [titles, setTitles] = useState<Record<string, string>>({});
    const [zoneId, setZoneId] = useState<string>(zones[0]?.id ? String(zones[0].id) : '');
    const [moduleId, setModuleId] = useState<string>(activeModule?.id ? String(activeModule.id) : modules[0]?.id ? String(modules[0].id) : '');
    const [bannerType, setBannerType] = useState<'store_wise' | 'item_wise' | 'default'>('store_wise');
    const [storeId, setStoreId] = useState<string>(stores[0]?.id ? String(stores[0].id) : '');
    const [itemId, setItemId] = useState<string>(items[0]?.id ? String(items[0].id) : '');
    const [defaultLink, setDefaultLink] = useState('');
    const [timePeriod, setTimePeriod] = useState<'always' | 'limited'>('always');
    const [startDate, setStartDate] = useState('');
    const [endDate, setEndDate] = useState('');
    const [featured, setFeatured] = useState(false);
    const [imageFile, setImageFile] = useState<File | null>(null);

    const filteredStores = useMemo(() => {
        return stores.filter((s) => {
            if (zoneId && s.zone_id && String(s.zone_id) !== zoneId) return false;
            if (moduleId && s.module_id && String(s.module_id) !== moduleId) return false;
            return true;
        });
    }, [stores, zoneId, moduleId]);

    const applyFilters = (next: { search?: string; zone_id?: string; page?: number }) => {
        const targetZone = next.zone_id ?? zoneFilter;
        router.get(
            '/admin/banner/add-new',
            {
                search: (next.search ?? search) || undefined,
                zone_id: targetZone || undefined,
                page: next.page,
            },
            { preserveState: true, replace: true },
        );
    };

    const resetForm = () => {
        setEditingId(null);
        setTitles({});
        setZoneId(zones[0]?.id ? String(zones[0].id) : '');
        setModuleId(activeModule?.id ? String(activeModule.id) : modules[0]?.id ? String(modules[0].id) : '');
        setBannerType('store_wise');
        setStoreId(stores[0]?.id ? String(stores[0].id) : '');
        setItemId(items[0]?.id ? String(items[0].id) : '');
        setDefaultLink('');
        setTimePeriod('always');
        setStartDate('');
        setEndDate('');
        setFeatured(false);
        setImageFile(null);
    };

    const startEdit = (row: BannerRow) => {
        setEditingId(row.id);
        const map: Record<string, string> = {};
        locales.forEach((loc, idx) => {
            if (idx === 0 || loc.code === 'default') {
                map[loc.code] = row.title;
            } else {
                map[loc.code] = row.translations?.find((t) => t.locale === loc.code && t.key === 'title')?.value ?? '';
            }
        });
        setTitles(map);
        setZoneId(row.zone_id ? String(row.zone_id) : '');
        setModuleId(row.module_id ? String(row.module_id) : '');
        const bType = row.type === 'item_wise' || row.type === 'default' ? row.type : 'store_wise';
        setBannerType(bType);
        setStoreId(bType === 'store_wise' && row.data ? String(row.data) : '');
        setItemId(bType === 'item_wise' && row.data ? String(row.data) : '');
        setDefaultLink(row.default_link ?? '');
        setTimePeriod(row.time_period === 'limited' ? 'limited' : 'always');
        setStartDate(row.start_date ? row.start_date.slice(0, 10) : '');
        setEndDate(row.end_date ? row.end_date.slice(0, 10) : '');
        setFeatured(Boolean(row.featured));
        setImageFile(null);
    };

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        const primaryCode = locales[0]?.code ?? 'default';
        const defaultTitle = (titles[primaryCode] ?? '').trim();

        if (!defaultTitle || !zoneId) {
            toast.error('Missing fields', 'Provide banner title and zone.');
            return;
        }
        if (bannerType === 'store_wise' && !storeId) {
            toast.error('Store required', 'Select the linked store for this banner.');
            return;
        }
        if (bannerType === 'item_wise' && !itemId) {
            toast.error('Item required', 'Select the linked item for this banner.');
            return;
        }
        if (timePeriod === 'limited' && (!startDate || !endDate || endDate < startDate)) {
            toast.error('Invalid date window', 'Provide valid start and end dates.');
            return;
        }
        if (!editingId && !imageFile) {
            toast.error('Image required', 'Upload a banner image.');
            return;
        }

        const fd = new FormData();
        fd.append('title', defaultTitle);
        locales.forEach((loc) => {
            fd.append('lang[]', loc.code);
            fd.append('title_translations[]', titles[loc.code] ?? (loc.code === primaryCode ? defaultTitle : ''));
        });
        fd.append('zone_id', zoneId);
        if (moduleId) fd.append('module_id', moduleId);
        fd.append('banner_type', bannerType);
        if (bannerType === 'store_wise') fd.append('store_id', storeId);
        if (bannerType === 'item_wise') fd.append('item_id', itemId);
        if (bannerType === 'default') fd.append('default_link', defaultLink.trim());
        fd.append('time_period', timePeriod);
        if (timePeriod === 'limited') {
            fd.append('start_date', startDate);
            fd.append('end_date', endDate);
        }
        fd.append('featured', featured ? '1' : '0');
        if (imageFile) fd.append('image', imageFile);

        setSaving(true);
        try {
            if (editingId) {
                await axios.post(`/admin/banner/update/${editingId}`, fd);
                toast.success('Banner updated');
            } else {
                await axios.post('/admin/banner/store', fd);
                toast.success('Banner created');
            }
            resetForm();
            router.reload();
        } catch (err) {
            toast.error('Save failed', extractAxiosError(err, 'Unable to save banner.'));
        } finally {
            setSaving(false);
        }
    };

    const columns: ColumnDef<BannerRow>[] = [
        {
            id: 'title',
            header: 'Banner',
            accessor: (b) => (
                <div className="flex items-center gap-3">
                    {b.image_full_url ? (
                        <img src={b.image_full_url} alt={b.title} className="h-10 w-20 rounded-lg object-cover border border-slate-200 shrink-0" />
                    ) : (
                        <div className="flex h-10 w-20 items-center justify-center rounded-lg bg-slate-100 text-slate-400 shrink-0">
                            <ImageIcon className="h-4 w-4" />
                        </div>
                    )}
                    <div>
                        <p className="font-semibold text-slate-900">{b.title}</p>
                        <p className="text-xs text-slate-500 capitalize">
                            {b.type.replace(/_/g, ' ')}
                            {b.zone ? ` · ${b.zone.name}` : ''}
                            {b.module ? ` · ${b.module.module_name}` : ''}
                        </p>
                    </div>
                </div>
            ),
        },
        {
            id: 'period',
            header: 'Schedule',
            accessor: (b) => (
                <span className="text-xs text-slate-600 tabular-nums">
                    {b.time_period === 'limited' && b.start_date && b.end_date
                        ? `${b.start_date.slice(0, 10)} → ${b.end_date.slice(0, 10)}`
                        : 'Always Visible'}
                </span>
            ),
        },
        {
            id: 'featured',
            header: 'Featured',
            align: 'center',
            accessor: (b) => (
                <div className="inline-flex items-center gap-1.5">
                    <StatusToggle
                        checked={Boolean(b.featured)}
                        label={`Feature banner ${b.title}`}
                        onToggle={async (next) => {
                            await axios.post(`/admin/banner/featured/${b.id}`, { featured: next ? 1 : 0 });
                            toast.success(next ? 'Banner featured' : 'Removed from featured');
                            router.reload();
                        }}
                    />
                    {b.featured && <Star className="h-3.5 w-3.5 text-amber-500 fill-amber-400" />}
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
                        label={`Toggle banner ${b.title}`}
                        onToggle={async (next) => {
                            await axios.post(`/admin/banner/status/${b.id}`, { status: next ? 1 : 0 });
                            toast.success('Banner status updated');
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
                    title={editingId ? 'Edit Standard Banner' : 'Create Standard Banner'}
                    description="Publish carousel banners linked to Singapore zones, business modules, stores, or items."
                    columns={3}
                >
                    <div className="md:col-span-3">
                        <MultiLangTabs locales={locales} activeLocale={activeLocale} onLocaleChange={setActiveLocale}>
                            {(loc) => (
                                <FormField name={`title_${loc.code}`} label={`Banner Title (${loc.label})`} required={loc.code === locales[0]?.code}>
                                    <input
                                        id={`title_${loc.code}`}
                                        type="text"
                                        value={titles[loc.code] ?? ''}
                                        onChange={(e) => setTitles((prev) => ({ ...prev, [loc.code]: e.target.value }))}
                                        placeholder="e.g. Orchard Grocery Express Deals"
                                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                    />
                                </FormField>
                            )}
                        </MultiLangTabs>
                    </div>

                    <FormField name="zone_id" label="Zone" required>
                        <select
                            id="zone_id"
                            value={zoneId}
                            onChange={(e) => setZoneId(e.target.value)}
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

                    <FormField name="module_id" label="Module">
                        <select
                            id="module_id"
                            value={moduleId}
                            onChange={(e) => setModuleId(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        >
                            <option value="">Current / All</option>
                            {modules.map((m) => (
                                <option key={m.id} value={m.id}>
                                    {m.module_name}
                                </option>
                            ))}
                        </select>
                    </FormField>

                    <FormField name="banner_type" label="Link Target Type" required>
                        <select
                            id="banner_type"
                            value={bannerType}
                            onChange={(e) => setBannerType(e.target.value as 'store_wise' | 'item_wise' | 'default')}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        >
                            <option value="store_wise">Store Wise</option>
                            <option value="item_wise">Item Wise</option>
                            <option value="default">Custom URL / Default</option>
                        </select>
                    </FormField>

                    {bannerType === 'store_wise' && (
                        <FormField name="store_id" label="Linked Store" required>
                            <select
                                id="store_id"
                                value={storeId}
                                onChange={(e) => setStoreId(e.target.value)}
                                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                            >
                                <option value="">Select store...</option>
                                {filteredStores.map((s) => (
                                    <option key={s.id} value={s.id}>
                                        {s.name}
                                    </option>
                                ))}
                            </select>
                        </FormField>
                    )}

                    {bannerType === 'item_wise' && (
                        <FormField name="item_id" label="Linked Item" required>
                            <select
                                id="item_id"
                                value={itemId}
                                onChange={(e) => setItemId(e.target.value)}
                                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                            >
                                <option value="">Select item...</option>
                                {items.map((it) => (
                                    <option key={it.id} value={it.id}>
                                        {it.name}
                                    </option>
                                ))}
                            </select>
                        </FormField>
                    )}

                    {bannerType === 'default' && (
                        <FormField name="default_link" label="Redirect URL">
                            <input
                                id="default_link"
                                type="url"
                                value={defaultLink}
                                onChange={(e) => setDefaultLink(e.target.value)}
                                placeholder="https://dawoodprovision.sg/deals"
                                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                            />
                        </FormField>
                    )}

                    <FormField name="time_period" label="Display Period">
                        <select
                            id="time_period"
                            value={timePeriod}
                            onChange={(e) => setTimePeriod(e.target.value as 'always' | 'limited')}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        >
                            <option value="always">Always Visible</option>
                            <option value="limited">Limited Date Range</option>
                        </select>
                    </FormField>

                    {timePeriod === 'limited' && (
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

                    <FormField name="image" label="Banner Image (3:1 ratio)" required={!editingId} className="md:col-span-2">
                        <input
                            id="image"
                            type="file"
                            accept="image/*"
                            onChange={(e) => setImageFile(e.target.files?.[0] ?? null)}
                            className="block w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-1.5 file:text-xs file:font-semibold"
                        />
                    </FormField>

                    <div className="flex items-center pt-5">
                        <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                            <input
                                type="checkbox"
                                checked={featured}
                                onChange={(e) => setFeatured(e.target.checked)}
                                className="rounded border-slate-300 text-teal-700 focus:ring-teal-700"
                            />
                            Feature in Top Carousel
                        </label>
                    </div>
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
                        {saving ? 'Saving...' : editingId ? 'Update Banner' : 'Create Banner'}
                    </button>
                </div>
            </form>

            <DataTable
                columns={columns}
                data={rows}
                search={{
                    value: search,
                    placeholder: 'Search banners...',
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
                    icon: <ImageIcon className="h-8 w-8" />,
                    title: 'No banners published',
                    description: 'Upload storefront carousel banners linked to zones, stores, or featured items.',
                }}
            />

            <ConfirmModal
                open={deleteId !== null}
                onOpenChange={(o) => !o && setDeleteId(null)}
                title="Delete Banner"
                description="Delete this banner from the storefront?"
                confirmLabel="Delete Banner"
                tone="danger"
                onConfirm={async () => {
                    if (deleteId) {
                        router.delete(`/admin/banner/delete/${deleteId}`, {
                            onSuccess: () => toast.success('Banner deleted'),
                        });
                    }
                }}
            />
        </div>
    );
}

export default function Banners(props: BannersProps) {
    return (
        <AdminShell
            title="Storefront Banners"
            subtitle="Manage standard home carousel banners across zones, modules, stores, and featured items."
        >
            <Head title="Banners" />
            <BannersContent {...props} />
        </AdminShell>
    );
}
