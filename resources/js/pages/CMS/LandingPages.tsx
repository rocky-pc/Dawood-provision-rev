import { Head, router, usePage } from '@inertiajs/react';
import axios from 'axios';
import {
    Award,
    Globe,
    HelpCircle,
    Image as ImageIcon,
    Layers,
    Loader2,
    MessageSquareQuote,
    MonitorSmartphone,
    Pencil,
    Plus,
    Save,
    Sparkles,
    Trash2,
} from 'lucide-react';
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

type SurfaceKey = 'admin' | 'react' | 'flutter';
type SectionKey = 'hero' | 'banners' | 'features' | 'criteria' | 'testimonials' | 'faqs';

interface LandingItemRow {
    id: number;
    title?: string;
    name?: string;
    sub_title?: string;
    description?: string;
    designation?: string;
    review?: string;
    question?: string;
    answer?: string;
    image?: string | null;
    image_full_url?: string | null;
    status: boolean | number;
    translations?: Array<{ locale: string; key: string; value: string }>;
}

interface LandingPagesProps {
    activeSurface?: SurfaceKey;
    activeTab?: string;
    landing_page_status?: boolean | number;
    landing_integration_type?: 'default' | 'url' | 'file' | string;
    landing_page_links?: {
        app_url_android?: string;
        app_url_ios?: string;
        web_app_url?: string;
    };
    settings?: Record<string, Record<string, string>>;
    fixedData?: Record<string, string | null>;
    promotionalBanners?: LandingItemRow[];
    reactBanners?: LandingItemRow[];
    features?: LandingItemRow[];
    criteria?: LandingItemRow[];
    specialCriterias?: LandingItemRow[];
    flutterCriterias?: LandingItemRow[];
    testimonials?: LandingItemRow[];
    reactTestimonials?: LandingItemRow[];
    faqs?: LandingItemRow[];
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

export default function LandingPages({
    activeSurface,
    activeTab = 'admin',
    landing_page_status = true,
    landing_integration_type = 'default',
    landing_page_links,
    settings,
    fixedData = {},
    promotionalBanners = [],
    reactBanners = [],
    features = [],
    criteria = [],
    specialCriterias = [],
    flutterCriterias = [],
    testimonials = [],
    reactTestimonials = [],
    faqs = [],
}: LandingPagesProps) {
    const page = usePage<SharedPageProps>();
    const toast = useToast();
    const { languages } = page.props;

    const locales: LanguageOption[] = useMemo(
        () =>
            languages && languages.length > 0
                ? languages
                : [
                      { code: 'default', label: 'Default' },
                      { code: 'en', label: 'English (EN)' },
                  ],
        [languages],
    );

    const resolvedInitialSurface: SurfaceKey =
        activeSurface ?? (activeTab === 'react' || activeTab === 'flutter' ? activeTab : 'admin');
    const [surface, setSurface] = useState<SurfaceKey>(resolvedInitialSurface);
    const [section, setSection] = useState<SectionKey>('hero');
    const [activeLocale, setActiveLocale] = useState<string>(locales[0]?.code ?? 'default');

    const activeSurfaceSettings =
        surface === 'react'
            ? settings?.react_landing_page ?? {}
            : surface === 'flutter'
              ? settings?.flutter_landing_page ?? {}
              : settings?.admin_landing_page ?? {};

    // Global landing settings
    const [landingEnabled, setLandingEnabled] = useState(Boolean(Number(landing_page_status)));
    const [integrationType, setIntegrationType] = useState(String(landing_integration_type || 'default'));
    const [customUrl, setCustomUrl] = useState(landing_page_links?.web_app_url ?? '');
    const [androidUrl, setAndroidUrl] = useState(landing_page_links?.app_url_android ?? '');
    const [iosUrl, setIosUrl] = useState(landing_page_links?.app_url_ios ?? '');
    const [savingGlobal, setSavingGlobal] = useState(false);

    // Hero / Fixed copy per locale
    const [heroTitles, setHeroTitles] = useState<Record<string, string>>({
        [locales[0]?.code ?? 'default']:
            activeSurfaceSettings.header_title ??
            fixedData.header_title ??
            'Dawood Provision — Fresh Groceries & Daily Essentials Across Singapore',
    });
    const [heroSubtitles, setHeroSubtitles] = useState<Record<string, string>>({
        [locales[0]?.code ?? 'default']:
            activeSurfaceSettings.header_sub_title ??
            fixedData.header_sub_title ??
            'Order fresh produce, halal meats, pharmacy items, and express parcels delivered islandwide.',
    });
    const [heroCta, setHeroCta] = useState(
        activeSurfaceSettings.header_button_title ?? fixedData.header_button_title ?? 'Start Shopping',
    );
    const [heroImageFile, setHeroImageFile] = useState<File | null>(null);
    const [savingHero, setSavingHero] = useState(false);

    // Reusable Item Form (Promotional Banners / Features / Criteria / Testimonials / FAQs)
    const [editingId, setEditingId] = useState<number | null>(null);
    const [itemTitle, setItemTitle] = useState<Record<string, string>>({});
    const [itemDesc, setItemDesc] = useState<Record<string, string>>({});
    const [itemExtra, setItemExtra] = useState(''); // designation for testimonials or URL
    const [itemImage, setItemImage] = useState<File | null>(null);
    const [savingItem, setSavingItem] = useState(false);
    const [deleteTarget, setDeleteTarget] = useState<{ id: number; type: SectionKey } | null>(null);

    const handleSurfaceSwitch = (next: SurfaceKey) => {
        setSurface(next);
        setEditingId(null);
        setItemTitle({});
        setItemDesc({});
        setItemExtra('');
        setItemImage(null);
    };

    const resetItemForm = () => {
        setEditingId(null);
        setItemTitle({});
        setItemDesc({});
        setItemExtra('');
        setItemImage(null);
    };

    const resolveBackendSection = (s: SurfaceKey, sec: SectionKey): string => {
        if (sec === 'banners') return s === 'react' ? 'react_banner' : 'promotional_banner';
        if (sec === 'features') return 'feature';
        if (sec === 'criteria') return s === 'flutter' ? 'flutter_criteria' : 'special_criteria';
        if (sec === 'testimonials') return s === 'react' ? 'react_testimonial' : 'testimonial';
        if (sec === 'faqs') return 'faq';
        return 'settings';
    };

    const saveGlobalSetup = async (e: FormEvent) => {
        e.preventDefault();
        setSavingGlobal(true);
        try {
            await axios.post('/admin/landing-page/update', {
                section: 'settings',
                type: `${surface}_landing_page`,
                settings: {
                    landing_page_status: landingEnabled ? '1' : '0',
                    landing_integration_type: integrationType,
                    web_app_url: customUrl,
                    app_url_android: androidUrl,
                    app_url_ios: iosUrl,
                },
            });
            toast.success('Landing configuration saved');
            router.reload();
        } catch (err) {
            toast.error('Save failed', extractAxiosError(err, 'Unable to update landing setup.'));
        } finally {
            setSavingGlobal(false);
        }
    };

    const saveHeroSection = async (e: FormEvent) => {
        e.preventDefault();
        const primary = locales[0]?.code ?? 'default';
        if (!(heroTitles[primary] ?? '').trim()) {
            toast.error('Hero title required');
            return;
        }
        setSavingHero(true);
        try {
            const fd = new FormData();
            fd.append('section', 'settings');
            fd.append('type', `${surface}_landing_page`);
            fd.append('settings[header_title]', heroTitles[primary] ?? '');
            fd.append('settings[header_sub_title]', heroSubtitles[primary] ?? '');
            fd.append('settings[header_button_title]', heroCta);
            if (heroImageFile) {
                fd.append('key', 'header_banner');
                fd.append('image', heroImageFile);
            }

            await axios.post('/admin/landing-page/update', fd, {
                headers: { 'Content-Type': 'multipart/form-data' },
            });
            toast.success(`${surface.toUpperCase()} landing hero updated`);
            router.reload();
        } catch (err) {
            toast.error('Save failed', extractAxiosError(err, 'Unable to update hero section.'));
        } finally {
            setSavingHero(false);
        }
    };

    const saveSectionItem = async (e: FormEvent) => {
        e.preventDefault();
        const primary = locales[0]?.code ?? 'default';
        if (!(itemTitle[primary] ?? '').trim()) {
            toast.error('Title / Question required', 'Please provide a value in the default locale.');
            return;
        }
        setSavingItem(true);
        try {
            const fd = new FormData();
            fd.append('section', resolveBackendSection(surface, section));
            fd.append('action', 'save');
            if (editingId) fd.append('id', String(editingId));

            if (section === 'faqs') {
                fd.append('question', itemTitle[primary] ?? '');
                fd.append('answer', itemDesc[primary] ?? '');
            } else if (section === 'testimonials') {
                fd.append('name', itemTitle[primary] ?? '');
                fd.append('designation', itemExtra);
                fd.append('review', itemDesc[primary] ?? '');
            } else {
                fd.append('title', itemTitle[primary] ?? '');
                fd.append('sub_title', itemDesc[primary] ?? '');
                fd.append('description', itemDesc[primary] ?? '');
            }
            if (itemImage) fd.append('image', itemImage);

            await axios.post('/admin/landing-page/update', fd, {
                headers: { 'Content-Type': 'multipart/form-data' },
            });
            toast.success(editingId ? 'Entry updated' : 'Entry added');
            resetItemForm();
            router.reload();
        } catch (err) {
            toast.error('Action failed', extractAxiosError(err, 'Unable to save landing section item.'));
        } finally {
            setSavingItem(false);
        }
    };

    const startEditItem = (row: LandingItemRow) => {
        setEditingId(row.id);
        const tMap: Record<string, string> = {};
        const dMap: Record<string, string> = {};
        locales.forEach((loc, idx) => {
            if (idx === 0 || loc.code === 'default') {
                tMap[loc.code] = row.title ?? row.name ?? row.question ?? '';
                dMap[loc.code] = row.sub_title ?? row.description ?? row.review ?? row.answer ?? '';
            } else {
                tMap[loc.code] =
                    row.translations?.find((t) => t.locale === loc.code && ['title', 'name', 'question'].includes(t.key))
                        ?.value ?? '';
                dMap[loc.code] =
                    row.translations?.find(
                        (t) => t.locale === loc.code && ['sub_title', 'description', 'review', 'answer'].includes(t.key),
                    )?.value ?? '';
            }
        });
        setItemTitle(tMap);
        setItemDesc(dMap);
        setItemExtra(row.designation ?? '');
        setItemImage(null);
    };

    const toggleItemStatus = async (row: LandingItemRow, _next: boolean) => {
        await axios.post('/admin/landing-page/update', {
            section: resolveBackendSection(surface, section),
            action: 'toggle',
            id: row.id,
        });
        toast.success('Status updated');
        router.reload();
    };

    const confirmDeleteItem = async () => {
        if (!deleteTarget) return;
        const { id, type } = deleteTarget;
        await axios.post('/admin/landing-page/update', {
            section: resolveBackendSection(surface, type),
            action: 'delete',
            id,
        });
        toast.success('Entry deleted');
        setDeleteTarget(null);
        router.reload();
    };

    const activeRows: LandingItemRow[] = useMemo(() => {
        switch (section) {
            case 'banners':
                return surface === 'react' ? reactBanners : promotionalBanners;
            case 'features':
                return features;
            case 'criteria':
                return surface === 'flutter' ? flutterCriterias : specialCriterias.length > 0 ? specialCriterias : criteria;
            case 'testimonials':
                return surface === 'react' ? reactTestimonials : testimonials;
            case 'faqs':
                return faqs;
            default:
                return [];
        }
    }, [section, surface, promotionalBanners, reactBanners, features, criteria, specialCriterias, flutterCriterias, testimonials, reactTestimonials, faqs]);

    const itemColumns: ColumnDef<LandingItemRow>[] = [
        {
            id: 'title',
            header: section === 'faqs' ? 'Question' : section === 'testimonials' ? 'Reviewer' : 'Title',
            accessor: (row) => (
                <div className="flex items-center gap-3">
                    {(row.image_full_url || row.image) && (
                        <img
                            src={row.image_full_url ?? row.image ?? ''}
                            alt=""
                            className="h-9 w-9 rounded-lg object-cover border border-slate-200 bg-slate-50"
                        />
                    )}
                    <div>
                        <p className="font-semibold text-slate-900">{row.title ?? row.name ?? row.question ?? `#${row.id}`}</p>
                        {row.designation && <p className="text-xs text-slate-500">{row.designation}</p>}
                    </div>
                </div>
            ),
        },
        {
            id: 'description',
            header: section === 'faqs' ? 'Answer' : section === 'testimonials' ? 'Review' : 'Subtitle / Copy',
            accessor: (row) => (
                <p className="text-xs text-slate-600 line-clamp-2 max-w-md">
                    {row.sub_title ?? row.description ?? row.review ?? row.answer ?? '—'}
                </p>
            ),
        },
        {
            id: 'status',
            header: 'Active',
            align: 'center',
            accessor: (row) => (
                <div className="flex justify-center">
                    <StatusToggle
                        checked={Boolean(Number(row.status))}
                        label={`Toggle item ${row.id}`}
                        onToggle={(next) => toggleItemStatus(row, next)}
                    />
                </div>
            ),
        },
        {
            id: 'actions',
            header: 'Actions',
            align: 'right',
            accessor: (row) => (
                <div className="inline-flex items-center gap-1.5">
                    <button
                        type="button"
                        onClick={() => startEditItem(row)}
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                        title="Edit"
                    >
                        <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                        type="button"
                        onClick={() => setDeleteTarget({ id: row.id, type: section })}
                        className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                        title="Delete"
                    >
                        <Trash2 className="h-3.5 w-3.5" />
                    </button>
                </div>
            ),
        },
    ];

    const surfaces: Array<{ key: SurfaceKey; label: string; icon: typeof Globe; desc: string }> = [
        { key: 'admin', label: 'Admin Landing Page', icon: Globe, desc: 'Built-in Blade/Web storefront landing view' },
        { key: 'react', label: 'React Web Landing', icon: Sparkles, desc: 'Customer React web storefront CMS & FAQs' },
        {
            key: 'flutter',
            label: 'Flutter App Landing',
            icon: MonitorSmartphone,
            desc: 'Mobile web & download showcase sections',
        },
    ];

    const sections: Array<{ key: SectionKey; label: string; icon: typeof Layers }> = [
        { key: 'hero', label: 'Hero & Fixed Copy', icon: Layers },
        { key: 'banners', label: 'Promotional Banners', icon: ImageIcon },
        { key: 'features', label: 'Features List', icon: Sparkles },
        { key: 'criteria', label: 'Why Choose Us / Criteria', icon: Award },
        { key: 'testimonials', label: 'Testimonials', icon: MessageSquareQuote },
        { key: 'faqs', label: 'FAQs', icon: HelpCircle },
    ];

    return (
        <AdminShell
            title="Landing Pages CMS"
            subtitle="Configure Dawood Provision Admin, React Web, and Flutter landing sections, features, criteria, and testimonials."
            actions={
                <StatusBadge
                    status={landingEnabled ? 'approved' : 'denied'}
                    label={landingEnabled ? 'Landing Active' : 'Landing Disabled'}
                />
            }
        >
            <Head title="Landing Pages CMS" />

            <div className="space-y-5">
                {/* Global Landing Setup Bar */}
                <form onSubmit={saveGlobalSetup}>
                    <FormSection
                        title="Landing Page Routing & App Store Links"
                        description="Control whether Dawood Provision uses the built-in landing page or redirects to your custom React storefront URL."
                        columns={3}
                    >
                        <FormField name="landing_page_status" label="Enable Public Landing Page">
                            <div className="flex items-center gap-3 pt-1.5">
                                <StatusToggle
                                    checked={landingEnabled}
                                    label="Toggle landing page visibility"
                                    onToggle={async (next) => setLandingEnabled(next)}
                                />
                                <span className="text-xs text-slate-600">
                                    {landingEnabled ? 'Visible on root domain' : 'Redirects straight to web app'}
                                </span>
                            </div>
                        </FormField>

                        <FormField name="landing_integration_type" label="Landing Mode">
                            <select
                                id="landing_integration_type"
                                value={integrationType}
                                onChange={(e) => setIntegrationType(e.target.value)}
                                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                            >
                                <option value="default">Default Dawood Provision CMS</option>
                                <option value="url">Custom External URL</option>
                                <option value="file">Uploaded Custom HTML</option>
                            </select>
                        </FormField>

                        <FormField name="web_app_url" label="Customer Storefront / Custom URL">
                            <input
                                id="web_app_url"
                                type="url"
                                value={customUrl}
                                onChange={(e) => setCustomUrl(e.target.value)}
                                placeholder="https://dawoodprovision.sg"
                                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                            />
                        </FormField>

                        <FormField name="app_url_android" label="Google Play Store Link">
                            <input
                                id="app_url_android"
                                type="url"
                                value={androidUrl}
                                onChange={(e) => setAndroidUrl(e.target.value)}
                                placeholder="https://play.google.com/store/apps/details?id=sg.dawoodprovision"
                                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                            />
                        </FormField>

                        <FormField name="app_url_ios" label="Apple App Store Link">
                            <input
                                id="app_url_ios"
                                type="url"
                                value={iosUrl}
                                onChange={(e) => setIosUrl(e.target.value)}
                                placeholder="https://apps.apple.com/sg/app/dawood-provision"
                                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                            />
                        </FormField>

                        <div className="flex items-end">
                            <button
                                type="submit"
                                disabled={savingGlobal}
                                className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                            >
                                {savingGlobal ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                                Save Landing Routing
                            </button>
                        </div>
                    </FormSection>
                </form>

                {/* Surface Tabs */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    {surfaces.map((s) => {
                        const Icon = s.icon;
                        const active = surface === s.key;
                        return (
                            <button
                                key={s.key}
                                type="button"
                                onClick={() => handleSurfaceSwitch(s.key)}
                                className={`flex items-start gap-3 rounded-xl border p-4 text-left transition-all ${
                                    active
                                        ? 'border-teal-700 bg-teal-50/50 ring-1 ring-teal-700/20'
                                        : 'border-slate-200 bg-white hover:border-slate-300'
                                }`}
                            >
                                <div
                                    className={`rounded-lg p-2 ${
                                        active ? 'bg-teal-700 text-white' : 'bg-slate-100 text-slate-600'
                                    }`}
                                >
                                    <Icon className="h-4 w-4" />
                                </div>
                                <div>
                                    <p className="text-sm font-semibold text-slate-900">{s.label}</p>
                                    <p className="text-xs text-slate-500 mt-0.5">{s.desc}</p>
                                </div>
                            </button>
                        );
                    })}
                </div>

                {/* Section Sub-Tabs */}
                <div className="flex flex-wrap gap-1.5 border-b border-slate-200 pb-3">
                    {sections.map((sec) => {
                        const Icon = sec.icon;
                        const isActive = section === sec.key;
                        return (
                            <button
                                key={sec.key}
                                type="button"
                                onClick={() => {
                                    setSection(sec.key);
                                    resetItemForm();
                                }}
                                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                                    isActive
                                        ? 'bg-teal-700 text-white'
                                        : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                                }`}
                            >
                                <Icon className="h-3.5 w-3.5" />
                                {sec.label}
                            </button>
                        );
                    })}
                </div>

                {/* Section Content */}
                {section === 'hero' ? (
                    <form onSubmit={saveHeroSection}>
                        <FormSection
                            title={`${surface.toUpperCase()} Landing Hero & Fixed Copy`}
                            description="Edit headline, subtitle, CTA button, and hero banner image for Dawood Provision."
                            columns={1}
                        >
                            <MultiLangTabs
                                locales={locales}
                                activeLocale={activeLocale}
                                onLocaleChange={setActiveLocale}
                            >
                                {(loc) => (
                                    <div className="grid grid-cols-1 gap-4">
                                        <FormField
                                            name={`hero_title_${loc.code}`}
                                            label={`Hero Headline (${loc.label})`}
                                            required={loc.code === locales[0]?.code}
                                        >
                                            <input
                                                id={`hero_title_${loc.code}`}
                                                type="text"
                                                value={heroTitles[loc.code] ?? ''}
                                                onChange={(e) =>
                                                    setHeroTitles((p) => ({ ...p, [loc.code]: e.target.value }))
                                                }
                                                placeholder="Dawood Provision — Singapore Fresh Grocery & Delivery"
                                                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                                            />
                                        </FormField>

                                        <FormField
                                            name={`hero_sub_${loc.code}`}
                                            label={`Hero Subtitle (${loc.label})`}
                                        >
                                            <textarea
                                                id={`hero_sub_${loc.code}`}
                                                rows={3}
                                                value={heroSubtitles[loc.code] ?? ''}
                                                onChange={(e) =>
                                                    setHeroSubtitles((p) => ({ ...p, [loc.code]: e.target.value }))
                                                }
                                                placeholder="Order groceries, halal pantry staples, and daily essentials across Singapore..."
                                                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                                            />
                                        </FormField>
                                    </div>
                                )}
                            </MultiLangTabs>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <FormField name="hero_cta" label="Primary CTA Button Label">
                                    <input
                                        id="hero_cta"
                                        type="text"
                                        value={heroCta}
                                        onChange={(e) => setHeroCta(e.target.value)}
                                        placeholder="Explore Dawood Provision"
                                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                                    />
                                </FormField>
                                <FormField name="hero_banner" label="Hero Banner Image">
                                    <input
                                        id="hero_banner"
                                        type="file"
                                        accept="image/*"
                                        onChange={(e) => setHeroImageFile(e.target.files?.[0] ?? null)}
                                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm file:mr-3 file:rounded-md file:border-0 file:bg-teal-50 file:px-3 file:py-1 file:text-xs file:font-semibold file:text-teal-800"
                                    />
                                </FormField>
                            </div>

                            <div className="flex justify-end pt-2">
                                <button
                                    type="submit"
                                    disabled={savingHero}
                                    className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                                >
                                    {savingHero ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                                    Save Hero Section
                                </button>
                            </div>
                        </FormSection>
                    </form>
                ) : (
                    <div className="space-y-5">
                        <form onSubmit={saveSectionItem}>
                            <FormSection
                                title={`${editingId ? 'Edit' : 'Add'} ${sections.find((s) => s.key === section)?.label}`}
                                description={`Manage items for the ${surface.toUpperCase()} landing page.`}
                                columns={1}
                            >
                                <MultiLangTabs
                                    locales={locales}
                                    activeLocale={activeLocale}
                                    onLocaleChange={setActiveLocale}
                                >
                                    {(loc) => (
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                            <FormField
                                                name={`item_title_${loc.code}`}
                                                label={
                                                    section === 'faqs'
                                                        ? `Question (${loc.label})`
                                                        : section === 'testimonials'
                                                          ? `Reviewer Name (${loc.label})`
                                                          : `Title (${loc.label})`
                                                }
                                                required={loc.code === locales[0]?.code}
                                            >
                                                <input
                                                    id={`item_title_${loc.code}`}
                                                    type="text"
                                                    value={itemTitle[loc.code] ?? ''}
                                                    onChange={(e) =>
                                                        setItemTitle((p) => ({ ...p, [loc.code]: e.target.value }))
                                                    }
                                                    placeholder="Enter Dawood Provision copy..."
                                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                                                />
                                            </FormField>

                                            <FormField
                                                name={`item_desc_${loc.code}`}
                                                label={
                                                    section === 'faqs'
                                                        ? `Answer (${loc.label})`
                                                        : section === 'testimonials'
                                                          ? `Quote / Review (${loc.label})`
                                                          : `Description / Subtitle (${loc.label})`
                                                }
                                            >
                                                <input
                                                    id={`item_desc_${loc.code}`}
                                                    type="text"
                                                    value={itemDesc[loc.code] ?? ''}
                                                    onChange={(e) =>
                                                        setItemDesc((p) => ({ ...p, [loc.code]: e.target.value }))
                                                    }
                                                    placeholder="Short supporting copy..."
                                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                                                />
                                            </FormField>
                                        </div>
                                    )}
                                </MultiLangTabs>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    {section === 'testimonials' && (
                                        <FormField name="designation" label="Customer / Partner Role">
                                            <input
                                                id="designation"
                                                type="text"
                                                value={itemExtra}
                                                onChange={(e) => setItemExtra(e.target.value)}
                                                placeholder="e.g. Verified Customer, Potong Pasir"
                                                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                                            />
                                        </FormField>
                                    )}
                                    {section !== 'faqs' && (
                                        <FormField name="item_image" label="Section Image / Icon">
                                            <input
                                                id="item_image"
                                                type="file"
                                                accept="image/*"
                                                onChange={(e) => setItemImage(e.target.files?.[0] ?? null)}
                                                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm file:mr-3 file:rounded-md file:border-0 file:bg-teal-50 file:px-3 file:py-1 file:text-xs file:font-semibold file:text-teal-800"
                                            />
                                        </FormField>
                                    )}
                                </div>

                                <div className="flex items-center justify-end gap-2">
                                    {editingId && (
                                        <button
                                            type="button"
                                            onClick={resetItemForm}
                                            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                                        >
                                            Cancel Edit
                                        </button>
                                    )}
                                    <button
                                        type="submit"
                                        disabled={savingItem}
                                        className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                                    >
                                        {savingItem ? (
                                            <Loader2 className="h-4 w-4 animate-spin" />
                                        ) : editingId ? (
                                            <Save className="h-4 w-4" />
                                        ) : (
                                            <Plus className="h-4 w-4" />
                                        )}
                                        {editingId ? 'Update Entry' : 'Add Entry'}
                                    </button>
                                </div>
                            </FormSection>
                        </form>

                        <DataTable
                            columns={itemColumns}
                            data={activeRows}
                            emptyState={{
                                icon: <Layers className="h-8 w-8" />,
                                title: 'No landing entries yet',
                                description: `Add your first entry above for Dawood Provision ${surface.toUpperCase()} landing.`,
                            }}
                        />
                    </div>
                )}
            </div>

            <ConfirmModal
                open={deleteTarget !== null}
                onOpenChange={(open) => !open && setDeleteTarget(null)}
                title="Delete Landing Entry"
                description="This removes the selected item from the public landing page immediately."
                confirmLabel="Delete"
                tone="danger"
                onConfirm={confirmDeleteItem}
            />
        </AdminShell>
    );
}
