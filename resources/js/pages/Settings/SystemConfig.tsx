import { Head, router, usePage } from '@inertiajs/react';
import axios from 'axios';
import {
    Check,
    Copy,
    Globe,
    Info,
    Languages,
    Link2,
    Loader2,
    Plus,
    Radio,
    Save,
    Smartphone,
} from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { DataTable, type ColumnDef } from '@/components/ui/DataTable';
import { FormField, FormSection } from '@/components/ui/FormSection';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { StatusToggle } from '@/components/ui/StatusToggle';
import { useToast } from '@/components/ui/ToastProvider';
import { AdminShell } from '@/layouts/AdminShell';
import type { SharedPageProps } from '@/types';

type SystemTab = 'languages' | 'apps' | 'websocket' | 'login_urls';

interface LanguageRow {
    id: number;
    name?: string;
    label?: string;
    code: string;
    direction?: 'ltr' | 'rtl' | string;
    status: boolean | number;
    default?: boolean | number;
}

interface TranslationEntry {
    key: string;
    value: string;
}

interface SystemConfigProps {
    activeTab?: SystemTab | string;
    languages?: LanguageRow[];
    languageList?: LanguageRow[];
    selectedLanguage?: string;
    selectedLang?: string;
    translations?: Record<string, string> | TranslationEntry[];
    appSettings?: {
        app_minimum_version_android?: string | number;
        app_url_android?: string;
        app_minimum_version_ios?: string | number;
        app_url_ios?: string;
        app_minimum_version_android_store?: string | number;
        app_url_android_store?: string;
        app_minimum_version_ios_store?: string | number;
        app_url_ios_store?: string;
    };
    websocketSettings?: {
        websocket_status?: boolean | number | string;
        websocket_url?: string;
        websocket_port?: string | number;
        websocket_key?: string;
    };
    websocket?: {
        websocket_status?: boolean | number;
        websocket_url?: string;
        websocket_port?: string | number;
        websocket_key?: string;
        app_id?: string;
        app_key?: string;
        app_secret?: string;
        cluster?: string;
    };
    loginUrls?: {
        admin_login_url?: string;
        admin_employee_login_url?: string;
        store_login_url?: string;
        store_employee_login_url?: string;
    };
    loginSetup?: {
        manual_login_status?: boolean | number;
        otp_login_status?: boolean | number;
        social_login_status?: boolean | number;
        email_verification_status?: boolean | number;
        phone_verification_status?: boolean | number;
    };
    appBaseUrl?: string;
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

export default function SystemConfig({
    activeTab,
    languages: propLanguages,
    languageList = [],
    selectedLanguage,
    selectedLang,
    translations,
    appSettings = {},
    websocketSettings,
    websocket = {},
    loginUrls = {},
    loginSetup = {},
    appBaseUrl,
}: SystemConfigProps) {
    const page = usePage<SharedPageProps>();
    const toast = useToast();
    const resolvedLanguages = propLanguages && propLanguages.length > 0 ? propLanguages : languageList;
    const wsConfig = websocketSettings ?? websocket;

    const initialTab: SystemTab = useMemo(() => {
        if (activeTab === 'apps' || activeTab === 'app' || page.url.includes('app-settings')) return 'apps';
        if (activeTab === 'websocket' || page.url.includes('websocket')) return 'websocket';
        if (
            activeTab === 'login_urls' ||
            activeTab === 'login_url' ||
            page.url.includes('login-url-setup') ||
            page.url.includes('login-settings')
        ) {
            return 'login_urls';
        }
        return 'languages';
    }, [activeTab, page.url]);

    const [tab, setTab] = useState<SystemTab>(initialTab);

    // 1. Languages & Translations
    const [newLangName, setNewLangName] = useState('');
    const [newLangCode, setNewLangCode] = useState('');
    const [newLangDir, setNewLangDir] = useState<'ltr' | 'rtl'>('ltr');
    const [addingLang, setAddingLang] = useState(false);

    const activeTranslateLang = selectedLanguage ?? selectedLang ?? resolvedLanguages[0]?.code ?? 'en';
    const initialTransMap = useMemo<Record<string, string>>(() => {
        if (!translations) return {};
        if (Array.isArray(translations)) {
            return Object.fromEntries(translations.map((t) => [t.key, t.value]));
        }
        return { ...translations };
    }, [translations]);
    const [transMap, setTransMap] = useState<Record<string, string>>(initialTransMap);
    const [transSearch, setTransSearch] = useState('');
    const [savingBulkTrans, setSavingBulkTrans] = useState(false);
    const [autoTranslatingKey, setAutoTranslatingKey] = useState<string | null>(null);

    // 2. App Settings (Customer App & Store/Vendor App ONLY — Deliveryman App intentionally omitted)
    const [custAndroidVer, setCustAndroidVer] = useState(String(appSettings.app_minimum_version_android ?? '1.0'));
    const [custAndroidUrl, setCustAndroidUrl] = useState(appSettings.app_url_android ?? '');
    const [custIosVer, setCustIosVer] = useState(String(appSettings.app_minimum_version_ios ?? '1.0'));
    const [custIosUrl, setCustIosUrl] = useState(appSettings.app_url_ios ?? '');
    const [storeAndroidVer, setStoreAndroidVer] = useState(
        String(appSettings.app_minimum_version_android_store ?? '1.0'),
    );
    const [storeAndroidUrl, setStoreAndroidUrl] = useState(appSettings.app_url_android_store ?? '');
    const [storeIosVer, setStoreIosVer] = useState(String(appSettings.app_minimum_version_ios_store ?? '1.0'));
    const [storeIosUrl, setStoreIosUrl] = useState(appSettings.app_url_ios_store ?? '');
    const [savingApps, setSavingApps] = useState(false);

    // 3. WebSocket Config
    const [wsStatus, setWsStatus] = useState(Boolean(Number(wsConfig.websocket_status ?? 0)));
    const [wsUrl, setWsUrl] = useState<string>(String(wsConfig.websocket_url ?? ''));
    const [wsPort, setWsPort] = useState<string>(String(wsConfig.websocket_port ?? '6001'));
    const [wsAppId, setWsAppId] = useState<string>(String(websocket.app_id ?? ''));
    const [wsAppKey, setWsAppKey] = useState<string>(
        String(wsConfig.websocket_key ?? websocket.app_key ?? ''),
    );
    const [wsAppSecret, setWsAppSecret] = useState<string>(String(websocket.app_secret ?? ''));
    const [wsCluster, setWsCluster] = useState<string>(String(websocket.cluster ?? 'ap1'));
    const [savingWs, setSavingWs] = useState(false);

    // 4. Dynamic Login URLs & Auth
    const originUrl =
        appBaseUrl ?? (typeof window !== 'undefined' ? window.location.origin : 'https://admin.dawoodprovision.sg');
    const [adminSlug, setAdminSlug] = useState(loginUrls.admin_login_url ?? 'admin');
    const [adminEmpSlug, setAdminEmpSlug] = useState(loginUrls.admin_employee_login_url ?? 'admin-employee');
    const [storeSlug, setStoreSlug] = useState(loginUrls.store_login_url ?? 'vendor');
    const [storeEmpSlug, setStoreEmpSlug] = useState(loginUrls.store_employee_login_url ?? 'vendor-employee');
    const [copiedSlugKey, setCopiedSlugKey] = useState<string | null>(null);
    const [manualLogin, setManualLogin] = useState(Boolean(Number(loginSetup.manual_login_status ?? 1)));
    const [otpLogin, setOtpLogin] = useState(Boolean(Number(loginSetup.otp_login_status ?? 1)));
    const [socialLogin, setSocialLogin] = useState(Boolean(Number(loginSetup.social_login_status ?? 0)));
    const [emailVerify, setEmailVerify] = useState(Boolean(Number(loginSetup.email_verification_status ?? 0)));
    const [phoneVerify, setPhoneVerify] = useState(Boolean(Number(loginSetup.phone_verification_status ?? 1)));
    const [savingLoginUrls, setSavingLoginUrls] = useState(false);

    const addLanguage = async (e: FormEvent) => {
        e.preventDefault();
        if (!newLangCode.trim()) {
            toast.error('Language code required');
            return;
        }
        setAddingLang(true);
        try {
            await axios.post('/admin/business-settings/language/add', {
                label: newLangName.trim() || newLangCode.trim().toUpperCase(),
                code: newLangCode.trim().toLowerCase(),
                direction: newLangDir,
            });
            toast.success('Language added');
            setNewLangName('');
            setNewLangCode('');
            router.reload();
        } catch (err) {
            toast.error('Add failed', extractAxiosError(err, 'Unable to add language.'));
        } finally {
            setAddingLang(false);
        }
    };

    const toggleLangStatus = async (row: LanguageRow, next: boolean) => {
        await axios.post('/admin/business-settings/language/status', {
            code: row.code,
            default: false,
        });
        toast.success(`Language ${row.code.toUpperCase()} ${next ? 'activated' : 'deactivated'}`);
        router.reload();
    };

    const setDefaultLanguage = async (code: string) => {
        try {
            await axios.post('/admin/business-settings/language/status', {
                code,
                default: true,
            });
            toast.success(`${code.toUpperCase()} set as default language`);
            router.reload();
        } catch (err) {
            toast.error('Update failed', extractAxiosError(err, 'Unable to change default language.'));
        }
    };

    const saveBulkTranslations = async () => {
        setSavingBulkTrans(true);
        try {
            await axios.post('/admin/business-settings/language/translate', {
                lang: activeTranslateLang,
                translations: transMap,
            });
            toast.success('Translations saved', `Updated ${activeTranslateLang.toUpperCase()} messages.`);
        } catch (err) {
            toast.error('Save failed', extractAxiosError(err, 'Unable to save translations.'));
        } finally {
            setSavingBulkTrans(false);
        }
    };

    const saveSingleTranslation = async (key: string) => {
        setAutoTranslatingKey(key);
        try {
            await axios.post('/admin/business-settings/language/translate', {
                lang: activeTranslateLang,
                key,
                value: transMap[key] ?? '',
            });
            toast.success('Translation key saved');
        } catch (err) {
            toast.error('Save failed', extractAxiosError(err, 'Unable to save translation key.'));
        } finally {
            setAutoTranslatingKey(null);
        }
    };

    const saveAppSettings = async (e: FormEvent) => {
        e.preventDefault();
        setSavingApps(true);
        try {
            await axios.post('/admin/business-settings/app-settings', {
                app_minimum_version_android: custAndroidVer,
                app_url_android: custAndroidUrl,
                app_minimum_version_ios: custIosVer,
                app_url_ios: custIosUrl,
                app_minimum_version_android_store: storeAndroidVer,
                app_url_android_store: storeAndroidUrl,
                app_minimum_version_ios_store: storeIosVer,
                app_url_ios_store: storeIosUrl,
            });
            toast.success('App version settings saved');
            router.reload();
        } catch (err) {
            toast.error('Save failed', extractAxiosError(err, 'Unable to update app settings.'));
        } finally {
            setSavingApps(false);
        }
    };

    const saveWebsocket = async (e: FormEvent) => {
        e.preventDefault();
        setSavingWs(true);
        try {
            await axios.post('/admin/business-settings/websocket', {
                websocket_status: wsStatus ? 1 : 0,
                websocket_url: wsUrl,
                websocket_port: Number(wsPort || 6001),
                websocket_key: wsAppKey,
            });
            toast.success('WebSocket configuration saved');
            router.reload();
        } catch (err) {
            toast.error('Save failed', extractAxiosError(err, 'Unable to save WebSocket config.'));
        } finally {
            setSavingWs(false);
        }
    };

    const saveLoginUrls = async (e: FormEvent) => {
        e.preventDefault();
        setSavingLoginUrls(true);
        try {
            await axios.post('/admin/business-settings/login-url-setup', {
                admin_login_url: adminSlug.trim(),
                admin_employee_login_url: adminEmpSlug.trim(),
                store_login_url: storeSlug.trim(),
                store_employee_login_url: storeEmpSlug.trim(),
            });
            toast.success('Login URLs saved');
            router.reload();
        } catch (err) {
            toast.error('Save failed', extractAxiosError(err, 'Unable to update login URL setup.'));
        } finally {
            setSavingLoginUrls(false);
        }
    };

    const copyLoginUrl = async (key: string, slug: string) => {
        const full = `${originUrl}/login/${slug}`;
        await navigator.clipboard.writeText(full);
        setCopiedSlugKey(key);
        toast.success('Copied login URL', full);
        window.setTimeout(() => setCopiedSlugKey(null), 1800);
    };

    const filteredTranslationEntries = useMemo(() => {
        const q = transSearch.trim().toLowerCase();
        return Object.entries(transMap).filter(
            ([k, v]) => !q || k.toLowerCase().includes(q) || String(v).toLowerCase().includes(q),
        );
    }, [transMap, transSearch]);

    const langColumns: ColumnDef<LanguageRow>[] = [
        {
            id: 'name',
            header: 'Language',
            accessor: (row) => (
                <div>
                    <p className="font-semibold text-slate-900">{row.label ?? row.name ?? row.code.toUpperCase()}</p>
                    <p className="text-xs text-slate-500 uppercase">
                        Code: {row.code} • {(row.direction ?? 'ltr').toUpperCase()}
                    </p>
                </div>
            ),
        },
        {
            id: 'default',
            header: 'Default',
            align: 'center',
            accessor: (row) =>
                row.default ? (
                    <StatusBadge status="approved" label="Default" />
                ) : (
                    <button
                        type="button"
                        onClick={() => setDefaultLanguage(row.code)}
                        className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
                    >
                        Set Default
                    </button>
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
                        label={`Toggle ${row.code}`}
                        onToggle={(next) => toggleLangStatus(row, next)}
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
                        onClick={() =>
                            router.get('/admin/business-settings/language', { lang: row.code }, { preserveState: false })
                        }
                        className="rounded-lg border border-teal-200 bg-teal-50 px-2.5 py-1 text-xs font-semibold text-teal-800 hover:bg-teal-100"
                    >
                        Translate
                    </button>
                </div>
            ),
        },
    ];

    const tabs: Array<{ key: SystemTab; label: string; icon: typeof Languages }> = [
        { key: 'languages', label: 'Languages & Translations', icon: Languages },
        { key: 'apps', label: 'App Settings', icon: Smartphone },
        { key: 'websocket', label: 'WebSocket Config', icon: Radio },
        { key: 'login_urls', label: 'Dynamic Login URLs', icon: Link2 },
    ];

    return (
        <AdminShell
            title="System & Localization Config"
            subtitle="Manage platform languages, translation dictionaries, mobile app minimum versions, WebSocket realtime config, and login URL slugs."
        >
            <Head title="System Configuration" />

            <div className="space-y-5">
                <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
                    {tabs.map((t) => {
                        const Icon = t.icon;
                        const active = tab === t.key;
                        return (
                            <button
                                key={t.key}
                                type="button"
                                onClick={() => setTab(t.key)}
                                className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
                                    active
                                        ? 'bg-teal-700 text-white'
                                        : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                                }`}
                            >
                                <Icon className="h-4 w-4" />
                                {t.label}
                            </button>
                        );
                    })}
                </div>

                {/* 1. Languages & Translations */}
                {tab === 'languages' && (
                    <div className="space-y-5">
                        <form onSubmit={addLanguage}>
                            <FormSection
                                title="Add Platform Language"
                                description="Register a new ISO language code and text direction (LTR / RTL)."
                                columns={3}
                            >
                                <FormField name="lang_name" label="Language Display Name" required>
                                    <input
                                        id="lang_name"
                                        type="text"
                                        value={newLangName}
                                        onChange={(e) => setNewLangName(e.target.value)}
                                        placeholder="e.g. Tamil / Malay / Mandarin"
                                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                                    />
                                </FormField>
                                <FormField name="lang_code" label="ISO Code" required>
                                    <input
                                        id="lang_code"
                                        type="text"
                                        value={newLangCode}
                                        onChange={(e) => setNewLangCode(e.target.value)}
                                        placeholder="e.g. ta, ms, zh"
                                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                                    />
                                </FormField>
                                <FormField name="lang_dir" label="Text Direction">
                                    <div className="flex gap-2">
                                        <select
                                            id="lang_dir"
                                            value={newLangDir}
                                            onChange={(e) => setNewLangDir(e.target.value as 'ltr' | 'rtl')}
                                            className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                                        >
                                            <option value="ltr">Left to Right (LTR)</option>
                                            <option value="rtl">Right to Left (RTL)</option>
                                        </select>
                                        <button
                                            type="submit"
                                            disabled={addingLang}
                                            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                                        >
                                            {addingLang ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                                            Add
                                        </button>
                                    </div>
                                </FormField>
                            </FormSection>
                        </form>

                        <DataTable
                            columns={langColumns}
                            data={resolvedLanguages}
                            emptyState={{
                                icon: <Globe className="h-8 w-8" />,
                                title: 'No languages loaded',
                                description: 'Add a language above to enable multi-lingual storefront & admin copy.',
                            }}
                        />

                        {/* Translation Key-Value Editor */}
                        <div className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
                            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4 bg-slate-50/50">
                                <div>
                                    <h3 className="text-sm font-semibold text-slate-900">
                                        Translation Dictionary ({activeTranslateLang.toUpperCase()})
                                    </h3>
                                    <p className="text-xs text-slate-500">
                                        Edit keys inline and save in bulk to update <code>resources/lang/{activeTranslateLang}/messages.php</code>.
                                    </p>
                                </div>
                                <div className="flex flex-wrap items-center gap-2">
                                    <input
                                        type="search"
                                        value={transSearch}
                                        onChange={(e) => setTransSearch(e.target.value)}
                                        placeholder="Filter translation keys..."
                                        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs focus:border-teal-700 focus:outline-none"
                                    />
                                    <button
                                        type="button"
                                        disabled={savingBulkTrans}
                                        onClick={saveBulkTranslations}
                                        className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                                    >
                                        {savingBulkTrans ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                                        Save All Translations
                                    </button>
                                </div>
                            </div>

                            {filteredTranslationEntries.length === 0 ? (
                                <div className="p-8 text-center text-xs text-slate-500">
                                    No translation keys matched or click <strong>Translate</strong> on a language row above to load keys.
                                </div>
                            ) : (
                                <div className="divide-y divide-slate-100 max-h-[460px] overflow-y-auto">
                                    {filteredTranslationEntries.slice(0, 150).map(([key, value]) => (
                                        <div key={key} className="grid grid-cols-1 md:grid-cols-12 gap-2 items-center px-5 py-2.5 text-xs">
                                            <div className="md:col-span-5 font-mono text-slate-700 truncate" title={key}>
                                                {key}
                                            </div>
                                            <div className="md:col-span-5">
                                                <input
                                                    type="text"
                                                    value={value}
                                                    onChange={(e) =>
                                                        setTransMap((prev) => ({ ...prev, [key]: e.target.value }))
                                                    }
                                                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs focus:border-teal-700 focus:outline-none"
                                                />
                                            </div>
                                            <div className="md:col-span-2 flex items-center justify-end gap-1.5">
                                                <button
                                                    type="button"
                                                    disabled={autoTranslatingKey === key}
                                                    onClick={() => saveSingleTranslation(key)}
                                                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                                                    title="Save key"
                                                >
                                                    <Save className="h-3 w-3 text-teal-700" />
                                                    Save
                                                </button>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>
                )}

                {/* 2. App Settings (Customer App & Store App ONLY — Deliveryman App card intentionally omitted) */}
                {tab === 'apps' && (
                    <form onSubmit={saveAppSettings} className="space-y-5">
                        <div className="flex items-start gap-3 rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-xs text-sky-900">
                            <Info className="h-4 w-4 text-sky-700 shrink-0 mt-0.5" />
                            <span>
                                Deliveryman mobile app configuration is intentionally hidden because riders operate under panel-managed dispatch.
                            </span>
                        </div>

                        <FormSection
                            title="Customer App Version Control"
                            description="Force-update version thresholds and store links for the Customer iOS & Android apps."
                            columns={2}
                        >
                            <FormField name="cust_android_ver" label="Minimum Android Version">
                                <input
                                    id="cust_android_ver"
                                    type="text"
                                    value={custAndroidVer}
                                    onChange={(e) => setCustAndroidVer(e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                                />
                            </FormField>
                            <FormField name="cust_android_url" label="Google Play URL">
                                <input
                                    id="cust_android_url"
                                    type="url"
                                    value={custAndroidUrl}
                                    onChange={(e) => setCustAndroidUrl(e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                                />
                            </FormField>
                            <FormField name="cust_ios_ver" label="Minimum iOS Version">
                                <input
                                    id="cust_ios_ver"
                                    type="text"
                                    value={custIosVer}
                                    onChange={(e) => setCustIosVer(e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                                />
                            </FormField>
                            <FormField name="cust_ios_url" label="Apple App Store URL">
                                <input
                                    id="cust_ios_url"
                                    type="url"
                                    value={custIosUrl}
                                    onChange={(e) => setCustIosUrl(e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                                />
                            </FormField>
                        </FormSection>

                        <FormSection
                            title="Store / Vendor App Version Control"
                            description="Force-update version thresholds for the Dawood Provision Store Partner app."
                            columns={2}
                        >
                            <FormField name="store_android_ver" label="Minimum Android Version">
                                <input
                                    id="store_android_ver"
                                    type="text"
                                    value={storeAndroidVer}
                                    onChange={(e) => setStoreAndroidVer(e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                                />
                            </FormField>
                            <FormField name="store_android_url" label="Store App Google Play URL">
                                <input
                                    id="store_android_url"
                                    type="url"
                                    value={storeAndroidUrl}
                                    onChange={(e) => setStoreAndroidUrl(e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                                />
                            </FormField>
                            <FormField name="store_ios_ver" label="Minimum iOS Version">
                                <input
                                    id="store_ios_ver"
                                    type="text"
                                    value={storeIosVer}
                                    onChange={(e) => setStoreIosVer(e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                                />
                            </FormField>
                            <FormField name="store_ios_url" label="Store App Apple App Store URL">
                                <input
                                    id="store_ios_url"
                                    type="url"
                                    value={storeIosUrl}
                                    onChange={(e) => setStoreIosUrl(e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                                />
                            </FormField>
                        </FormSection>

                        <div className="flex justify-end">
                            <button
                                type="submit"
                                disabled={savingApps}
                                className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                            >
                                {savingApps ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                                Save App Settings
                            </button>
                        </div>
                    </form>
                )}

                {/* 3. WebSocket Config */}
                {tab === 'websocket' && (
                    <form onSubmit={saveWebsocket} className="space-y-5">
                        <FormSection
                            title="Realtime WebSocket Server"
                            description="Configure Pusher / Laravel Reverb / Soketi endpoints for live dispatch tracking and chat."
                            columns={2}
                        >
                            <div className="md:col-span-2 flex items-center justify-between rounded-lg border border-slate-200 px-4 py-3">
                                <div>
                                    <p className="text-sm font-medium text-slate-900">Enable Realtime WebSockets</p>
                                    <p className="text-xs text-slate-500">Streams order status, fleet ping, and chat events.</p>
                                </div>
                                <StatusToggle
                                    checked={wsStatus}
                                    label="Toggle WebSockets"
                                    onToggle={async (next) => setWsStatus(next)}
                                />
                            </div>

                            <FormField name="websocket_url" label="WebSocket Host / URL">
                                <input
                                    id="websocket_url"
                                    type="text"
                                    value={wsUrl}
                                    onChange={(e) => setWsUrl(e.target.value)}
                                    placeholder="ws.dawoodprovision.sg"
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                                />
                            </FormField>

                            <FormField name="websocket_port" label="WebSocket Port">
                                <input
                                    id="websocket_port"
                                    type="number"
                                    value={wsPort}
                                    onChange={(e) => setWsPort(e.target.value)}
                                    placeholder="6001"
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                                />
                            </FormField>

                            <FormField name="ws_app_id" label="App ID">
                                <input
                                    id="ws_app_id"
                                    type="text"
                                    value={wsAppId}
                                    onChange={(e) => setWsAppId(e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                                />
                            </FormField>

                            <FormField name="ws_app_key" label="App Key">
                                <input
                                    id="ws_app_key"
                                    type="text"
                                    value={wsAppKey}
                                    onChange={(e) => setWsAppKey(e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                                />
                            </FormField>

                            <FormField name="ws_app_secret" label="App Secret">
                                <input
                                    id="ws_app_secret"
                                    type="password"
                                    value={wsAppSecret}
                                    onChange={(e) => setWsAppSecret(e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                                />
                            </FormField>

                            <FormField name="ws_cluster" label="Cluster Region">
                                <input
                                    id="ws_cluster"
                                    type="text"
                                    value={wsCluster}
                                    onChange={(e) => setWsCluster(e.target.value)}
                                    placeholder="ap1"
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                                />
                            </FormField>
                        </FormSection>

                        <div className="flex justify-end">
                            <button
                                type="submit"
                                disabled={savingWs}
                                className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                            >
                                {savingWs ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                                Save WebSocket Config
                            </button>
                        </div>
                    </form>
                )}

                {/* 4. Dynamic Login URLs Setup */}
                {tab === 'login_urls' && (
                    <form onSubmit={saveLoginUrls} className="space-y-5">
                        <FormSection
                            title="Dynamic Panel Login Slugs"
                            description="Customize secret login URL paths for Admin, Admin Employees, Store Owners, and Store Staff."
                            columns={2}
                        >
                            {[
                                { key: 'admin', label: 'Super Admin Login Slug', value: adminSlug, set: setAdminSlug },
                                {
                                    key: 'admin_emp',
                                    label: 'Admin Employee Login Slug',
                                    value: adminEmpSlug,
                                    set: setAdminEmpSlug,
                                },
                                { key: 'store', label: 'Vendor / Store Login Slug', value: storeSlug, set: setStoreSlug },
                                {
                                    key: 'store_emp',
                                    label: 'Vendor Employee Login Slug',
                                    value: storeEmpSlug,
                                    set: setStoreEmpSlug,
                                },
                            ].map((item) => (
                                <FormField
                                    key={item.key}
                                    name={`slug_${item.key}`}
                                    label={item.label}
                                    hint={`${originUrl}/login/${item.value || '...'}`}
                                >
                                    <div className="flex gap-2">
                                        <div className="flex flex-1 rounded-lg border border-slate-300 overflow-hidden focus-within:border-teal-700 focus-within:ring-2 focus-within:ring-teal-700/20">
                                            <span className="bg-slate-50 px-3 py-2 text-xs text-slate-500 border-r border-slate-200 flex items-center">
                                                /login/
                                            </span>
                                            <input
                                                id={`slug_${item.key}`}
                                                type="text"
                                                value={item.value}
                                                onChange={(e) =>
                                                    item.set(e.target.value.replace(/[^a-zA-Z0-9-_]/g, ''))
                                                }
                                                className="flex-1 px-3 py-2 text-sm focus:outline-none"
                                            />
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => copyLoginUrl(item.key, item.value)}
                                            className="rounded-lg border border-slate-300 bg-white px-3 text-slate-600 hover:bg-slate-50"
                                            title="Copy Full Login URL"
                                        >
                                            {copiedSlugKey === item.key ? (
                                                <Check className="h-4 w-4 text-emerald-600" />
                                            ) : (
                                                <Copy className="h-4 w-4" />
                                            )}
                                        </button>
                                    </div>
                                </FormField>
                            ))}
                        </FormSection>

                        <FormSection
                            title="Customer Authentication & Verification Methods"
                            description="Control OTP, password, social login, and verification channels."
                            columns={2}
                        >
                            {[
                                { label: 'Manual Password Login', val: manualLogin, set: setManualLogin },
                                { label: 'OTP / Mobile Login', val: otpLogin, set: setOtpLogin },
                                { label: 'Social Login (Google / Apple / FB)', val: socialLogin, set: setSocialLogin },
                                { label: 'Require Email Verification', val: emailVerify, set: setEmailVerify },
                                { label: 'Require Phone Verification', val: phoneVerify, set: setPhoneVerify },
                            ].map((opt) => (
                                <div
                                    key={opt.label}
                                    className="flex items-center justify-between rounded-lg border border-slate-200 px-4 py-3"
                                >
                                    <span className="text-sm font-medium text-slate-800">{opt.label}</span>
                                    <StatusToggle
                                        checked={opt.val}
                                        label={opt.label}
                                        onToggle={async (next) => opt.set(next)}
                                    />
                                </div>
                            ))}
                        </FormSection>

                        <div className="flex justify-end">
                            <button
                                type="submit"
                                disabled={savingLoginUrls}
                                className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                            >
                                {savingLoginUrls ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                                Save Login URLs &amp; Auth
                            </button>
                        </div>
                    </form>
                )}
            </div>
        </AdminShell>
    );
}
