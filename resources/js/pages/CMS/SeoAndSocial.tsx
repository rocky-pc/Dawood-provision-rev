import { Head, router, usePage } from '@inertiajs/react';
import axios from 'axios';
import { ExternalLink, Globe, Loader2, Pencil, Plus, Save, SearchCheck, Share2, Trash2 } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { DataTable, type ColumnDef } from '@/components/ui/DataTable';
import { FormField, FormSection } from '@/components/ui/FormSection';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { StatusToggle } from '@/components/ui/StatusToggle';
import { useToast } from '@/components/ui/ToastProvider';
import { AdminShell } from '@/layouts/AdminShell';
import type { SharedPageProps } from '@/types';

interface PageMetaRecord {
    id?: number;
    page_name: string;
    page_label?: string;
    slug?: string | null;
    title?: string | null;
    description?: string | null;
    image?: string | null;
    status?: boolean | number;
    meta_title?: string | null;
    meta_description?: string | null;
    meta_keywords?: string | null;
    meta_image?: string | null;
    meta_data?: {
        index?: string;
        no_index?: string;
        no_follow?: string;
        no_archive?: string;
        no_snippet?: string;
        max_snippet?: string;
        max_video_preview?: string;
        max_image_preview?: string;
    } | null;
}

interface SocialMediaRow {
    id: number;
    name: string;
    link: string;
    status: boolean | number;
}

interface SeoAndSocialProps {
    activeTab?: 'seo' | 'social' | string;
    pageMetaList?: PageMetaRecord[];
    seoPages?: PageMetaRecord[];
    socialMedia?: SocialMediaRow[];
    socialLinks?: SocialMediaRow[];
    baseUrl?: string;
}

const DEFAULT_PAGES: PageMetaRecord[] = [
    { page_name: 'home', page_label: 'Home / Storefront Landing' },
    { page_name: 'about_us', page_label: 'About Us' },
    { page_name: 'contact_us', page_label: 'Contact Us' },
    { page_name: 'stores', page_label: 'Stores Directory' },
    { page_name: 'categories', page_label: 'Categories' },
    { page_name: 'terms_and_conditions', page_label: 'Terms & Conditions' },
    { page_name: 'privacy_policy', page_label: 'Privacy Policy' },
    { page_name: 'refund_policy', page_label: 'Refund Policy' },
    { page_name: 'cancellation_policy', page_label: 'Cancellation Policy' },
    { page_name: 'shipping_policy', page_label: 'Shipping Policy' },
];

