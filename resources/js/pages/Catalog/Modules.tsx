import { Head, router, usePage } from '@inertiajs/react';
import axios from 'axios';
import { Boxes, CheckCircle2, Download, Layers, Pencil, Plus, Sparkles, Trash2 } from 'lucide-react';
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

interface ModuleRow {
    id: number;
    module_name: string;
    module_type: 'grocery' | 'food' | 'pharmacy' | 'ecommerce' | 'parcel' | string;
    description?: string | null;
    short_description?: string | null;
    thumbnail?: string | null;
    icon?: string | null;
    thumbnail_full_url?: string | null;
    icon_full_url?: string | null;
    theme_id?: number | null;
    all_zone_service?: boolean;
    status: boolean;
    stores_count?: number;
    items_count?: number;
    translations?: TranslationEntry[];
}

interface ModuleTypeOption {
    id: number;
    type: string;
    description?: string | null;
}

interface ModulesProps {
    modules: Paginated<ModuleRow> | ModuleRow[];
    moduleTypes?: Array<string | ModuleTypeOption>;
    filters?: {
        search?: string;
        module_type?: string;
    };
}

const DEFAULT_MODULE_TYPES = ['grocery', 'food', 'pharmacy', 'ecommerce', 'parcel'];

const MODULE_CAPABILITY_PREVIEWS: Record<string, string[]> = {
    grocery: ['Item Catalog', 'Stock Tracking', 'Units', 'Brands', 'Nutritions & Allergies', 'Halal & Organic'],
    food: ['Menu Catalog', 'Food Option Groups', 'Addons', 'Veg / Non-Veg', 'Available Time', 'Cutlery'],
    pharmacy: ['Master Medicines', 'In-Place Approvals', 'Common Conditions', 'Medicine Forms', 'Rx Verification', 'Stock'],
    ecommerce: ['Item Catalog', 'Attribute Matrix', 'Stock Tracking', 'Brands', 'Product Gallery'],
    parcel: ['Parcel Orders', 'Parcel Categories', 'Weight & Dimensions', 'Multi-Zone Delivery'],
};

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

function buildLangMap(
    locales: LanguageOption[],
    baseValue: string | null | undefined,
    translations: TranslationEntry[] | undefined,
    key: string,
): Record<string, string> {
    const out: Record<string, string> = {};
    locales.forEach((l, idx) => {
        if (idx === 0 || l.code === 'default') {
            out[l.code] = baseValue ?? '';
        } else {
            const found = translations?.find((t) => t.locale === l.code && t.key === key);
            out[l.code] = found?.value ?? '';
        }
    });
    return out;
}

