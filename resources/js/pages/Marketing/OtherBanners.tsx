import { Head, router, usePage } from '@inertiajs/react';
import axios from 'axios';
import { Award, Image as ImageIcon, Pencil, Plus, Trash2 } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { DataTable, type ColumnDef } from '@/components/ui/DataTable';
import { FormField, FormSection } from '@/components/ui/FormSection';
import { MultiLangTabs } from '@/components/ui/MultiLangTabs';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { StatusToggle } from '@/components/ui/StatusToggle';
import { useToast } from '@/components/ui/ToastProvider';
import { AdminShell } from '@/layouts/AdminShell';
import type { LanguageOption, SharedPageProps } from '@/types';

interface TranslationEntry {
    locale: string;
    key: string;
    value: string;
}

interface PromotionalBannerRow {
    id: number;
    module_id: number;
    key: string;
    value?: string | null;
    value_full_url?: string | null;
    type?: string | null;
    status: boolean;
    module?: { id: number; module_name: string } | null;
}

interface WhyChooseRow {
    id: number;
    module_id: number;
    title: string;
    short_description?: string | null;
    image?: string | null;
    image_full_url?: string | null;
    status: boolean;
    module?: { id: number; module_name: string } | null;
    translations?: TranslationEntry[];
}

interface OtherBannersProps {
    promotionalBanners: PromotionalBannerRow[];
    whyChooseItems: WhyChooseRow[];
}

const BANNER_KEYS = [
    { value: 'bottom_section_banner', label: 'Bottom Section Banner' },
    { value: 'best_reviewed_section_banner', label: 'Best Reviewed Section Banner' },
    { value: 'new_arrival_section_banner', label: 'New Arrival Section Banner' },
    { value: 'promotional_banner', label: 'Parcel / General Promotional Banner' },
];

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

