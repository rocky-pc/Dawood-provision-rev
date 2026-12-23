import { Head, router, usePage } from '@inertiajs/react';
import axios from 'axios';
import { Eye, FileText, Loader2, Save, Scale, ShieldCheck } from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { FormField, FormSection } from '@/components/ui/FormSection';
import { MultiLangTabs } from '@/components/ui/MultiLangTabs';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { StatusToggle } from '@/components/ui/StatusToggle';
import { useToast } from '@/components/ui/ToastProvider';
import { AdminShell } from '@/layouts/AdminShell';
import type { LanguageOption, SharedPageProps } from '@/types';

type LegalPageSlug =
    | 'terms-and-conditions'
    | 'privacy-policy'
    | 'about-us'
    | 'refund'
    | 'cancelation'
    | 'shipping-policy';

interface LegalPagePayload {
    value?: string | null;
    status?: boolean | number;
    translations?: Array<{ locale: string; key: string; value: string }>;
}

interface LegalPagesProps {
    activeTab?: string;
    active_page?: string;
    pages?: Record<string, LegalPagePayload | string | undefined>;
    terms_and_conditions?: LegalPagePayload | string;
    privacy_policy?: LegalPagePayload | string;
    about_us?: LegalPagePayload | string;
    refund_policy?: LegalPagePayload | string;
    cancellation_policy?: LegalPagePayload | string;
    shipping_policy?: LegalPagePayload | string;
    refund_policy_status?: boolean | number;
    cancellation_policy_status?: boolean | number;
    shipping_policy_status?: boolean | number;
}

interface LegalPageMeta {
    slug: LegalPageSlug;
    dataKey: string;
    label: string;
    description: string;
    hasStatusToggle: boolean;
    statusUrlPrefix?: string;
}