function ModulesContent({ modules, moduleTypes: rawModuleTypes = DEFAULT_MODULE_TYPES, filters }: ModulesProps) {
    const toast = useToast();
    const { languages } = usePage<SharedPageProps>().props;
    const moduleTypes = useMemo(
        () => rawModuleTypes.map((mt) => (typeof mt === 'string' ? mt : mt.type)),
        [rawModuleTypes],
    );
    const locales: LanguageOption[] = useMemo(
        () => (languages && languages.length > 0 ? languages : [{ code: 'default', label: 'Default' }, { code: 'en', label: 'English (EN)' }]),
        [languages],
    );

    const rows = unwrapRows(modules);
    const pagination = !Array.isArray(modules) ? modules : null;

    const [search, setSearch] = useState(filters?.search ?? '');
    const [typeFilter, setTypeFilter] = useState(filters?.module_type ?? '');
    const [activeLocale, setActiveLocale] = useState(locales[0]?.code ?? 'default');
    const [editingId, setEditingId] = useState<number | null>(null);
    const [deleteId, setDeleteId] = useState<number | null>(null);
    const [saving, setSaving] = useState(false);

    const [moduleNames, setModuleNames] = useState<Record<string, string>>({});
    const [shortDescriptions, setShortDescriptions] = useState<Record<string, string>>({});
    const [descriptions, setDescriptions] = useState<Record<string, string>>({});
    const [moduleType, setModuleType] = useState<string>(moduleTypes[0] ?? 'grocery');
    const [themeId, setThemeId] = useState('1');
    const [allZoneService, setAllZoneService] = useState(false);
    const [iconFile, setIconFile] = useState<File | null>(null);
    const [thumbnailFile, setThumbnailFile] = useState<File | null>(null);

    const applyFilters = (next: { search?: string; module_type?: string; page?: number }) => {
        router.get(
            '/admin/business-settings/module',
            {
                search: (next.search ?? search) || undefined,
                module_type: (next.module_type ?? typeFilter) || undefined,
                page: next.page,
            },
            { preserveState: true, replace: true },
        );
    };

    const resetForm = () => {
        setEditingId(null);
        setModuleNames({});
        setShortDescriptions({});
        setDescriptions({});
        setModuleType(moduleTypes[0] ?? 'grocery');
        setThemeId('1');
        setAllZoneService(false);
        setIconFile(null);
        setThumbnailFile(null);
    };

    const startEdit = (row: ModuleRow) => {
        setEditingId(row.id);
        setModuleNames(buildLangMap(locales, row.module_name, row.translations, 'module_name'));
        setShortDescriptions(buildLangMap(locales, row.short_description, row.translations, 'short_description'));
        setDescriptions(buildLangMap(locales, row.description, row.translations, 'description'));
        setModuleType(row.module_type);
        setThemeId(row.theme_id ? String(row.theme_id) : '1');
        setAllZoneService(Boolean(row.all_zone_service));
        setIconFile(null);
        setThumbnailFile(null);
    };

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        const primaryCode = locales[0]?.code ?? 'default';
        const defaultName = (moduleNames[primaryCode] ?? '').trim();
        if (!defaultName) {
            toast.error('Module name required', 'Enter the module name in the primary language tab.');
            return;
        }

        const fd = new FormData();
        fd.append('module_name', defaultName);
        fd.append('short_description', shortDescriptions[primaryCode] ?? '');
        fd.append('description', descriptions[primaryCode] ?? '');
        locales.forEach((loc) => {
            fd.append('lang[]', loc.code);
            fd.append('module_name_translations[]', moduleNames[loc.code] ?? (loc.code === primaryCode ? defaultName : ''));
        });
        fd.append('module_type', moduleType);
        fd.append('theme_id', themeId || '1');
        fd.append('all_zone_service', allZoneService ? '1' : '0');
        if (iconFile) fd.append('icon', iconFile);
        if (thumbnailFile) fd.append('thumbnail', thumbnailFile);

        setSaving(true);
        try {
            if (editingId) {
                fd.append('_method', 'PUT');
                await axios.post(`/admin/business-settings/module/update/${editingId}`, fd);
                toast.success('Module updated', `${defaultName} has been updated.`);
            } else {
                await axios.post('/admin/business-settings/module/store', fd);
                toast.success('Module created', `${defaultName} has been added.`);
            }
            resetForm();
            router.reload();
        } catch (err) {
            toast.error('Save failed', extractAxiosError(err, 'Unable to save business module.'));
        } finally {
            setSaving(false);
        }
    };

    const columns: ColumnDef<ModuleRow>[] = [
        {
            id: 'name',
            header: 'Business Module',
            accessor: (m) => (
                <div className="flex items-center gap-3">
                    {m.icon_full_url || m.thumbnail_full_url ? (
                        <img
                            src={m.icon_full_url ?? m.thumbnail_full_url ?? ''}
                            alt={m.module_name}
                            className="h-9 w-9 rounded-lg object-cover border border-slate-200 bg-slate-50"
                        />
                    ) : (
                        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-teal-50 text-teal-800">
                            <Boxes className="h-4 w-4" />
                        </div>
                    )}
                    <div>
                        <p className="font-semibold text-slate-900">{m.module_name}</p>
                        {m.short_description && (
                            <p className="text-xs text-slate-500 line-clamp-1 max-w-xs">{m.short_description}</p>
                        )}
                    </div>
                </div>
            ),
        },
        {
            id: 'type',
            header: 'Module Type',
            accessor: (m) => (
                <span className="inline-flex items-center gap-1.5 rounded-md bg-slate-100 px-2.5 py-1 text-xs font-medium capitalize text-slate-700">
                    <Layers className="h-3.5 w-3.5 text-teal-700" />
                    {m.module_type}
                </span>
            ),
        },
        {
            id: 'coverage',
            header: 'Coverage & Usage',
            accessor: (m) => (
                <div className="text-xs text-slate-600 space-y-0.5">
                    <p className="tabular-nums">
                        <strong>{m.stores_count ?? 0}</strong> stores · <strong>{m.items_count ?? 0}</strong> items
                    </p>
                    <p className="text-[11px] text-slate-400">
                        {m.all_zone_service ? 'All-Zone Service Enabled' : 'Zone-Restricted'}
                    </p>
                </div>
            ),
        },
        {
            id: 'status',
            header: 'Status',
            accessor: (m) => (
                <div className="flex items-center gap-2">
                    <StatusToggle
                        checked={Boolean(m.status)}
                        label={`Toggle status for ${m.module_name}`}
                        onToggle={async (next) => {
                            try {
                                await axios.post(`/admin/business-settings/module/status/${m.id}`, {
                                    status: next ? 1 : 0,
                                });
                                toast.success('Module status updated', `${m.module_name} is now ${next ? 'Active' : 'Inactive'}.`);
                                router.reload();
                            } catch (err) {
                                throw new Error(extractAxiosError(err, 'Unable to update module status.'));
                            }
                        }}
                    />
                    <StatusBadge status={m.status ? 'online' : 'offline'} label={m.status ? 'Active' : 'Inactive'} />
                </div>
            ),
        },
        {
            id: 'actions',
            header: 'Actions',
            align: 'right',
            accessor: (m) => (
                <div className="inline-flex items-center gap-1.5">
                    <button
                        type="button"
                        onClick={() => startEdit(m)}
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                        title="Edit module"
                    >
                        <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                        type="button"
                        onClick={() => setDeleteId(m.id)}
                        className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                        title="Delete module"
                    >
                        <Trash2 className="h-3.5 w-3.5" />
                    </button>
                </div>
            ),
        },
    ];

    const capabilities = MODULE_CAPABILITY_PREVIEWS[moduleType] ?? [];

    return (
        <div className="space-y-5">
            <form onSubmit={submit} className="space-y-4">
                <FormSection
                    title={editingId ? `Edit Business Module #${editingId}` : 'Add Business Module'}
                    description="Configure module identity, multi-language copy, module type capabilities, and visual assets."
                    columns={2}
                >
                    <div className="md:col-span-2">
                        <MultiLangTabs locales={locales} activeLocale={activeLocale} onLocaleChange={setActiveLocale}>
                            {(locale) => (
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <FormField
                                        name={`module_name_${locale.code}`}
                                        label={`Module Name (${locale.label})`}
                                        required={locale.code === locales[0]?.code}
                                    >
                                        <input
                                            id={`module_name_${locale.code}`}
                                            type="text"
                                            value={moduleNames[locale.code] ?? ''}
                                            onChange={(e) => setModuleNames((prev) => ({ ...prev, [locale.code]: e.target.value }))}
                                            placeholder="e.g. Fresh Mart Grocery"
                                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                                        />
                                    </FormField>

                                    <FormField name={`short_desc_${locale.code}`} label={`Short Tagline (${locale.label})`}>
                                        <input
                                            id={`short_desc_${locale.code}`}
                                            type="text"
                                            value={shortDescriptions[locale.code] ?? ''}
                                            onChange={(e) => setShortDescriptions((prev) => ({ ...prev, [locale.code]: e.target.value }))}
                                            placeholder="Same-day groceries across Singapore"
                                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                                        />
                                    </FormField>

                                    <FormField name={`desc_${locale.code}`} label={`Description (${locale.label})`} className="md:col-span-2">
                                        <textarea
                                            id={`desc_${locale.code}`}
                                            rows={2}
                                            value={descriptions[locale.code] ?? ''}
                                            onChange={(e) => setDescriptions((prev) => ({ ...prev, [locale.code]: e.target.value }))}
                                            placeholder="Customer-facing description for this module..."
                                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                                        />
                                    </FormField>
                                </div>
                            )}
                        </MultiLangTabs>
                    </div>

                    <FormField name="module_type" label="Module Type" required>
                        <select
                            id="module_type"
                            value={moduleType}
                            disabled={editingId !== null}
                            onChange={(e) => setModuleType(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm capitalize disabled:bg-slate-100"
                        >
                            {moduleTypes.map((t) => (
                                <option key={t} value={t}>
                                    {t}
                                </option>
                            ))}
                        </select>
                    </FormField>

                    <FormField name="theme_id" label="Storefront Theme Layout">
                        <select
                            id="theme_id"
                            value={themeId}
                            onChange={(e) => setThemeId(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        >
                            <option value="1">Theme 1 — Standard Grid</option>
                            <option value="2">Theme 2 — Compact Market</option>
                            <option value="3">Theme 3 — Showcase</option>
                        </select>
                    </FormField>

                    <FormField name="icon" label="Module Icon (1:1)">
                        <input
                            id="icon"
                            type="file"
                            accept="image/*"
                            onChange={(e) => setIconFile(e.target.files?.[0] ?? null)}
                            className="block w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-slate-700 hover:file:bg-slate-200"
                        />
                    </FormField>

                    <FormField name="thumbnail" label="Module Thumbnail">
                        <input
                            id="thumbnail"
                            type="file"
                            accept="image/*"
                            onChange={(e) => setThumbnailFile(e.target.files?.[0] ?? null)}
                            className="block w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-slate-700 hover:file:bg-slate-200"
                        />
                    </FormField>

                    <div className="md:col-span-2 rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                                <Sparkles className="h-3.5 w-3.5 text-teal-700" />
                                Active Capabilities for <span className="capitalize">{moduleType}</span>
                            </span>
                            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={allZoneService}
                                    onChange={(e) => setAllZoneService(e.target.checked)}
                                    className="h-4 w-4 rounded border-slate-300 text-teal-700 focus:ring-teal-700"
                                />
                                Enable All-Zone Service
                            </label>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                            {capabilities.map((cap) => (
                                <span
                                    key={cap}
                                    className="inline-flex items-center gap-1 rounded-full bg-white border border-slate-200 px-2.5 py-0.5 text-[11px] font-medium text-slate-700"
                                >
                                    <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                                    {cap}
                                </span>
                            ))}
                        </div>
                    </div>

                    <div className="md:col-span-2 flex items-center justify-end gap-2 pt-2">
                        {editingId && (
                            <button
                                type="button"
                                onClick={resetForm}
                                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                            >
                                Cancel Edit
                            </button>
                        )}
                        <button
                            type="submit"
                            disabled={saving}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                        >
                            <Plus className="h-3.5 w-3.5" />
                            {saving ? 'Saving...' : editingId ? 'Update Module' : 'Create Module'}
                        </button>
                    </div>
                </FormSection>
            </form>

            <DataTable
                columns={columns}
                data={rows}
                search={{
                    value: search,
                    placeholder: 'Search modules...',
                    onChange: (val) => {
                        setSearch(val);
                        applyFilters({ search: val, page: 1 });
                    },
                }}
                toolbarSlot={
                    <div className="flex flex-wrap items-center gap-2">
                        <select
                            value={typeFilter}
                            onChange={(e) => {
                                setTypeFilter(e.target.value);
                                applyFilters({ module_type: e.target.value, page: 1 });
                            }}
                            aria-label="Filter by module type"
                            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
                        >
                            <option value="">All Types</option>
                            {moduleTypes.map((t) => (
                                <option key={t} value={t}>
                                    {t.toUpperCase()}
                                </option>
                            ))}
                        </select>
                        <a
                            href="/admin/business-settings/module/export?type=xlsx"
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                            <Download className="h-3.5 w-3.5" />
                            Export
                        </a>
                    </div>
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
                    icon: <Boxes className="h-8 w-8" />,
                    title: 'No business modules configured',
                    description: 'Create your first commerce vertical above.',
                }}
            />

            <ConfirmModal
                open={deleteId !== null}
                onOpenChange={(o) => !o && setDeleteId(null)}
                title="Delete Business Module"
                description="Deleting a module is permanent and requires no active stores or items attached. Proceed?"
                confirmLabel="Delete Module"
                onConfirm={async () => {
                    if (!deleteId) return;
                    try {
                        await axios.delete(`/admin/business-settings/module/delete/${deleteId}`);
                        toast.success('Module deleted');
                        router.reload();
                    } catch (err) {
                        toast.error('Delete blocked', extractAxiosError(err, 'Unable to delete module.'));
                    }
                }}
            />
        </div>
    );
}

export default function Modules(props: ModulesProps) {
    return (
        <AdminShell
            title="Business Modules"
            subtitle="Manage Grocery, Food, Pharmacy, E-Commerce, and Parcel verticals across Singapore zones."
        >
            <Head title="Business Modules" />
            <ModulesContent {...props} />
        </AdminShell>
    );
}