function OtherBannersContent({ promotionalBanners = [], whyChooseItems = [] }: OtherBannersProps) {
    const toast = useToast();
    const { languages, modules, activeModule } = usePage<SharedPageProps>().props;
    const locales: LanguageOption[] = useMemo(
        () => (languages && languages.length > 0 ? languages : [{ code: 'default', label: 'Default' }, { code: 'en', label: 'English (EN)' }]),
        [languages],
    );

    const [activeTab, setActiveTab] = useState<'promotional' | 'why_choose'>('promotional');
    const [activeLocale, setActiveLocale] = useState(locales[0]?.code ?? 'default');

    // Promotional Banner form state
    const [promoModuleId, setPromoModuleId] = useState<string>(
        activeModule?.id ? String(activeModule.id) : modules[0]?.id ? String(modules[0].id) : '',
    );
    const [promoKey, setPromoKey] = useState('bottom_section_banner');
    const [promoImage, setPromoImage] = useState<File | null>(null);
    const [promoSaving, setPromoSaving] = useState(false);
    const [deletePromoId, setDeletePromoId] = useState<number | null>(null);

    // Why Choose Us form state
    const [editingWhyId, setEditingWhyId] = useState<number | null>(null);
    const [deleteWhyId, setDeleteWhyId] = useState<number | null>(null);
    const [whyModuleId, setWhyModuleId] = useState<string>(
        activeModule?.id ? String(activeModule.id) : modules[0]?.id ? String(modules[0].id) : '',
    );
    const [whyTitles, setWhyTitles] = useState<Record<string, string>>({});
    const [whyDescs, setWhyDescs] = useState<Record<string, string>>({});
    const [whyImage, setWhyImage] = useState<File | null>(null);
    const [whySaving, setWhySaving] = useState(false);

    const submitPromo = async (e: FormEvent) => {
        e.preventDefault();
        if (!promoImage) {
            toast.error('Image required', 'Select a banner image to upload.');
            return;
        }
        const fd = new FormData();
        if (promoModuleId) fd.append('module_id', promoModuleId);
        fd.append('key', promoKey);
        fd.append('image', promoImage);

        setPromoSaving(true);
        try {
            await axios.post('/admin/promotional-banner/store', fd);
            toast.success('Promotional banner saved');
            setPromoImage(null);
            router.reload();
        } catch (err) {
            toast.error('Save failed', extractAxiosError(err, 'Unable to save promotional banner.'));
        } finally {
            setPromoSaving(false);
        }
    };

    const resetWhyForm = () => {
        setEditingWhyId(null);
        setWhyTitles({});
        setWhyDescs({});
        setWhyImage(null);
    };

    const startEditWhy = (row: WhyChooseRow) => {
        setEditingWhyId(row.id);
        setWhyModuleId(String(row.module_id));
        const tMap: Record<string, string> = {};
        const dMap: Record<string, string> = {};
        locales.forEach((loc, idx) => {
            if (idx === 0 || loc.code === 'default') {
                tMap[loc.code] = row.title;
                dMap[loc.code] = row.short_description ?? '';
            } else {
                tMap[loc.code] = row.translations?.find((t) => t.locale === loc.code && t.key === 'title')?.value ?? '';
                dMap[loc.code] = row.translations?.find((t) => t.locale === loc.code && t.key === 'short_description')?.value ?? '';
            }
        });
        setWhyTitles(tMap);
        setWhyDescs(dMap);
        setWhyImage(null);
    };

    const submitWhy = async (e: FormEvent) => {
        e.preventDefault();
        const primaryCode = locales[0]?.code ?? 'default';
        const defaultTitle = (whyTitles[primaryCode] ?? '').trim();

        if (!defaultTitle) {
            toast.error('Title required', 'Enter a card title.');
            return;
        }
        if (!editingWhyId && !whyImage) {
            toast.error('Icon/Image required', 'Upload an icon or image for this card.');
            return;
        }

        const fd = new FormData();
        if (whyModuleId) fd.append('module_id', whyModuleId);
        fd.append('title', defaultTitle);
        fd.append('short_description', (whyDescs[primaryCode] ?? '').trim());
        locales.forEach((loc) => {
            fd.append('lang[]', loc.code);
            fd.append('title_translations[]', whyTitles[loc.code] ?? (loc.code === primaryCode ? defaultTitle : ''));
            fd.append('short_description_translations[]', whyDescs[loc.code] ?? '');
        });
        if (whyImage) fd.append('image', whyImage);

        setWhySaving(true);
        try {
            if (editingWhyId) {
                await axios.post(`/admin/promotional-banner/why-choose/update/${editingWhyId}`, fd);
                toast.success('Why Choose Us card updated');
            } else {
                await axios.post('/admin/promotional-banner/why-choose/store', fd);
                toast.success('Why Choose Us card created');
            }
            resetWhyForm();
            router.reload();
        } catch (err) {
            toast.error('Save failed', extractAxiosError(err, 'Unable to save card.'));
        } finally {
            setWhySaving(false);
        }
    };

    const promoColumns: ColumnDef<PromotionalBannerRow>[] = [
        {
            id: 'banner',
            header: 'Promotional Slot',
            accessor: (b) => (
                <div className="flex items-center gap-3">
                    {b.value_full_url ? (
                        <img src={b.value_full_url} alt={b.key} className="h-10 w-20 rounded-lg object-cover border border-slate-200 shrink-0" />
                    ) : (
                        <div className="flex h-10 w-20 items-center justify-center rounded-lg bg-slate-100 text-slate-400 shrink-0">
                            <ImageIcon className="h-4 w-4" />
                        </div>
                    )}
                    <div>
                        <p className="font-semibold text-slate-900 capitalize">{b.key.replace(/_/g, ' ')}</p>
                        <p className="text-xs text-slate-500">{b.module?.module_name ?? `Module #${b.module_id}`}</p>
                    </div>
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
                        label={`Toggle promotional banner ${b.key}`}
                        onToggle={async (next) => {
                            await axios.post(`/admin/promotional-banner/update-status/${b.id}`, { status: next ? 1 : 0 });
                            toast.success('Promotional banner status updated');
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
                <button
                    type="button"
                    onClick={() => setDeletePromoId(b.id)}
                    className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                >
                    <Trash2 className="h-3.5 w-3.5" />
                </button>
            ),
        },
    ];

    const whyColumns: ColumnDef<WhyChooseRow>[] = [
        {
            id: 'card',
            header: 'Why Choose Us Card',
            accessor: (w) => (
                <div className="flex items-center gap-3">
                    {w.image_full_url ? (
                        <img src={w.image_full_url} alt={w.title} className="h-10 w-10 rounded-lg object-cover border border-slate-200 shrink-0" />
                    ) : (
                        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-teal-50 text-teal-700 shrink-0">
                            <Award className="h-4 w-4" />
                        </div>
                    )}
                    <div>
                        <p className="font-semibold text-slate-900">{w.title}</p>
                        <p className="max-w-sm truncate text-xs text-slate-500">{w.short_description ?? '—'}</p>
                    </div>
                </div>
            ),
        },
        {
            id: 'module',
            header: 'Module',
            accessor: (w) => <span className="text-xs text-slate-700">{w.module?.module_name ?? `Module #${w.module_id}`}</span>,
        },
        {
            id: 'status',
            header: 'Status',
            accessor: (w) => (
                <StatusToggle
                    checked={Boolean(w.status)}
                    label={`Toggle why choose item ${w.title}`}
                    onToggle={async (next) => {
                        await axios.post(`/admin/promotional-banner/why-choose/update-status/${w.id}`, { status: next ? 1 : 0 });
                        toast.success('Status updated');
                        router.reload();
                    }}
                />
            ),
        },
        {
            id: 'actions',
            header: 'Actions',
            align: 'right',
            accessor: (w) => (
                <div className="inline-flex items-center gap-1.5">
                    <button
                        type="button"
                        onClick={() => startEditWhy(w)}
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                    >
                        <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                        type="button"
                        onClick={() => setDeleteWhyId(w.id)}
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
            <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
                <button
                    type="button"
                    onClick={() => setActiveTab('promotional')}
                    className={`rounded-lg px-4 py-2 text-xs font-semibold ${
                        activeTab === 'promotional'
                            ? 'bg-teal-700 text-white'
                            : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                >
                    Module Promotional Banners
                </button>
                <button
                    type="button"
                    onClick={() => setActiveTab('why_choose')}
                    className={`rounded-lg px-4 py-2 text-xs font-semibold ${
                        activeTab === 'why_choose'
                            ? 'bg-teal-700 text-white'
                            : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                >
                    Why Choose Us Items
                </button>
            </div>

            {activeTab === 'promotional' ? (
                <div className="space-y-5">
                    <form onSubmit={submitPromo} className="space-y-4">
                        <FormSection
                            title="Upload Module Promotional Banner"
                            description="Configure section-specific promotional imagery per business module."
                            columns={3}
                        >
                            <FormField name="promo_module_id" label="Module" required>
                                <select
                                    id="promo_module_id"
                                    value={promoModuleId}
                                    onChange={(e) => setPromoModuleId(e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                >
                                    {modules.map((m) => (
                                        <option key={m.id} value={m.id}>
                                            {m.module_name}
                                        </option>
                                    ))}
                                </select>
                            </FormField>

                            <FormField name="promo_key" label="Banner Slot Key" required>
                                <select
                                    id="promo_key"
                                    value={promoKey}
                                    onChange={(e) => setPromoKey(e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                >
                                    {BANNER_KEYS.map((k) => (
                                        <option key={k.value} value={k.value}>
                                            {k.label}
                                        </option>
                                    ))}
                                </select>
                            </FormField>

                            <FormField name="promo_image" label="Banner Image" required>
                                <input
                                    id="promo_image"
                                    type="file"
                                    accept="image/*"
                                    onChange={(e) => setPromoImage(e.target.files?.[0] ?? null)}
                                    className="block w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-1.5 file:text-xs file:font-semibold"
                                />
                            </FormField>
                        </FormSection>

                        <div className="flex justify-end">
                            <button
                                type="submit"
                                disabled={promoSaving}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-5 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                            >
                                <Plus className="h-4 w-4" />
                                {promoSaving ? 'Saving...' : 'Save Promotional Banner'}
                            </button>
                        </div>
                    </form>

                    <DataTable
                        columns={promoColumns}
                        data={promotionalBanners}
                        emptyState={{
                            icon: <ImageIcon className="h-8 w-8" />,
                            title: 'No module promotional banners',
                            description: 'Upload a section banner for the active business module above.',
                        }}
                    />
                </div>
            ) : (
                <div className="space-y-5">
                    <form onSubmit={submitWhy} className="space-y-4">
                        <FormSection
                            title={editingWhyId ? 'Edit Why Choose Us Card' : 'Add Why Choose Us Card'}
                            description="Highlight key trust signals and service guarantees on the module landing view."
                            columns={2}
                        >
                            <div className="md:col-span-2">
                                <MultiLangTabs locales={locales} activeLocale={activeLocale} onLocaleChange={setActiveLocale}>
                                    {(loc) => (
                                        <div className="grid gap-4 md:grid-cols-2">
                                            <FormField name={`why_title_${loc.code}`} label={`Title (${loc.label})`} required={loc.code === locales[0]?.code}>
                                                <input
                                                    id={`why_title_${loc.code}`}
                                                    type="text"
                                                    value={whyTitles[loc.code] ?? ''}
                                                    onChange={(e) => setWhyTitles((prev) => ({ ...prev, [loc.code]: e.target.value }))}
                                                    placeholder="e.g. 30-Min Islandwide Express"
                                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                                />
                                            </FormField>
                                            <FormField name={`why_desc_${loc.code}`} label={`Short Description (${loc.label})`}>
                                                <input
                                                    id={`why_desc_${loc.code}`}
                                                    type="text"
                                                    value={whyDescs[loc.code] ?? ''}
                                                    onChange={(e) => setWhyDescs((prev) => ({ ...prev, [loc.code]: e.target.value }))}
                                                    placeholder="Cold-chain packed & delivered on time"
                                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                                />
                                            </FormField>
                                        </div>
                                    )}
                                </MultiLangTabs>
                            </div>

                            <FormField name="why_module_id" label="Module" required>
                                <select
                                    id="why_module_id"
                                    value={whyModuleId}
                                    onChange={(e) => setWhyModuleId(e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                >
                                    {modules.map((m) => (
                                        <option key={m.id} value={m.id}>
                                            {m.module_name}
                                        </option>
                                    ))}
                                </select>
                            </FormField>

                            <FormField name="why_image" label="Card Icon / Image" required={!editingWhyId}>
                                <input
                                    id="why_image"
                                    type="file"
                                    accept="image/*"
                                    onChange={(e) => setWhyImage(e.target.files?.[0] ?? null)}
                                    className="block w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-1.5 file:text-xs file:font-semibold"
                                />
                            </FormField>
                        </FormSection>

                        <div className="flex justify-end gap-2">
                            {editingWhyId && (
                                <button
                                    type="button"
                                    onClick={resetWhyForm}
                                    className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700"
                                >
                                    Cancel
                                </button>
                            )}
                            <button
                                type="submit"
                                disabled={whySaving}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-5 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                            >
                                <Plus className="h-4 w-4" />
                                {whySaving ? 'Saving...' : editingWhyId ? 'Update Card' : 'Add Card'}
                            </button>
                        </div>
                    </form>

                    <DataTable
                        columns={whyColumns}
                        data={whyChooseItems}
                        emptyState={{
                            icon: <Award className="h-8 w-8" />,
                            title: 'No Why Choose Us items',
                            description: 'Add trust highlights and value propositions for your storefront.',
                        }}
                    />
                </div>
            )}

            <ConfirmModal
                open={deletePromoId !== null}
                onOpenChange={(o) => !o && setDeletePromoId(null)}
                title="Delete Promotional Banner"
                description="Remove this module promotional banner?"
                confirmLabel="Delete"
                tone="danger"
                onConfirm={async () => {
                    if (deletePromoId) {
                        router.delete(`/admin/promotional-banner/delete/${deletePromoId}`, {
                            onSuccess: () => toast.success('Promotional banner deleted'),
                        });
                    }
                }}
            />

            <ConfirmModal
                open={deleteWhyId !== null}
                onOpenChange={(o) => !o && setDeleteWhyId(null)}
                title="Delete Why Choose Us Card"
                description="Remove this Why Choose Us highlight card?"
                confirmLabel="Delete"
                tone="danger"
                onConfirm={async () => {
                    if (deleteWhyId) {
                        router.delete(`/admin/promotional-banner/why-choose/delete/${deleteWhyId}`, {
                            onSuccess: () => toast.success('Card deleted'),
                        });
                    }
                }}
            />
        </div>
    );
}

export default function OtherBanners(props: OtherBannersProps) {
    return (
        <AdminShell
            title="Promotional Banners & Highlights"
            subtitle="Configure module-specific section banners and Why Choose Us highlight cards."
        >
            <Head title="Promotional Banners" />
            <OtherBannersContent {...props} />
        </AdminShell>
    );
}