const SOCIAL_PLATFORMS = [
    'facebook',
    'instagram',
    'twitter',
    'linkedin',
    'youtube',
    'tiktok',
    'whatsapp',
    'pinterest',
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

export default function SeoAndSocial({
    activeTab = 'seo',
    pageMetaList,
    seoPages,
    socialMedia,
    socialLinks,
    baseUrl = 'https://dawoodprovision.sg',
}: SeoAndSocialProps) {
    const page = usePage<SharedPageProps>();
    const toast = useToast();

    const initialTab: 'seo' | 'social' =
        activeTab === 'social' || page.url.includes('social-media') ? 'social' : 'seo';
    const [tab, setTab] = useState<'seo' | 'social'>(initialTab);

    const pages = useMemo(() => {
        const supplied = pageMetaList ?? seoPages;
        return supplied && supplied.length > 0 ? supplied : DEFAULT_PAGES;
    }, [pageMetaList, seoPages]);

    const [selectedPageKey, setSelectedPageKey] = useState<string>(pages[0]?.page_name ?? 'home');
    const selectedPage = useMemo(
        () => pages.find((p) => p.page_name === selectedPageKey) ?? pages[0],
        [pages, selectedPageKey],
    );

    const [metaTitle, setMetaTitle] = useState(
        selectedPage?.title ??
            selectedPage?.meta_title ??
            'Dawood Provision Singapore — Fresh Groceries & Daily Essentials',
    );
    const [metaDescription, setMetaDescription] = useState(
        selectedPage?.description ??
            selectedPage?.meta_description ??
            'Shop fresh groceries, spices, halal essentials, and islandwide fast delivery in Singapore with Dawood Provision.',
    );
    const [metaKeywords, setMetaKeywords] = useState(selectedPage?.meta_keywords ?? 'dawood provision, singapore grocery, halal provision');
    const [robotsIndex, setRobotsIndex] = useState(selectedPage?.meta_data?.no_index ? 'noindex' : 'index');
    const [robotsFollow, setRobotsFollow] = useState(selectedPage?.meta_data?.no_follow ? 'nofollow' : 'follow');
    const [metaImage, setMetaImage] = useState<File | null>(null);
    const [savingSeo, setSavingSeo] = useState(false);

    // Social Media CRUD
    const socialRows = socialMedia ?? socialLinks ?? [];
    const [editingSocialId, setEditingSocialId] = useState<number | null>(null);
    const [socialName, setSocialName] = useState<string>('instagram');
    const [socialUrl, setSocialUrl] = useState<string>('');
    const [savingSocial, setSavingSocial] = useState(false);
    const [deleteSocialId, setDeleteSocialId] = useState<number | null>(null);

    const handleSelectPage = (pageName: string) => {
        setSelectedPageKey(pageName);
        const found = pages.find((p) => p.page_name === pageName);
        setMetaTitle(found?.title ?? found?.meta_title ?? '');
        setMetaDescription(found?.description ?? found?.meta_description ?? '');
        setMetaKeywords(found?.meta_keywords ?? '');
        setRobotsIndex(found?.meta_data?.no_index ? 'noindex' : 'index');
        setRobotsFollow(found?.meta_data?.no_follow ? 'nofollow' : 'follow');
        setMetaImage(null);
    };

    const saveSeoMeta = async (e: FormEvent) => {
        e.preventDefault();
        if (!metaTitle.trim()) {
            toast.error('Meta title required');
            return;
        }
        if (!metaDescription.trim()) {
            toast.error('Meta description required');
            return;
        }
        setSavingSeo(true);
        try {
            const fd = new FormData();
            fd.append('page_name', selectedPageKey);
            fd.append('title', metaTitle.trim());
            fd.append('description', metaDescription.trim());
            fd.append('meta_data[index]', robotsIndex === 'index' ? 'index' : '');
            fd.append('meta_data[no_index]', robotsIndex === 'noindex' ? 'noindex' : '');
            fd.append('meta_data[no_follow]', robotsFollow === 'nofollow' ? 'nofollow' : '');
            fd.append('meta_data[keywords]', metaKeywords.trim());
            if (metaImage) fd.append('image', metaImage);

            await axios.post('/admin/business-settings/seo-settings/update', fd, {
                headers: { 'Content-Type': 'multipart/form-data' },
            });
            toast.success('SEO metadata updated', `Saved metadata for ${selectedPage?.page_label ?? selectedPageKey}.`);
            router.reload();
        } catch (err) {
            toast.error('Save failed', extractAxiosError(err, 'Unable to update SEO metadata.'));
        } finally {
            setSavingSeo(false);
        }
    };

    const saveSocialLink = async (e: FormEvent) => {
        e.preventDefault();
        if (!socialUrl.trim()) {
            toast.error('Social URL required');
            return;
        }
        setSavingSocial(true);
        try {
            if (editingSocialId) {
                await axios.put(`/admin/business-settings/pages/social-media/update/${editingSocialId}`, {
                    name: socialName,
                    link: socialUrl.trim(),
                });
                toast.success('Social link updated');
            } else {
                await axios.post('/admin/business-settings/pages/social-media/store', {
                    name: socialName,
                    link: socialUrl.trim(),
                });
                toast.success('Social link added');
            }
            setEditingSocialId(null);
            setSocialUrl('');
            router.reload();
        } catch (err) {
            toast.error('Action failed', extractAxiosError(err, 'Unable to save social media link.'));
        } finally {
            setSavingSocial(false);
        }
    };

    const toggleSocialStatus = async (row: SocialMediaRow, next: boolean) => {
        await axios.post(`/admin/business-settings/pages/social-media/status/${row.id}`);
        toast.success(`${row.name} ${next ? 'enabled' : 'disabled'}`);
        router.reload();
    };

    const confirmDeleteSocial = async () => {
        if (!deleteSocialId) return;
        await axios.delete(`/admin/business-settings/pages/social-media/delete/${deleteSocialId}`);
        toast.success('Social link removed');
        setDeleteSocialId(null);
        router.reload();
    };

    const socialColumns: ColumnDef<SocialMediaRow>[] = [
        {
            id: 'name',
            header: 'Platform',
            accessor: (row) => (
                <span className="font-semibold capitalize text-slate-900">{row.name}</span>
            ),
        },
        {
            id: 'link',
            header: 'Profile URL',
            accessor: (row) => (
                <a
                    href={row.link}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs text-teal-700 hover:underline break-all"
                >
                    {row.link}
                    <ExternalLink className="h-3 w-3 shrink-0" />
                </a>
            ),
        },
        {
            id: 'status',
            header: 'Visible',
            align: 'center',
            accessor: (row) => (
                <div className="flex justify-center">
                    <StatusToggle
                        checked={Boolean(Number(row.status))}
                        label={`Toggle ${row.name}`}
                        onToggle={(next) => toggleSocialStatus(row, next)}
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
                        onClick={() => {
                            setEditingSocialId(row.id);
                            setSocialName(row.name);
                            setSocialUrl(row.link);
                        }}
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                        title="Edit"
                    >
                        <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                        type="button"
                        onClick={() => setDeleteSocialId(row.id)}
                        className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                        title="Delete"
                    >
                        <Trash2 className="h-3.5 w-3.5" />
                    </button>
                </div>
            ),
        },
    ];

    return (
        <AdminShell
            title="SEO Metadata & Social Media"
            subtitle="Optimize search engine meta tags per storefront page and manage official Dawood Provision social links."
        >
            <Head title="SEO & Social Media" />

            <div className="space-y-5">
                {/* Tab Switcher */}
                <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
                    <button
                        type="button"
                        onClick={() => setTab('seo')}
                        className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
                            tab === 'seo'
                                ? 'bg-teal-700 text-white'
                                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                        }`}
                    >
                        <SearchCheck className="h-4 w-4" />
                        Page SEO Metadata
                    </button>
                    <button
                        type="button"
                        onClick={() => setTab('social')}
                        className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
                            tab === 'social'
                                ? 'bg-teal-700 text-white'
                                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                        }`}
                    >
                        <Share2 className="h-4 w-4" />
                        Social Media Links ({socialRows.length})
                    </button>
                </div>

                {tab === 'seo' ? (
                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                        {/* Page List */}
                        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-2 h-fit">
                            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 px-2 pb-1">
                                Storefront Pages
                            </p>
                            {pages.map((p) => {
                                const isActive = p.page_name === selectedPageKey;
                                const configured = Boolean(p.title ?? p.meta_title);
                                return (
                                    <button
                                        key={p.page_name}
                                        type="button"
                                        onClick={() => handleSelectPage(p.page_name)}
                                        className={`w-full flex items-center justify-between rounded-lg px-3 py-2 text-left text-xs font-medium transition-colors ${
                                            isActive
                                                ? 'bg-teal-50 text-teal-800 font-semibold border border-teal-200'
                                                : 'text-slate-700 hover:bg-slate-50'
                                        }`}
                                    >
                                        <span className="truncate">{p.page_label ?? p.page_name}</span>
                                        <StatusBadge
                                            status={configured ? 'approved' : 'pending'}
                                            label={configured ? 'Set' : 'Default'}
                                        />
                                    </button>
                                );
                            })}
                        </div>

                        {/* Metadata Form & SERP Preview */}
                        <div className="lg:col-span-2 space-y-5">
                            {/* Live Google SERP Preview */}
                            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
                                <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 mb-3">
                                    <Globe className="h-4 w-4 text-teal-700" />
                                    Live Search Result Preview
                                </div>
                                <div className="rounded-lg bg-slate-50 p-4 border border-slate-100">
                                    <p className="text-xs text-emerald-700 truncate">
                                        {baseUrl}/{selectedPageKey === 'home' ? '' : selectedPageKey.replace(/_/g, '-')}
                                    </p>
                                    <p className="mt-0.5 text-base font-medium text-blue-700 line-clamp-1">
                                        {metaTitle || 'Dawood Provision Singapore'}
                                    </p>
                                    <p className="mt-1 text-xs text-slate-600 line-clamp-2">
                                        {metaDescription || 'Enter a meta description to preview how this page appears in Google Search.'}
                                    </p>
                                </div>
                            </div>

                            <form onSubmit={saveSeoMeta}>
                                <FormSection
                                    title={`Edit SEO: ${selectedPage?.page_label ?? selectedPageKey}`}
                                    description="Configure OpenGraph & search engine crawler directives."
                                    columns={2}
                                >
                                    <FormField
                                        name="meta_title"
                                        label="Meta Title"
                                        required
                                        hint={`${metaTitle.length}/60 recommended characters`}
                                        className="md:col-span-2"
                                    >
                                        <input
                                            id="meta_title"
                                            type="text"
                                            value={metaTitle}
                                            onChange={(e) => setMetaTitle(e.target.value)}
                                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                                        />
                                    </FormField>

                                    <FormField
                                        name="meta_description"
                                        label="Meta Description"
                                        hint={`${metaDescription.length}/160 recommended characters`}
                                        className="md:col-span-2"
                                    >
                                        <textarea
                                            id="meta_description"
                                            rows={3}
                                            value={metaDescription}
                                            onChange={(e) => setMetaDescription(e.target.value)}
                                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                                        />
                                    </FormField>

                                    <FormField name="meta_keywords" label="Meta Keywords (comma-separated)" className="md:col-span-2">
                                        <input
                                            id="meta_keywords"
                                            type="text"
                                            value={metaKeywords}
                                            onChange={(e) => setMetaKeywords(e.target.value)}
                                            placeholder="singapore groceries, provision shop, fresh produce"
                                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                                        />
                                    </FormField>

                                    <FormField name="robots_index" label="Search Indexing">
                                        <select
                                            id="robots_index"
                                            value={robotsIndex}
                                            onChange={(e) => setRobotsIndex(e.target.value)}
                                            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                                        >
                                            <option value="index">Index (Allow search engines)</option>
                                            <option value="noindex">No-Index (Hide from search)</option>
                                        </select>
                                    </FormField>

                                    <FormField name="robots_follow" label="Link Crawling">
                                        <select
                                            id="robots_follow"
                                            value={robotsFollow}
                                            onChange={(e) => setRobotsFollow(e.target.value)}
                                            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                                        >
                                            <option value="follow">Follow Links</option>
                                            <option value="nofollow">No-Follow</option>
                                        </select>
                                    </FormField>

                                    <FormField name="meta_image" label="OG / Social Share Image" className="md:col-span-2">
                                        <input
                                            id="meta_image"
                                            type="file"
                                            accept="image/*"
                                            onChange={(e) => setMetaImage(e.target.files?.[0] ?? null)}
                                            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm file:mr-3 file:rounded-md file:border-0 file:bg-teal-50 file:px-3 file:py-1 file:text-xs file:font-semibold file:text-teal-800"
                                        />
                                    </FormField>

                                    <div className="md:col-span-2 flex justify-end pt-2">
                                        <button
                                            type="submit"
                                            disabled={savingSeo}
                                            className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                                        >
                                            {savingSeo ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                                            Save SEO Metadata
                                        </button>
                                    </div>
                                </FormSection>
                            </form>
                        </div>
                    </div>
                ) : (
                    <div className="space-y-5">
                        <form onSubmit={saveSocialLink}>
                            <FormSection
                                title={editingSocialId ? 'Edit Social Media Link' : 'Add Social Media Link'}
                                description="Displayed in storefront footer, customer emails, and mobile app About screens."
                                columns={3}
                            >
                                <FormField name="social_name" label="Platform" required>
                                    <select
                                        id="social_name"
                                        value={socialName}
                                        onChange={(e) => setSocialName(e.target.value)}
                                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm capitalize focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                                    >
                                        {SOCIAL_PLATFORMS.map((plat) => (
                                            <option key={plat} value={plat}>
                                                {plat}
                                            </option>
                                        ))}
                                    </select>
                                </FormField>

                                <FormField name="social_url" label="Profile URL" required className="md:col-span-2">
                                    <input
                                        id="social_url"
                                        type="url"
                                        value={socialUrl}
                                        onChange={(e) => setSocialUrl(e.target.value)}
                                        placeholder="https://www.instagram.com/dawoodprovision.sg"
                                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                                    />
                                </FormField>

                                <div className="md:col-span-3 flex items-center justify-end gap-2">
                                    {editingSocialId && (
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setEditingSocialId(null);
                                                setSocialUrl('');
                                            }}
                                            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                                        >
                                            Cancel
                                        </button>
                                    )}
                                    <button
                                        type="submit"
                                        disabled={savingSocial}
                                        className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                                    >
                                        {savingSocial ? (
                                            <Loader2 className="h-4 w-4 animate-spin" />
                                        ) : editingSocialId ? (
                                            <Save className="h-4 w-4" />
                                        ) : (
                                            <Plus className="h-4 w-4" />
                                        )}
                                        {editingSocialId ? 'Update Social Link' : 'Add Social Link'}
                                    </button>
                                </div>
                            </FormSection>
                        </form>

                        <DataTable
                            columns={socialColumns}
                            data={socialRows}
                            emptyState={{
                                icon: <Share2 className="h-8 w-8" />,
                                title: 'No social links configured',
                                description: 'Add your Facebook, Instagram, WhatsApp, or TikTok channel above.',
                            }}
                        />
                    </div>
                )}
            </div>

            <ConfirmModal
                open={deleteSocialId !== null}
                onOpenChange={(open) => !open && setDeleteSocialId(null)}
                title="Delete Social Media Link"
                description="Remove this social media channel from the storefront footer?"
                confirmLabel="Delete"
                tone="danger"
                onConfirm={confirmDeleteSocial}
            />
        </AdminShell>
    );
}