const LEGAL_PAGES: LegalPageMeta[] = [
    {
        slug: 'terms-and-conditions',
        dataKey: 'terms_and_conditions',
        label: 'Terms & Conditions',
        description: 'Governing rules for Dawood Provision marketplace buyers, stores, and platform usage.',
        hasStatusToggle: false,
    },
    {
        slug: 'privacy-policy',
        dataKey: 'privacy_policy',
        label: 'Privacy Policy',
        description: 'PDPA-compliant personal data collection, cookie usage, and customer consent terms.',
        hasStatusToggle: false,
    },
    {
        slug: 'about-us',
        dataKey: 'about_us',
        label: 'About Us',
        description: 'Company story, Singapore grocery & provision heritage, and service overview.',
        hasStatusToggle: false,
    },
    {
        slug: 'refund',
        dataKey: 'refund_policy',
        label: 'Refund Policy',
        description: 'Eligibility windows, damaged/perishable item claims, and wallet/card refund timelines.',
        hasStatusToggle: true,
        statusUrlPrefix: '/admin/business-settings/pages/refund-policy',
    },
    {
        slug: 'cancelation',
        dataKey: 'cancellation_policy',
        label: 'Cancellation Policy',
        description: 'Pre-dispatch and post-handover order cancellation terms and fee applicability.',
        hasStatusToggle: true,
        statusUrlPrefix: '/admin/business-settings/pages/cancellation-policy',
    },
    {
        slug: 'shipping-policy',
        dataKey: 'shipping_policy',
        label: 'Shipping & Delivery Policy',
        description: 'Singapore islandwide delivery zones, express/saver tiers, and cold-chain handling.',
        hasStatusToggle: true,
        statusUrlPrefix: '/admin/business-settings/pages/shipping-policy',
    },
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

function normalizePayload(raw: LegalPagePayload | string | undefined, statusOverride?: boolean | number): LegalPagePayload {
    if (!raw) {
        return { value: '', status: statusOverride !== undefined ? Boolean(Number(statusOverride)) : true, translations: [] };
    }
    if (typeof raw === 'string') {
        return { value: raw, status: statusOverride !== undefined ? Boolean(Number(statusOverride)) : true, translations: [] };
    }
    return {
        value: raw.value ?? '',
        status: statusOverride !== undefined ? Boolean(Number(statusOverride)) : Boolean(Number(raw.status ?? 1)),
        translations: raw.translations ?? [],
    };
}

export default function LegalPages(props: LegalPagesProps) {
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

    const initialSlug = useMemo<LegalPageSlug>(() => {
        const candidate = props.activeTab ?? props.active_page;
        const foundByProp = LEGAL_PAGES.find((p) => p.slug === candidate || p.dataKey === candidate);
        if (foundByProp) return foundByProp.slug;
        const foundByUrl = LEGAL_PAGES.find((p) => page.url.includes(p.slug));
        return foundByUrl?.slug ?? 'terms-and-conditions';
    }, [props.activeTab, props.active_page, page.url]);

    const [activeSlug, setActiveSlug] = useState<LegalPageSlug>(initialSlug);
    const [activeLocale, setActiveLocale] = useState<string>(locales[0]?.code ?? 'default');
    const [previewMode, setPreviewMode] = useState(false);
    const [saving, setSaving] = useState(false);

    const pageDataMap = useMemo<Record<LegalPageSlug, LegalPagePayload>>(() => {
        const pagesObj = props.pages ?? {};
        const refundStatus = (pagesObj.refund_policy_status as boolean | number | undefined) ?? props.refund_policy_status;
        const cancelStatus =
            (pagesObj.cancellation_policy_status as boolean | number | undefined) ?? props.cancellation_policy_status;
        const shipStatus =
            (pagesObj.shipping_policy_status as boolean | number | undefined) ?? props.shipping_policy_status;
        return {
            'terms-and-conditions': normalizePayload(pagesObj['terms-and-conditions'] ?? pagesObj.terms_and_conditions ?? props.terms_and_conditions),
            'privacy-policy': normalizePayload(pagesObj['privacy-policy'] ?? pagesObj.privacy_policy ?? props.privacy_policy),
            'about-us': normalizePayload(pagesObj['about-us'] ?? pagesObj.about_us ?? props.about_us),
            refund: normalizePayload(pagesObj.refund ?? pagesObj.refund_policy ?? props.refund_policy, refundStatus),
            cancelation: normalizePayload(
                pagesObj.cancelation ?? pagesObj.cancellation_policy ?? props.cancellation_policy,
                cancelStatus,
            ),
            'shipping-policy': normalizePayload(
                pagesObj['shipping-policy'] ?? pagesObj.shipping_policy ?? props.shipping_policy,
                shipStatus,
            ),
        };
    }, [props]);

    const activeMeta = useMemo(
        () => LEGAL_PAGES.find((p) => p.slug === activeSlug) ?? LEGAL_PAGES[0],
        [activeSlug],
    );

    const [contentByLocale, setContentByLocale] = useState<Record<string, string>>({});
    const [statusMap, setStatusMap] = useState<Record<LegalPageSlug, boolean>>({
        'terms-and-conditions': true,
        'privacy-policy': true,
        'about-us': true,
        refund: Boolean(pageDataMap.refund.status),
        cancelation: Boolean(pageDataMap.cancelation.status),
        'shipping-policy': Boolean(pageDataMap['shipping-policy'].status),
    });

    useEffect(() => {
        const payload = pageDataMap[activeSlug];
        const nextMap: Record<string, string> = {};
        locales.forEach((loc, idx) => {
            if (idx === 0 || loc.code === 'default') {
                nextMap[loc.code] = payload.value ?? '';
            } else {
                const tr = payload.translations?.find(
                    (t) => t.locale === loc.code && (t.key === activeMeta.dataKey || t.key === 'value' || t.key === activeSlug),
                );
                nextMap[loc.code] = tr?.value ?? '';
            }
        });
        setContentByLocale(nextMap);
    }, [activeSlug, activeMeta.dataKey, locales, pageDataMap]);

    const handleToggleStatus = async (meta: LegalPageMeta, next: boolean) => {
        const content = pageDataMap[meta.slug]?.value ?? '';
        await axios.post('/admin/business-settings/pages/business-page', {
            page: meta.dataKey,
            content,
            status: next,
        });
        setStatusMap((prev) => ({ ...prev, [meta.slug]: next }));
        toast.success(`${meta.label} ${next ? 'enabled' : 'disabled'}`);
        router.reload({ only: ['pages'] });
    };

    const handleSave = async (e: FormEvent) => {
        e.preventDefault();
        const primaryCode = locales[0]?.code ?? 'default';
        const defaultContent = (contentByLocale[primaryCode] ?? '').trim();
        if (!defaultContent) {
            toast.error('Content required', `Please enter ${activeMeta.label} content for the default locale.`);
            return;
        }

        setSaving(true);
        try {
            await axios.post('/admin/business-settings/pages/business-page', {
                page: activeMeta.dataKey,
                content: defaultContent,
                status: activeMeta.hasStatusToggle ? statusMap[activeSlug] : undefined,
            });
            toast.success('Legal page saved', `${activeMeta.label} updated successfully.`);
            router.reload();
        } catch (err) {
            toast.error('Save failed', extractAxiosError(err, `Unable to update ${activeMeta.label}.`));
        } finally {
            setSaving(false);
        }
    };

    const currentLocaleContent = contentByLocale[activeLocale] ?? '';

    return (
        <AdminShell
            title="Legal & Business Pages"
            subtitle="Manage customer-facing legal policies, PDPA privacy disclosures, and Singapore delivery terms."
            actions={
                <button
                    type="button"
                    onClick={() => setPreviewMode((p) => !p)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                        previewMode
                            ? 'border-teal-700 bg-teal-50 text-teal-800'
                            : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                >
                    <Eye className="h-4 w-4" />
                    {previewMode ? 'Back to Editor' : 'Preview Rendered HTML'}
                </button>
            }
        >
            <Head title="Legal & Business Pages" />

            <div className="space-y-5">
                {/* Page Switcher Tabs */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {LEGAL_PAGES.map((item) => {
                        const isSelected = item.slug === activeSlug;
                        const isActive = statusMap[item.slug];
                        return (
                            <div
                                key={item.slug}
                                className={`rounded-xl border p-4 transition-all ${
                                    isSelected
                                        ? 'border-teal-700 bg-teal-50/40 ring-1 ring-teal-700/20 shadow-xs'
                                        : 'border-slate-200 bg-white hover:border-slate-300'
                                }`}
                            >
                                <div className="flex items-start justify-between gap-2">
                                    <button
                                        type="button"
                                        onClick={() => setActiveSlug(item.slug)}
                                        className="text-left flex-1"
                                    >
                                        <div className="flex items-center gap-2">
                                            <Scale className={`h-4 w-4 ${isSelected ? 'text-teal-700' : 'text-slate-400'}`} />
                                            <span className="text-sm font-semibold text-slate-900">{item.label}</span>
                                        </div>
                                        <p className="mt-1 text-xs text-slate-500 line-clamp-2">{item.description}</p>
                                    </button>
                                    {item.hasStatusToggle ? (
                                        <StatusToggle
                                            checked={isActive}
                                            label={`Toggle ${item.label}`}
                                            onToggle={(next) => handleToggleStatus(item, next)}
                                        />
                                    ) : (
                                        <StatusBadge status="approved" label="Required" />
                                    )}
                                </div>
                            </div>
                        );
                    })}
                </div>

                {/* Editor / Preview Form */}
                <form onSubmit={handleSave} className="space-y-4">
                    <FormSection
                        title={activeMeta.label}
                        description={activeMeta.description}
                        columns={1}
                    >
                        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-slate-50 border border-slate-200 px-3.5 py-2.5 text-xs text-slate-600">
                            <div className="flex items-center gap-2">
                                <ShieldCheck className="h-4 w-4 text-teal-700 shrink-0" />
                                <span>
                                    Public endpoint:{' '}
                                    <code className="rounded bg-white px-1.5 py-0.5 text-slate-800 border border-slate-200">
                                        /{activeMeta.slug}
                                    </code>
                                </span>
                            </div>
                            {activeMeta.hasStatusToggle && (
                                <div className="flex items-center gap-2">
                                    <span>Visibility on Storefront &amp; Apps:</span>
                                    <StatusBadge
                                        status={statusMap[activeMeta.slug] ? 'approved' : 'denied'}
                                        label={statusMap[activeMeta.slug] ? 'Active' : 'Hidden'}
                                    />
                                </div>
                            )}
                        </div>

                        <MultiLangTabs
                            locales={locales}
                            activeLocale={activeLocale}
                            onLocaleChange={setActiveLocale}
                        >
                            {(locale) =>
                                previewMode ? (
                                    <div className="rounded-xl border border-slate-200 bg-white p-6 min-h-[320px] prose prose-sm max-w-none text-slate-800">
                                        {currentLocaleContent.trim() ? (
                                            <div dangerouslySetInnerHTML={{ __html: currentLocaleContent }} />
                                        ) : (
                                            <p className="text-slate-400 italic">No content entered for {locale.label} yet.</p>
                                        )}
                                    </div>
                                ) : (
                                    <FormField
                                        name={`legal-${activeMeta.slug}-${locale.code}`}
                                        label={`${activeMeta.label} Content (${locale.label})`}
                                        required={locale.code === locales[0]?.code}
                                        hint="Supports clean HTML markup (<p>, <h3>, <ul>, <li>, <strong>) rendered on Dawood Provision web & mobile apps."
                                    >
                                        <textarea
                                            id={`legal-${activeMeta.slug}-${locale.code}`}
                                            rows={14}
                                            value={contentByLocale[locale.code] ?? ''}
                                            onChange={(e) =>
                                                setContentByLocale((prev) => ({
                                                    ...prev,
                                                    [locale.code]: e.target.value,
                                                }))
                                            }
                                            placeholder={`Enter ${activeMeta.label} HTML or plain text for Dawood Provision (${locale.label})...`}
                                            className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 font-mono text-xs leading-relaxed text-slate-800 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                                        />
                                    </FormField>
                                )
                            }
                        </MultiLangTabs>

                        <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                            <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                                <FileText className="h-3.5 w-3.5" />
                                {currentLocaleContent.length.toLocaleString()} characters in {activeLocale}
                            </span>
                            <button
                                type="submit"
                                disabled={saving}
                                className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                            >
                                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                                Save {activeMeta.label}
                            </button>
                        </div>
                    </FormSection>
                </form>
            </div>
        </AdminShell>
    );
}
