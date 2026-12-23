import { Head, router, usePage } from '@inertiajs/react';
import axios from 'axios';
import {
    Activity,
    AlertTriangle,
    Bell,
    Bot,
    CheckCircle2,
    CreditCard,
    FlaskConical,
    HardDrive,
    KeyRound,
    Loader2,
    Mail,
    MapPin,
    MessageSquare,
    Save,
    Send,
    ShieldCheck,
    XCircle,
} from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { DataTable, type ColumnDef } from '@/components/ui/DataTable';
import { FormField, FormSection } from '@/components/ui/FormSection';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { StatusToggle } from '@/components/ui/StatusToggle';
import { useToast } from '@/components/ui/ToastProvider';
import { AdminShell } from '@/layouts/AdminShell';
import type { SharedPageProps } from '@/types';

type ThirdPartyTab =
    | 'payment'
    | 'sms'
    | 'mail'
    | 'notifications'
    | 'maps_storage'
    | 'openai'
    | 'analytics';

interface DiagnosticCheckItem {
    name: string;
    state: 'pass' | 'fail' | 'not_set' | 'skipped' | string;
    detail?: string | null;
}

interface DiagnosticResult {
    tone: 'success' | 'warning' | 'error';
    title: string;
    message: string;
    checks?: DiagnosticCheckItem[];
    timestamp: string;
}

interface GatewayRecord {
    key_name: string;
    label?: string;
    mode?: 'live' | 'test' | string;
    is_active?: boolean | number;
    additional_data?: {
        gateway_title?: string;
        gateway_image?: string;
    } | null;
    live_values?: Record<string, unknown>;
    test_values?: Record<string, unknown>;
}

interface SmsGatewayRecord {
    key_name: string;
    label?: string;
    is_active?: boolean | number;
    live_values?: Record<string, unknown>;
}

interface NotificationGateRow {
    id: string | number;
    key: string;
    title?: string;
    user_type?: 'customer' | 'store' | 'deliveryman' | 'admin' | string;
    type?: 'customer' | 'store' | 'deliveryman' | 'admin' | 'provider' | string;
    push_notification_status?: boolean | number | string | null;
    mail_status?: boolean | number | string | null;
    sms_status?: boolean | number | string | null;
}

interface EmailTemplateRow {
    id: number;
    type: string;
    email_type: string;
    title?: string;
    status: boolean | number;
}

interface AnalyticScriptRow {
    id?: number;
    name?: string;
    type: string;
    label?: string;
    script_id?: string;
    script?: string;
    is_active: boolean | number;
}

interface ThirdPartyProps {
    activeTab?: ThirdPartyTab | string;
    addonSettings?: Array<{
        id?: string;
        key_name: string;
        settings_type: 'payment_config' | 'sms_config' | string;
        mode?: string;
        is_active?: boolean | number;
        has_live_values?: boolean;
        has_test_values?: boolean;
    }>;
    paymentGateways?: GatewayRecord[];
    smsGateways?: SmsGatewayRecord[];
    firebaseOtp?: {
        firebase_otp_verification?: boolean | number;
        firebase_web_api_key?: string;
    };
    thirdPartyFlags?: {
        map_configured?: boolean;
        recaptcha_status?: boolean;
        firebase_otp_status?: boolean;
        storage_driver?: string;
    };
    mailConfig?: {
        status?: boolean | number;
        name?: string;
        host?: string;
        driver?: string;
        port?: string;
        username?: string;
        email_id?: string;
        encryption?: string;
        password?: string;
    };
    emailTemplates?: EmailTemplateRow[];
    fcmConfig?: {
        push_notification_key?: string;
        project_id?: string;
        projectId?: string;
        service_file_content?: string;
    };
    notificationSettings?: NotificationGateRow[];
    notificationGates?: NotificationGateRow[];
    mapConfig?: {
        map_api_key?: string;
        map_api_key_server?: string;
        has_server_key?: boolean;
        map_id?: string;
    };
    storageConfig?: {
        active_disk?: 'local' | 's3' | string;
        s3?: {
            key?: string;
            secret?: string;
            region?: string;
            bucket?: string;
            url?: string;
            end_point?: string;
        };
    };
    socialLogin?: Array<{
        login_medium: string;
        client_id?: string;
        client_secret?: string;
        status?: boolean | number | string;
    }>;
    recaptcha?: {
        status?: boolean | number;
        site_key?: string;
        secret_key?: string;
    };
    openAiConfig?: {
        OPENAI_ORGANIZATION?: string;
        OPENAI_MODEL?: string;
        status?: boolean | number;
        has_api_key?: boolean;
    };
    openAi?: {
        status?: boolean | number;
        api_key?: string;
        organization?: string;
        model?: string;
    };
    analyticScripts?: AnalyticScriptRow[];
}

const DEFAULT_GATEWAYS: GatewayRecord[] = [
    { key_name: 'stripe', label: 'Stripe (Cards / PayNow)', mode: 'test', is_active: 0, live_values: { api_key: '', published_key: '' } },
    { key_name: 'hitpay', label: 'HitPay (PayNow QR / SG)', mode: 'test', is_active: 0, live_values: { api_key: '', salt: '' } },
    { key_name: 'paypal', label: 'PayPal', mode: 'test', is_active: 0, live_values: { client_id: '', client_secret: '' } },
    { key_name: 'razorpay', label: 'Razorpay', mode: 'test', is_active: 0, live_values: { api_key: '', api_secret: '' } },
];

const DEFAULT_SMS_GATEWAYS: SmsGatewayRecord[] = [
    { key_name: 'twilio', label: 'Twilio SMS', is_active: 0, live_values: { sid: '', token: '', from: '' } },
    { key_name: 'nexmo', label: 'Vonage / Nexmo', is_active: 0, live_values: { api_key: '', api_secret: '', from: '' } },
    { key_name: '2factor', label: '2Factor', is_active: 0, live_values: { api_key: '' } },
    { key_name: 'msg91', label: 'MSG91', is_active: 0, live_values: { template_id: '', auth_key: '' } },
];

const DEFAULT_ANALYTICS: AnalyticScriptRow[] = [
    { id: 1, type: 'google_analytics', label: 'Google Analytics 4 (GA4)', script_id: '', is_active: 0 },
    { id: 2, type: 'google_tag_manager', label: 'Google Tag Manager', script_id: '', is_active: 0 },
    { id: 3, type: 'facebook_pixel', label: 'Meta / Facebook Pixel', script_id: '', is_active: 0 },
    { id: 4, type: 'tiktok_pixel', label: 'TikTok Pixel', script_id: '', is_active: 0 },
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

function parseDiagnosticResponse(raw: unknown, title: string): DiagnosticResult {
    const now = new Date().toLocaleTimeString('en-SG');
    if (raw && typeof raw === 'object') {
        const obj = raw as Record<string, unknown>;
        const checksRaw = obj.results ?? obj.checks ?? obj.gateways;
        const checks: DiagnosticCheckItem[] = [];

        if (Array.isArray(checksRaw)) {
            checksRaw.forEach((item, idx) => {
                if (item && typeof item === 'object') {
                    const row = item as Record<string, unknown>;
                    checks.push({
                        name: String(row.name ?? row.gateway ?? row.label ?? `Check #${idx + 1}`),
                        state: String(row.state ?? (row.ok ? 'pass' : 'fail')),
                        detail: row.detail ? String(row.detail) : row.message ? String(row.message) : null,
                    });
                }
            });
        } else if (checksRaw && typeof checksRaw === 'object') {
            Object.entries(checksRaw as Record<string, unknown>).forEach(([k, v]) => {
                if (v && typeof v === 'object') {
                    const row = v as Record<string, unknown>;
                    checks.push({
                        name: k.replace(/_/g, ' '),
                        state: String(row.state ?? 'pass'),
                        detail: row.detail ? String(row.detail) : null,
                    });
                }
            });
        }

        const explicitOk =
            obj.ok === true ||
            obj.status === 'success' ||
            obj.success === 1 ||
            obj.success === true;
        const hasFail =
            obj.ok === false ||
            obj.status === 'error' ||
            obj.success === 2 ||
            checks.some((c) => c.state === 'fail');

        const message = String(
            obj.message ??
                (hasFail
                    ? 'One or more diagnostic checks reported issues.'
                    : explicitOk
                      ? 'All configured checks passed.'
                      : 'Diagnostic completed.'),
        );

        return {
            tone: hasFail ? 'error' : explicitOk || checks.every((c) => c.state === 'pass') ? 'success' : 'warning',
            title,
            message,
            checks: checks.length > 0 ? checks : undefined,
            timestamp: now,
        };
    }

    return {
        tone: 'success',
        title,
        message: 'Diagnostic request completed.',
        timestamp: now,
    };
}

function DiagnosticBanner({ result, onDismiss }: { result: DiagnosticResult | null; onDismiss: () => void }) {
    if (!result) return null;
    const toneCls =
        result.tone === 'success'
            ? 'border-emerald-200 bg-emerald-50 text-emerald-950'
            : result.tone === 'warning'
              ? 'border-amber-200 bg-amber-50 text-amber-950'
              : 'border-rose-200 bg-rose-50 text-rose-950';

    const Icon =
        result.tone === 'success' ? CheckCircle2 : result.tone === 'warning' ? AlertTriangle : XCircle;
    const iconCls =
        result.tone === 'success' ? 'text-emerald-600' : result.tone === 'warning' ? 'text-amber-600' : 'text-rose-600';

    return (
        <div role="status" className={`rounded-xl border p-4 shadow-xs ${toneCls}`}>
            <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                    <Icon className={`h-5 w-5 shrink-0 mt-0.5 ${iconCls}`} />
                    <div>
                        <p className="text-sm font-semibold">
                            {result.title} <span className="ml-2 text-xs font-normal opacity-70">({result.timestamp})</span>
                        </p>
                        <p className="mt-0.5 text-xs">{result.message}</p>
                        {result.checks && result.checks.length > 0 && (
                            <div className="mt-3 flex flex-wrap gap-2">
                                {result.checks.map((chk, idx) => (
                                    <div
                                        key={idx}
                                        className="inline-flex items-center gap-1.5 rounded-lg bg-white/80 px-2.5 py-1 text-xs border border-black/10"
                                    >
                                        <StatusBadge
                                            status={
                                                chk.state === 'pass'
                                                    ? 'approved'
                                                    : chk.state === 'fail'
                                                      ? 'denied'
                                                      : 'pending'
                                            }
                                            label={chk.state.toUpperCase()}
                                        />
                                        <span className="font-medium capitalize">{chk.name}</span>
                                        {chk.detail && <span className="text-slate-500">— {chk.detail}</span>}
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
                <button
                    type="button"
                    onClick={onDismiss}
                    className="text-xs font-medium opacity-70 hover:opacity-100"
                >
                    Dismiss
                </button>
            </div>
        </div>
    );
}

export default function ThirdParty({
    activeTab,
    addonSettings = [],
    paymentGateways,
    smsGateways,
    firebaseOtp = {},
    thirdPartyFlags,
    mailConfig = {},
    emailTemplates = [],
    fcmConfig = {},
    notificationSettings,
    notificationGates = [],
    mapConfig = {},
    storageConfig = {},
    socialLogin = [],
    recaptcha = {},
    openAiConfig,
    openAi = {},
    analyticScripts,
}: ThirdPartyProps) {
    const page = usePage<SharedPageProps>();
    const toast = useToast();

    const initialTab: ThirdPartyTab = useMemo(() => {
        if (activeTab === 'sms' || page.url.includes('sms-module')) return 'sms';
        if (activeTab === 'mail' || activeTab === 'email' || page.url.includes('mail-config') || page.url.includes('email-setup')) {
            return 'mail';
        }
        if (
            activeTab === 'notifications' ||
            activeTab === 'notification' ||
            page.url.includes('notification-setup') ||
            page.url.includes('fcm')
        ) {
            return 'notifications';
        }
        if (
            activeTab === 'maps_storage' ||
            page.url.includes('config-setup') ||
            page.url.includes('storage-connection') ||
            page.url.includes('recaptcha') ||
            page.url.includes('social-login')
        ) {
            return 'maps_storage';
        }
        if (activeTab === 'openai' || page.url.includes('open-ai')) return 'openai';
        if (activeTab === 'analytics' || page.url.includes('analytic-setup')) return 'analytics';
        return 'payment';
    }, [activeTab, page.url]);

    const [tab, setTab] = useState<ThirdPartyTab>(initialTab);
    const [diagResult, setDiagResult] = useState<DiagnosticResult | null>(null);
    const [runningTestKey, setRunningTestKey] = useState<string | null>(null);

    const derivedGateways: GatewayRecord[] = useMemo(() => {
        if (paymentGateways && paymentGateways.length > 0) return paymentGateways;
        const fromAddons = addonSettings
            .filter((s) => s.settings_type === 'payment_config')
            .map((s) => ({
                key_name: s.key_name,
                label: s.key_name.replace(/_/g, ' '),
                mode: s.mode ?? 'test',
                is_active: s.is_active ? 1 : 0,
                live_values: { api_key: '', api_secret: '' },
            }));
        return fromAddons.length > 0 ? fromAddons : DEFAULT_GATEWAYS;
    }, [paymentGateways, addonSettings]);

    const derivedSms: SmsGatewayRecord[] = useMemo(() => {
        if (smsGateways && smsGateways.length > 0) return smsGateways;
        const fromAddons = addonSettings
            .filter((s) => s.settings_type === 'sms_config')
            .map((s) => ({
                key_name: s.key_name,
                label: s.key_name.replace(/_/g, ' '),
                is_active: s.is_active ? 1 : 0,
                live_values: { api_key: '', token: '' },
            }));
        return fromAddons.length > 0 ? fromAddons : DEFAULT_SMS_GATEWAYS;
    }, [smsGateways, addonSettings]);

    // 1. Payment Gateways
    const [gateways, setGateways] = useState<GatewayRecord[]>(derivedGateways);
    const [savingGateway, setSavingGateway] = useState<string | null>(null);

    // 2. SMS & Firebase OTP
    const [smsList, setSmsList] = useState<SmsGatewayRecord[]>(derivedSms);
    const [testSmsPhone, setTestSmsPhone] = useState('');
    const [fbOtpEnabled, setFbOtpEnabled] = useState(
        Boolean(thirdPartyFlags?.firebase_otp_status ?? Number(firebaseOtp.firebase_otp_verification ?? 0)),
    );
    const [fbWebApiKey, setFbWebApiKey] = useState(firebaseOtp.firebase_web_api_key ?? '');
    const [savingSms, setSavingSms] = useState<string | null>(null);

    // 3. Mail & Email Templates
    const [mailStatus, setMailStatus] = useState(Boolean(Number(mailConfig.status ?? 0)));
    const [mailerName, setMailerName] = useState(mailConfig.name ?? 'Dawood Provision Mailer');
    const [mailDriver, setMailDriver] = useState(mailConfig.driver ?? 'smtp');
    const [mailHost, setMailHost] = useState(mailConfig.host ?? 'smtp.mailgun.org');
    const [mailPort, setMailPort] = useState(mailConfig.port ?? '587');
    const [mailUser, setMailUser] = useState(mailConfig.username ?? '');
    const [mailEmailId, setMailEmailId] = useState(mailConfig.email_id ?? 'noreply@dawoodprovision.sg');
    const [mailEncryption, setMailEncryption] = useState(mailConfig.encryption ?? 'tls');
    const [mailPassword, setMailPassword] = useState(mailConfig.password ?? '');
    const [testEmailAddress, setTestEmailAddress] = useState('');
    const [savingMail, setSavingMail] = useState(false);

    // 4. FCM & Notification Gates
    const [fcmKey, setFcmKey] = useState(fcmConfig.push_notification_key ?? '');
    const [fcmProjectId, setFcmProjectId] = useState(fcmConfig.projectId ?? fcmConfig.project_id ?? '');
    const [fcmJson, setFcmJson] = useState(fcmConfig.service_file_content ?? '');
    const [savingFcm, setSavingFcm] = useState(false);
    const resolvedNotificationRows = notificationSettings ?? notificationGates;

    // 5. Maps, Storage, Social Login & reCAPTCHA
    const [mapKeyClient, setMapKeyClient] = useState(mapConfig.map_api_key ?? '');
    const [mapKeyServer, setMapKeyServer] = useState(mapConfig.map_api_key_server ?? '');
    const [mapId, setMapId] = useState(mapConfig.map_id ?? '');
    const [storageDisk, setStorageDisk] = useState<'local' | 's3'>(
        (thirdPartyFlags?.storage_driver ?? storageConfig.active_disk) === 's3' ? 's3' : 'local',
    );
    const [s3Key, setS3Key] = useState(storageConfig.s3?.key ?? '');
    const [s3Secret, setS3Secret] = useState(storageConfig.s3?.secret ?? '');
    const [s3Region, setS3Region] = useState(storageConfig.s3?.region ?? 'ap-southeast-1');
    const [s3Bucket, setS3Bucket] = useState(storageConfig.s3?.bucket ?? '');
    const [s3Url, setS3Url] = useState(storageConfig.s3?.url ?? '');
    const [s3Endpoint, setS3Endpoint] = useState(storageConfig.s3?.end_point ?? '');
    const [recaptchaStatus, setRecaptchaStatus] = useState(
        Boolean(thirdPartyFlags?.recaptcha_status ?? Number(recaptcha.status ?? 0)),
    );
    const [recaptchaSiteKey, setRecaptchaSiteKey] = useState(recaptcha.site_key ?? '');
    const [recaptchaSecretKey, setRecaptchaSecretKey] = useState(recaptcha.secret_key ?? '');
    const [savingMapsStorage, setSavingMapsStorage] = useState<string | null>(null);

    // 6. OpenAI
    const [openAiStatus, setOpenAiStatus] = useState(
        Boolean(Number(openAiConfig?.status ?? openAi.status ?? 0)),
    );
    const [openAiKey, setOpenAiKey] = useState(openAi.api_key ?? (openAiConfig?.has_api_key ? '********' : ''));
    const [openAiOrg, setOpenAiOrg] = useState(openAiConfig?.OPENAI_ORGANIZATION ?? openAi.organization ?? '');
    const [openAiModel, setOpenAiModel] = useState(openAiConfig?.OPENAI_MODEL ?? openAi.model ?? 'gpt-4o-mini');
    const [savingOpenAi, setSavingOpenAi] = useState(false);

    // 7. Analytic Scripts
    const [scripts, setScripts] = useState<AnalyticScriptRow[]>(
        analyticScripts && analyticScripts.length > 0 ? analyticScripts : DEFAULT_ANALYTICS,
    );
    const [savingAnalytic, setSavingAnalytic] = useState(false);

    // Generic Diagnostic Runner
    const runDiagnostic = async (
        key: string,
        title: string,
        requestFn: () => Promise<unknown>,
    ) => {
        setRunningTestKey(key);
        setDiagResult(null);
        try {
            const data = await requestFn();
            const parsed = parseDiagnosticResponse(data, title);
            setDiagResult(parsed);
            if (parsed.tone === 'success') {
                toast.success(title, parsed.message);
            } else if (parsed.tone === 'warning') {
                toast.warning(title, parsed.message);
            } else {
                toast.error(title, parsed.message);
            }
        } catch (err) {
            const msg = extractAxiosError(err, 'Diagnostic check failed.');
            setDiagResult({
                tone: 'error',
                title,
                message: msg,
                timestamp: new Date().toLocaleTimeString('en-SG'),
            });
            toast.error(title, msg);
        } finally {
            setRunningTestKey(null);
        }
    };

    const savePaymentGateway = async (gw: GatewayRecord) => {
        setSavingGateway(gw.key_name);
        try {
            await axios.post('/admin/business-settings/third-party/addon-setting/update', {
                key_name: gw.key_name,
                settings_type: 'payment_config',
                mode: gw.mode ?? 'test',
                is_active: Boolean(Number(gw.is_active)),
                live_values: gw.live_values ?? {},
                test_values: gw.live_values ?? {},
                additional_data: gw.additional_data ?? { gateway_title: gw.label ?? gw.key_name },
            });
            toast.success(`${gw.label ?? gw.key_name} saved`);
            router.reload();
        } catch (err) {
            toast.error('Save failed', extractAxiosError(err, 'Unable to update payment gateway.'));
        } finally {
            setSavingGateway(null);
        }
    };

    const saveSmsGateway = async (sms: SmsGatewayRecord) => {
        setSavingSms(sms.key_name);
        try {
            await axios.post('/admin/business-settings/third-party/addon-setting/update', {
                key_name: sms.key_name,
                settings_type: 'sms_config',
                mode: 'live',
                is_active: Boolean(Number(sms.is_active)),
                live_values: sms.live_values ?? {},
            });
            toast.success(`${sms.label ?? sms.key_name} saved`);
            router.reload();
        } catch (err) {
            toast.error('Save failed', extractAxiosError(err, 'Unable to update SMS gateway.'));
        } finally {
            setSavingSms(null);
        }
    };

    const saveFirebaseOtp = async (e: FormEvent) => {
        e.preventDefault();
        setSavingSms('firebase_otp');
        try {
            await axios.post('/admin/business-settings/business-setup', {
                firebase_otp_verification: fbOtpEnabled ? 1 : 0,
                firebase_web_api_key: fbWebApiKey,
            });
            toast.success('Firebase OTP settings saved');
        } catch (err) {
            toast.error('Save failed', extractAxiosError(err, 'Unable to save Firebase OTP config.'));
        } finally {
            setSavingSms(null);
        }
    };

    const saveMailSettings = async (e: FormEvent) => {
        e.preventDefault();
        setSavingMail(true);
        try {
            await axios.post('/admin/business-settings/email-setup', {
                status: mailStatus ? 1 : 0,
                name: mailerName,
                driver: mailDriver,
                host: mailHost,
                port: Number(mailPort || 587),
                username: mailUser,
                email_id: mailEmailId,
                encryption: mailEncryption,
                password: mailPassword,
            });
            toast.success('SMTP Mail configuration saved');
        } catch (err) {
            toast.error('Save failed', extractAxiosError(err, 'Unable to save SMTP config.'));
        } finally {
            setSavingMail(false);
        }
    };

    const toggleNotificationGate = async (
        row: NotificationGateRow,
        channel: 'push_notification' | 'mail' | 'sms',
    ) => {
        await axios.post('/admin/business-settings/third-party/notification-status-change', {
            id: typeof row.id === 'number' ? row.id : undefined,
            key: row.key,
            type: row.type ?? row.user_type ?? 'customer',
            channel,
        });
        toast.success(`Updated ${channel.replace('_', ' ')} for ${row.title ?? row.key}`);
        router.reload();
    };

    const saveFcmSettings = async (e: FormEvent) => {
        e.preventDefault();
        setSavingFcm(true);
        try {
            await axios.post('/admin/business-settings/third-party/fcm-update', {
                push_notification_key: fcmKey,
                projectId: fcmProjectId,
                service_file_content: fcmJson,
            });
            toast.success('FCM credentials updated');
        } catch (err) {
            toast.error('Save failed', extractAxiosError(err, 'Unable to save FCM config.'));
        } finally {
            setSavingFcm(false);
        }
    };

    const saveMaps = async (e: FormEvent) => {
        e.preventDefault();
        setSavingMapsStorage('maps');
        try {
            const { data } = await axios.post('/admin/business-settings/third-party/config-update', {
                map_api_key: mapKeyClient,
                map_api_key_server: mapKeyServer,
                map_id: mapId,
            });
            if (data?.mapConfig?.has_server_key && mapKeyServer.trim() !== '') {
                setMapKeyServer('********');
            }
            toast.success('Google Maps API keys saved');
        } catch (err) {
            toast.error('Save failed', extractAxiosError(err, 'Unable to save Maps API keys.'));
        } finally {
            setSavingMapsStorage(null);
        }
    };

    const saveStorage = async (e: FormEvent) => {
        e.preventDefault();
        setSavingMapsStorage('storage');
        try {
            await axios.post('/admin/business-settings/third-party/storage-update', {
                local_storage: storageDisk === 'local' ? 1 : 0,
                '3rd_party_storage': storageDisk === 's3' ? 1 : 0,
                s3_credential: {
                    key: s3Key,
                    secret: s3Secret,
                    region: s3Region,
                    bucket: s3Bucket,
                    url: s3Url,
                    end_point: s3Endpoint,
                },
            });
            toast.success('Storage connection saved');
        } catch (err) {
            toast.error('Save failed', extractAxiosError(err, 'Unable to update storage settings.'));
        } finally {
            setSavingMapsStorage(null);
        }
    };

    const saveRecaptcha = async (e: FormEvent) => {
        e.preventDefault();
        setSavingMapsStorage('recaptcha');
        try {
            await axios.post('/admin/business-settings/third-party/recaptcha-update', {
                recaptcha: {
                    status: recaptchaStatus ? 1 : 0,
                    site_key: recaptchaSiteKey,
                    secret_key: recaptchaSecretKey,
                },
            });
            toast.success('reCAPTCHA settings saved');
        } catch (err) {
            toast.error('Save failed', extractAxiosError(err, 'Unable to update reCAPTCHA.'));
        } finally {
            setSavingMapsStorage(null);
        }
    };

    const saveOpenAi = async (e: FormEvent) => {
        e.preventDefault();
        setSavingOpenAi(true);
        try {
            await axios.post('/admin/business-settings/open-ai', {
                status: openAiStatus,
                OPENAI_API_KEY: openAiKey,
                OPENAI_ORGANIZATION: openAiOrg,
                OPENAI_MODEL: openAiModel,
            });
            toast.success('OpenAI configuration saved');
        } catch (err) {
            toast.error('Save failed', extractAxiosError(err, 'Unable to save OpenAI settings.'));
        } finally {
            setSavingOpenAi(false);
        }
    };

    const saveAnalyticScripts = async (e: FormEvent) => {
        e.preventDefault();
        setSavingAnalytic(true);
        try {
            for (const scr of scripts) {
                await axios.post('/admin/business-settings/marketing/analytic-store', {
                    id: scr.id,
                    name: scr.name ?? scr.label ?? scr.type,
                    type: scr.type,
                    script_id: scr.script_id ?? '',
                    script: scr.script ?? '',
                    is_active: Boolean(Number(scr.is_active)),
                });
            }
            toast.success('Analytic scripts saved');
        } catch (err) {
            toast.error('Save failed', extractAxiosError(err, 'Unable to save analytic scripts.'));
        } finally {
            setSavingAnalytic(false);
        }
    };

    const isGateChecked = (val: boolean | number | string | null | undefined): boolean => {
        if (typeof val === 'string') return val === 'active' || val === '1' || val === 'true';
        return Boolean(Number(val ?? 0));
    };

    const notificationColumns: ColumnDef<NotificationGateRow>[] = [
        {
            id: 'title',
            header: 'Event / Notification',
            accessor: (row) => (
                <div>
                    <p className="font-semibold text-slate-900">{row.title ?? row.key.replace(/_/g, ' ')}</p>
                    <p className="text-xs text-slate-500 capitalize">{row.type ?? row.user_type ?? 'system'}</p>
                </div>
            ),
        },
        {
            id: 'push',
            header: 'Push (FCM)',
            align: 'center',
            accessor: (row) =>
                row.push_notification_status === null ||
                row.push_notification_status === undefined ||
                row.push_notification_status === 'disable' ? (
                    <span className="text-xs text-slate-400">N/A</span>
                ) : (
                    <div className="flex justify-center">
                        <StatusToggle
                            checked={isGateChecked(row.push_notification_status)}
                            label={`Push ${row.key}`}
                            onToggle={() => toggleNotificationGate(row, 'push_notification')}
                        />
                    </div>
                ),
        },
        {
            id: 'mail',
            header: 'Email',
            align: 'center',
            accessor: (row) =>
                row.mail_status === null || row.mail_status === undefined || row.mail_status === 'disable' ? (
                    <span className="text-xs text-slate-400">N/A</span>
                ) : (
                    <div className="flex justify-center">
                        <StatusToggle
                            checked={isGateChecked(row.mail_status)}
                            label={`Mail ${row.key}`}
                            onToggle={() => toggleNotificationGate(row, 'mail')}
                        />
                    </div>
                ),
        },
        {
            id: 'sms',
            header: 'SMS',
            align: 'center',
            accessor: (row) =>
                row.sms_status === null || row.sms_status === undefined || row.sms_status === 'disable' ? (
                    <span className="text-xs text-slate-400">N/A</span>
                ) : (
                    <div className="flex justify-center">
                        <StatusToggle
                            checked={isGateChecked(row.sms_status)}
                            label={`SMS ${row.key}`}
                            onToggle={() => toggleNotificationGate(row, 'sms')}
                        />
                    </div>
                ),
        },
    ];

    const tabs: Array<{ key: ThirdPartyTab; label: string; icon: typeof CreditCard }> = [
        { key: 'payment', label: 'Payment Gateways', icon: CreditCard },
        { key: 'sms', label: 'SMS & Firebase OTP', icon: MessageSquare },
        { key: 'mail', label: 'Mail & Templates', icon: Mail },
        { key: 'notifications', label: 'Notification Gates & FCM', icon: Bell },
        { key: 'maps_storage', label: 'Maps, S3, Social & reCAPTCHA', icon: MapPin },
        { key: 'openai', label: 'OpenAI', icon: Bot },
        { key: 'analytics', label: 'Analytic Scripts', icon: Activity },
    ];

    return (
        <AdminShell
            title="Third-Party Gateways & Diagnostics"
            subtitle="Configure payment processors, SMS/SMTP mail, FCM push, Google Maps, S3 storage, OpenAI, analytics, and run live connection diagnostics."
        >
            <Head title="Third-Party Settings & Diagnostics" />

            <div className="space-y-5">
                {/* Inline Diagnostic Result Banner */}
                <DiagnosticBanner result={diagResult} onDismiss={() => setDiagResult(null)} />

                {/* Tab Navigation */}
                <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
                    {tabs.map((t) => {
                        const Icon = t.icon;
                        const active = tab === t.key;
                        return (
                            <button
                                key={t.key}
                                type="button"
                                onClick={() => setTab(t.key)}
                                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                                    active
                                        ? 'bg-teal-700 text-white'
                                        : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                                }`}
                            >
                                <Icon className="h-3.5 w-3.5" />
                                {t.label}
                            </button>
                        );
                    })}
                </div>

                {/* 1. Payment Gateways + Test Run */}
                {tab === 'payment' && (
                    <div className="space-y-5">
                        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                            <div>
                                <h2 className="text-sm font-semibold text-slate-900">Payment Gateway Live Diagnostics</h2>
                                <p className="text-xs text-slate-500">
                                    Verify Stripe, HitPay, PayPal, and other configured gateway credentials against live API endpoints.
                                </p>
                            </div>
                            <button
                                type="button"
                                disabled={runningTestKey === 'payment'}
                                onClick={() =>
                                    runDiagnostic('payment', 'Payment Gateway Diagnostics', async () => {
                                        const { data } = await axios.post(
                                            '/admin/business-settings/third-party/payment-method-test-run',
                                        );
                                        return data;
                                    })
                                }
                                className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                            >
                                {runningTestKey === 'payment' ? (
                                    <Loader2 className="h-4 w-4 animate-spin" />
                                ) : (
                                    <FlaskConical className="h-4 w-4 text-teal-400" />
                                )}
                                Run Payment Gateway Diagnostics
                            </button>
                        </div>

                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                            {gateways.map((gw, idx) => (
                                <div
                                    key={gw.key_name}
                                    className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4"
                                >
                                    <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                                        <div>
                                            <h3 className="text-sm font-semibold text-slate-900 capitalize">
                                                {gw.additional_data?.gateway_title ?? gw.label ?? gw.key_name.replace(/_/g, ' ')}
                                            </h3>
                                            <p className="text-xs text-slate-500 uppercase">{gw.key_name}</p>
                                        </div>
                                        <StatusToggle
                                            checked={Boolean(Number(gw.is_active))}
                                            label={`Toggle ${gw.key_name}`}
                                            onToggle={async (next) =>
                                                setGateways((prev) =>
                                                    prev.map((item, i) => (i === idx ? { ...item, is_active: next ? 1 : 0 } : item)),
                                                )
                                            }
                                        />
                                    </div>

                                    <FormField name={`gw_mode_${gw.key_name}`} label="Environment Mode">
                                        <select
                                            value={gw.mode ?? 'test'}
                                            onChange={(e) =>
                                                setGateways((prev) =>
                                                    prev.map((item, i) => (i === idx ? { ...item, mode: e.target.value } : item)),
                                                )
                                            }
                                            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                                        >
                                            <option value="test">Test / Sandbox</option>
                                            <option value="live">Live Production</option>
                                        </select>
                                    </FormField>

                                    {Object.entries(gw.live_values ?? {}).map(([fieldKey, fieldVal]) => (
                                        <FormField
                                            key={fieldKey}
                                            name={`gw_${gw.key_name}_${fieldKey}`}
                                            label={fieldKey.replace(/_/g, ' ').toUpperCase()}
                                        >
                                            <input
                                                type={/secret|salt|key|token/i.test(fieldKey) ? 'password' : 'text'}
                                                value={String(fieldVal ?? '')}
                                                onChange={(e) =>
                                                    setGateways((prev) =>
                                                        prev.map((item, i) =>
                                                            i === idx
                                                                ? {
                                                                      ...item,
                                                                      live_values: {
                                                                          ...(item.live_values ?? {}),
                                                                          [fieldKey]: e.target.value,
                                                                      },
                                                                  }
                                                                : item,
                                                        ),
                                                    )
                                                }
                                                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-teal-700 focus:outline-none"
                                            />
                                        </FormField>
                                    ))}

                                    <div className="flex justify-end pt-1">
                                        <button
                                            type="button"
                                            disabled={savingGateway === gw.key_name}
                                            onClick={() => savePaymentGateway(gw)}
                                            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                                        >
                                            {savingGateway === gw.key_name ? (
                                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                            ) : (
                                                <Save className="h-3.5 w-3.5" />
                                            )}
                                            Save Gateway
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                {/* 2. SMS Gateways & Firebase OTP */}
                {tab === 'sms' && (
                    <div className="space-y-5">
                        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs flex flex-wrap items-center justify-between gap-3">
                            <div>
                                <h2 className="text-sm font-semibold text-slate-900">SMS Gateway Delivery Test</h2>
                                <p className="text-xs text-slate-500">Send a 6-digit OTP verification SMS using your active gateway.</p>
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                                <input
                                    type="tel"
                                    value={testSmsPhone}
                                    onChange={(e) => setTestSmsPhone(e.target.value)}
                                    placeholder="+6591234567"
                                    className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm focus:border-teal-700 focus:outline-none"
                                />
                                <button
                                    type="button"
                                    disabled={runningTestKey === 'sms' || !testSmsPhone.trim()}
                                    onClick={() =>
                                        runDiagnostic('sms', 'SMS Gateway Test', async () => {
                                            const { data } = await axios.post(
                                                '/admin/business-settings/third-party/sms-test-send',
                                                { phone: testSmsPhone.trim() },
                                            );
                                            return data;
                                        })
                                    }
                                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                                >
                                    {runningTestKey === 'sms' ? (
                                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                    ) : (
                                        <Send className="h-3.5 w-3.5 text-teal-400" />
                                    )}
                                    Send Test SMS
                                </button>
                            </div>
                        </div>

                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                            {smsList.map((sms, idx) => (
                                <div key={sms.key_name} className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
                                    <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                                        <h3 className="text-sm font-semibold text-slate-900 capitalize">
                                            {sms.label ?? sms.key_name}
                                        </h3>
                                        <StatusToggle
                                            checked={Boolean(Number(sms.is_active))}
                                            label={`Toggle ${sms.key_name}`}
                                            onToggle={async (next) =>
                                                setSmsList((prev) =>
                                                    prev.map((item, i) => (i === idx ? { ...item, is_active: next ? 1 : 0 } : item)),
                                                )
                                            }
                                        />
                                    </div>
                                    {Object.entries(sms.live_values ?? {}).map(([k, v]) => (
                                        <FormField key={k} name={`sms_${sms.key_name}_${k}`} label={k.replace(/_/g, ' ').toUpperCase()}>
                                            <input
                                                type={/token|secret|key/i.test(k) ? 'password' : 'text'}
                                                value={String(v ?? '')}
                                                onChange={(e) =>
                                                    setSmsList((prev) =>
                                                        prev.map((item, i) =>
                                                            i === idx
                                                                ? {
                                                                      ...item,
                                                                      live_values: { ...(item.live_values ?? {}), [k]: e.target.value },
                                                                  }
                                                                : item,
                                                        ),
                                                    )
                                                }
                                                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-teal-700 focus:outline-none"
                                            />
                                        </FormField>
                                    ))}
                                    <div className="flex justify-end pt-1">
                                        <button
                                            type="button"
                                            disabled={savingSms === sms.key_name}
                                            onClick={() => saveSmsGateway(sms)}
                                            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                                        >
                                            {savingSms === sms.key_name ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                                            Save {sms.key_name}
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </div>

                        <form onSubmit={saveFirebaseOtp}>
                            <FormSection
                                title="Firebase Phone OTP Verification"
                                description="Fallback / primary Firebase Auth phone OTP verification key."
                                columns={2}
                            >
                                <div className="flex items-center justify-between rounded-lg border border-slate-200 px-4 py-3">
                                    <span className="text-sm font-medium text-slate-800">Enable Firebase OTP</span>
                                    <StatusToggle
                                        checked={fbOtpEnabled}
                                        label="Toggle Firebase OTP"
                                        onToggle={async (next) => setFbOtpEnabled(next)}
                                    />
                                </div>
                                <FormField name="firebase_web_api_key" label="Firebase Web API Key">
                                    <input
                                        id="firebase_web_api_key"
                                        type="password"
                                        value={fbWebApiKey}
                                        onChange={(e) => setFbWebApiKey(e.target.value)}
                                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                                    />
                                </FormField>
                                <div className="md:col-span-2 flex flex-wrap items-center justify-end gap-2">
                                    <button
                                        type="button"
                                        disabled={runningTestKey === 'firebase_otp'}
                                        onClick={() =>
                                            runDiagnostic('firebase_otp', 'Firebase OTP Diagnostics', async () => {
                                                const { data } = await axios.post(
                                                    '/admin/business-settings/third-party/firebase-otp-test-run',
                                                );
                                                return data;
                                            })
                                        }
                                        className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                                    >
                                        {runningTestKey === 'firebase_otp' ? (
                                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                        ) : (
                                            <FlaskConical className="h-3.5 w-3.5 text-teal-400" />
                                        )}
                                        Test Firebase OTP Key
                                    </button>
                                    <button
                                        type="submit"
                                        disabled={savingSms === 'firebase_otp'}
                                        className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                                    >
                                        <Save className="h-3.5 w-3.5" />
                                        Save Firebase OTP
                                    </button>
                                </div>
                            </FormSection>
                        </form>
                    </div>
                )}

                {/* 3. Mail & Email Templates */}
                {tab === 'mail' && (
                    <div className="space-y-5">
                        <form onSubmit={saveMailSettings}>
                            <FormSection
                                title="SMTP Mail Server Configuration"
                                description="Outbound transactional email configuration for order receipts, invoices, and password resets."
                                columns={3}
                            >
                                <div className="md:col-span-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 px-4 py-3">
                                    <div>
                                        <p className="text-sm font-medium text-slate-900">Enable Outbound Email</p>
                                        <p className="text-xs text-slate-500">Uses Laravel Symfony Mailer transport.</p>
                                    </div>
                                    <StatusToggle
                                        checked={mailStatus}
                                        label="Toggle Mail Config"
                                        onToggle={async (next) => {
                                            setMailStatus(next);
                                            await axios.post('/admin/business-settings/email-setup', {
                                                status: next,
                                            });
                                        }}
                                    />
                                </div>

                                <FormField name="mailer_name" label="Mailer Sender Name">
                                    <input
                                        id="mailer_name"
                                        type="text"
                                        value={mailerName}
                                        onChange={(e) => setMailerName(e.target.value)}
                                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                    />
                                </FormField>
                                <FormField name="mail_driver" label="Driver">
                                    <input
                                        id="mail_driver"
                                        type="text"
                                        value={mailDriver}
                                        onChange={(e) => setMailDriver(e.target.value)}
                                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                    />
                                </FormField>
                                <FormField name="mail_host" label="SMTP Host">
                                    <input
                                        id="mail_host"
                                        type="text"
                                        value={mailHost}
                                        onChange={(e) => setMailHost(e.target.value)}
                                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                    />
                                </FormField>
                                <FormField name="mail_port" label="SMTP Port">
                                    <input
                                        id="mail_port"
                                        type="text"
                                        value={mailPort}
                                        onChange={(e) => setMailPort(e.target.value)}
                                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                    />
                                </FormField>
                                <FormField name="mail_username" label="SMTP Username">
                                    <input
                                        id="mail_username"
                                        type="text"
                                        value={mailUser}
                                        onChange={(e) => setMailUser(e.target.value)}
                                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                    />
                                </FormField>
                                <FormField name="mail_email_id" label="From Email Address">
                                    <input
                                        id="mail_email_id"
                                        type="email"
                                        value={mailEmailId}
                                        onChange={(e) => setMailEmailId(e.target.value)}
                                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                    />
                                </FormField>
                                <FormField name="mail_encryption" label="Encryption">
                                    <select
                                        id="mail_encryption"
                                        value={mailEncryption}
                                        onChange={(e) => setMailEncryption(e.target.value)}
                                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                                    >
                                        <option value="tls">TLS</option>
                                        <option value="ssl">SSL</option>
                                        <option value="none">None</option>
                                    </select>
                                </FormField>
                                <FormField name="mail_password" label="SMTP Password" className="md:col-span-2">
                                    <input
                                        id="mail_password"
                                        type="password"
                                        value={mailPassword}
                                        onChange={(e) => setMailPassword(e.target.value)}
                                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                    />
                                </FormField>

                                <div className="md:col-span-3 flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
                                    <div className="flex items-center gap-2">
                                        <input
                                            type="email"
                                            value={testEmailAddress}
                                            onChange={(e) => setTestEmailAddress(e.target.value)}
                                            placeholder="recipient@example.com"
                                            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                        />
                                        <button
                                            type="button"
                                            disabled={runningTestKey === 'mail' || !testEmailAddress.trim()}
                                            onClick={() =>
                                                runDiagnostic('mail', 'SMTP Test Email', async () => {
                                                    const { data } = await axios.get(
                                                        '/admin/business-settings/third-party/send-mail',
                                                        { params: { email: testEmailAddress.trim() } },
                                                    );
                                                    return data;
                                                })
                                            }
                                            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                                        >
                                            {runningTestKey === 'mail' ? (
                                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                            ) : (
                                                <Send className="h-3.5 w-3.5 text-teal-400" />
                                            )}
                                            Send Test Email
                                        </button>
                                    </div>

                                    <button
                                        type="submit"
                                        disabled={savingMail}
                                        className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                                    >
                                        {savingMail ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                                        Save Mail Config
                                    </button>
                                </div>
                            </FormSection>
                        </form>

                        {emailTemplates.length > 0 && (
                            <FormSection title="Email Templates" description="Enable or disable automated email templates." columns={1}>
                                <div className="divide-y divide-slate-100">
                                    {emailTemplates.map((tpl) => (
                                        <div key={tpl.id} className="flex items-center justify-between py-2.5 text-sm">
                                            <div>
                                                <p className="font-medium text-slate-900 capitalize">
                                                    {tpl.title ?? tpl.email_type.replace(/_/g, ' ')}
                                                </p>
                                                <p className="text-xs text-slate-500 uppercase">{tpl.type}</p>
                                            </div>
                                            <StatusToggle
                                                checked={Boolean(Number(tpl.status))}
                                                label={`Toggle ${tpl.email_type}`}
                                                onToggle={async (next) => {
                                                    await axios.post('/admin/business-settings/email-setup', {
                                                        template_id: tpl.id,
                                                        template_status: next,
                                                    });
                                                    toast.success('Email template status updated');
                                                }}
                                            />
                                        </div>
                                    ))}
                                </div>
                            </FormSection>
                        )}
                    </div>
                )}

                {/* 4. Notification Gates & FCM */}
                {tab === 'notifications' && (
                    <div className="space-y-5">
                        <form onSubmit={saveFcmSettings}>
                            <FormSection
                                title="Firebase Cloud Messaging (FCM v1)"
                                description="Configure FCM service account JSON & server project ID for push notifications."
                                columns={2}
                            >
                                <FormField name="fcm_project_id" label="Firebase Project ID">
                                    <input
                                        id="fcm_project_id"
                                        type="text"
                                        value={fcmProjectId}
                                        onChange={(e) => setFcmProjectId(e.target.value)}
                                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                    />
                                </FormField>
                                <FormField name="fcm_key" label="Legacy Server Key / Topic Prefix">
                                    <input
                                        id="fcm_key"
                                        type="password"
                                        value={fcmKey}
                                        onChange={(e) => setFcmKey(e.target.value)}
                                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                    />
                                </FormField>
                                <FormField name="fcm_json" label="Service Account JSON Content" className="md:col-span-2">
                                    <textarea
                                        id="fcm_json"
                                        rows={5}
                                        value={fcmJson}
                                        onChange={(e) => setFcmJson(e.target.value)}
                                        placeholder='{"type": "service_account", ...}'
                                        className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
                                    />
                                </FormField>
                                <div className="md:col-span-2 flex justify-end">
                                    <button
                                        type="submit"
                                        disabled={savingFcm}
                                        className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                                    >
                                        {savingFcm ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                                        Save FCM Credentials
                                    </button>
                                </div>
                            </FormSection>
                        </form>

                        <DataTable
                            columns={notificationColumns}
                            data={resolvedNotificationRows}
                            emptyState={{
                                icon: <Bell className="h-8 w-8" />,
                                title: 'No notification gates loaded',
                                description: 'Notification gates control push, email, and SMS channels per order event.',
                            }}
                        />
                    </div>
                )}

                {/* 5. Maps, Storage, Social Login & reCAPTCHA */}
                {tab === 'maps_storage' && (
                    <div className="space-y-5">
                        {/* Google Maps */}
                        <form onSubmit={saveMaps}>
                            <FormSection
                                title="Google Maps Platform Keys"
                                description="Used for Singapore geocoding, distance matrix fees, and live delivery zone polygon drawing."
                                columns={3}
                            >
                                <FormField name="map_api_key" label="Client Browser API Key" hint="Used by browser maps. Restrict by HTTP referrer in Google Cloud.">
                                    <input
                                        id="map_api_key"
                                        type="text"
                                        value={mapKeyClient}
                                        onChange={(e) => setMapKeyClient(e.target.value)}
                                        placeholder="AIzaSy..."
                                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                                    />
                                </FormField>
                                <FormField name="map_api_key_server" label="Server API Key" hint="Used by backend geocoding & distance matrix. Restrict by IP address (not referrer).">
                                    <input
                                        id="map_api_key_server"
                                        type="password"
                                        value={mapKeyServer}
                                        onChange={(e) => setMapKeyServer(e.target.value)}
                                        placeholder={mapConfig.has_server_key ? 'Saved (enter new key to replace)' : 'AIzaSy...'}
                                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                                    />
                                </FormField>
                                <FormField name="map_id" label="Google Map Style ID" hint="Optional Cloud Map ID for vector map styling.">
                                    <input
                                        id="map_id"
                                        type="text"
                                        value={mapId}
                                        onChange={(e) => setMapId(e.target.value)}
                                        placeholder="Optional Google Map ID"
                                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                                    />
                                </FormField>
                                <div className="md:col-span-3 flex flex-wrap items-center justify-between gap-2">
                                    <span className="text-xs text-slate-500">
                                        {mapKeyServer.trim() !== ''
                                            ? 'Server key is present. Click Save Maps Config to persist changes, then run diagnostics.'
                                            : 'Admin Location Map Picker uses OpenStreetMap/Nominatim fallback until Google Maps keys are saved.'}
                                    </span>
                                    <div className="flex flex-wrap justify-end gap-2">
                                        <button
                                            type="button"
                                            disabled={runningTestKey === 'maps'}
                                            onClick={() =>
                                                runDiagnostic('maps', 'Google Maps Server Key Diagnostics', async () => {
                                                    const { data } = await axios.post(
                                                        '/admin/business-settings/third-party/config-test-run',
                                                        {
                                                            map_api_key: mapKeyClient,
                                                            map_api_key_server: mapKeyServer,
                                                        },
                                                    );
                                                    return data;
                                                })
                                            }
                                            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                                        >
                                        {runningTestKey === 'maps' ? (
                                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                        ) : (
                                            <FlaskConical className="h-3.5 w-3.5 text-teal-400" />
                                        )}
                                        Test Maps Server Key
                                    </button>
                                    <button
                                        type="submit"
                                        disabled={savingMapsStorage === 'maps'}
                                        className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                                    >
                                        <Save className="h-3.5 w-3.5" />
                                        Save Maps Config
                                    </button>
                                    </div>
                                </div>
                            </FormSection>
                        </form>

                        {/* Storage (Local / S3) */}
                        <form onSubmit={saveStorage}>
                            <FormSection
                                title="Media Storage Connection (Local / Amazon S3)"
                                description="Switch between local public disk and S3-compatible object storage."
                                columns={3}
                            >
                                <FormField name="storage_disk" label="Active Storage Driver" className="md:col-span-3">
                                    <div className="flex gap-3">
                                        {(['local', 's3'] as const).map((diskOpt) => (
                                            <button
                                                key={diskOpt}
                                                type="button"
                                                onClick={() => setStorageDisk(diskOpt)}
                                                className={`inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-xs font-semibold uppercase ${
                                                    storageDisk === diskOpt
                                                        ? 'border-teal-700 bg-teal-50 text-teal-800'
                                                        : 'border-slate-200 bg-white text-slate-600'
                                                }`}
                                            >
                                                <HardDrive className="h-4 w-4" />
                                                {diskOpt === 'local' ? 'Local Public Disk' : 'Amazon S3 / Compatible'}
                                            </button>
                                        ))}
                                    </div>
                                </FormField>

                                {storageDisk === 's3' && (
                                    <>
                                        <FormField name="s3_key" label="Access Key ID">
                                            <input
                                                id="s3_key"
                                                type="text"
                                                value={s3Key}
                                                onChange={(e) => setS3Key(e.target.value)}
                                                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                                            />
                                        </FormField>
                                        <FormField name="s3_secret" label="Secret Access Key">
                                            <input
                                                id="s3_secret"
                                                type="password"
                                                value={s3Secret}
                                                onChange={(e) => setS3Secret(e.target.value)}
                                                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                                            />
                                        </FormField>
                                        <FormField name="s3_region" label="Region">
                                            <input
                                                id="s3_region"
                                                type="text"
                                                value={s3Region}
                                                onChange={(e) => setS3Region(e.target.value)}
                                                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                                            />
                                        </FormField>
                                        <FormField name="s3_bucket" label="Bucket Name">
                                            <input
                                                id="s3_bucket"
                                                type="text"
                                                value={s3Bucket}
                                                onChange={(e) => setS3Bucket(e.target.value)}
                                                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                                            />
                                        </FormField>
                                        <FormField name="s3_url" label="Public Bucket URL">
                                            <input
                                                id="s3_url"
                                                type="url"
                                                value={s3Url}
                                                onChange={(e) => setS3Url(e.target.value)}
                                                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                            />
                                        </FormField>
                                        <FormField name="s3_endpoint" label="Custom Endpoint">
                                            <input
                                                id="s3_endpoint"
                                                type="url"
                                                value={s3Endpoint}
                                                onChange={(e) => setS3Endpoint(e.target.value)}
                                                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                            />
                                        </FormField>
                                    </>
                                )}

                                <div className="md:col-span-3 flex flex-wrap justify-end gap-2">
                                    <button
                                        type="button"
                                        disabled={runningTestKey === 'storage'}
                                        onClick={() =>
                                            runDiagnostic('storage', 'Storage Connection Diagnostics', async () => {
                                                const { data } = await axios.post(
                                                    '/admin/business-settings/third-party/storage-connection-test-run',
                                                );
                                                return data;
                                            })
                                        }
                                        className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                                    >
                                        {runningTestKey === 'storage' ? (
                                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                        ) : (
                                            <FlaskConical className="h-3.5 w-3.5 text-teal-400" />
                                        )}
                                        Test Storage Connection
                                    </button>
                                    <button
                                        type="submit"
                                        disabled={savingMapsStorage === 'storage'}
                                        className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                                    >
                                        <Save className="h-3.5 w-3.5" />
                                        Save Storage Config
                                    </button>
                                </div>
                            </FormSection>
                        </form>

                        {/* Social Login Diagnostics + Google reCAPTCHA */}
                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
                                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                                    <div>
                                        <h3 className="text-sm font-semibold text-slate-900">Social OAuth Providers</h3>
                                        <p className="text-xs text-slate-500">Google, Facebook &amp; Apple Sign-In status.</p>
                                    </div>
                                    <KeyRound className="h-4 w-4 text-teal-700" />
                                </div>
                                <div className="space-y-2">
                                    {(socialLogin.length > 0
                                        ? socialLogin
                                        : [
                                              { login_medium: 'google', status: 0 },
                                              { login_medium: 'facebook', status: 0 },
                                              { login_medium: 'apple', status: 0 },
                                          ]
                                    ).map((provider) => (
                                        <div
                                            key={provider.login_medium}
                                            className="flex items-center justify-between rounded-lg border border-slate-200 px-3.5 py-2.5 text-xs"
                                        >
                                            <span className="font-semibold capitalize text-slate-800">
                                                {provider.login_medium}
                                            </span>
                                            <StatusBadge
                                                status={Boolean(Number(provider.status)) ? 'approved' : 'offline'}
                                                label={Boolean(Number(provider.status)) ? 'Configured' : 'Inactive'}
                                            />
                                        </div>
                                    ))}
                                </div>
                                <div className="flex justify-end">
                                    <button
                                        type="button"
                                        disabled={runningTestKey === 'social'}
                                        onClick={() =>
                                            runDiagnostic('social', 'Social Login Credentials Diagnostics', async () => {
                                                const { data } = await axios.post(
                                                    '/admin/business-settings/third-party/social-login-test-run',
                                                );
                                                return data;
                                            })
                                        }
                                        className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                                    >
                                        {runningTestKey === 'social' ? (
                                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                        ) : (
                                            <FlaskConical className="h-3.5 w-3.5 text-teal-400" />
                                        )}
                                        Test Social Login Credentials
                                    </button>
                                </div>
                            </div>

                            <form onSubmit={saveRecaptcha} className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
                                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                                    <div className="flex items-center gap-2">
                                        <ShieldCheck className="h-4 w-4 text-teal-700" />
                                        <h3 className="text-sm font-semibold text-slate-900">Google reCAPTCHA</h3>
                                    </div>
                                    <StatusToggle
                                        checked={recaptchaStatus}
                                        label="Toggle reCAPTCHA"
                                        onToggle={async (next) => setRecaptchaStatus(next)}
                                    />
                                </div>
                                <FormField name="recaptcha_site_key" label="Site Key">
                                    <input
                                        id="recaptcha_site_key"
                                        type="text"
                                        value={recaptchaSiteKey}
                                        onChange={(e) => setRecaptchaSiteKey(e.target.value)}
                                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                                    />
                                </FormField>
                                <FormField name="recaptcha_secret_key" label="Secret Key">
                                    <input
                                        id="recaptcha_secret_key"
                                        type="password"
                                        value={recaptchaSecretKey}
                                        onChange={(e) => setRecaptchaSecretKey(e.target.value)}
                                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                                    />
                                </FormField>
                                <div className="flex flex-wrap justify-end gap-2">
                                    <button
                                        type="button"
                                        disabled={runningTestKey === 'recaptcha'}
                                        onClick={() =>
                                            runDiagnostic('recaptcha', 'reCAPTCHA Key Diagnostics', async () => {
                                                const { data } = await axios.post(
                                                    '/admin/business-settings/third-party/recaptcha-test-run',
                                                    { token: '', client_error: 'admin-preflight' },
                                                );
                                                return data;
                                            })
                                        }
                                        className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                                    >
                                        {runningTestKey === 'recaptcha' ? (
                                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                        ) : (
                                            <FlaskConical className="h-3.5 w-3.5 text-teal-400" />
                                        )}
                                        Test reCAPTCHA
                                    </button>
                                    <button
                                        type="submit"
                                        disabled={savingMapsStorage === 'recaptcha'}
                                        className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                                    >
                                        <Save className="h-3.5 w-3.5" />
                                        Save reCAPTCHA
                                    </button>
                                </div>
                            </form>
                        </div>
                    </div>
                )}

                {/* 6. OpenAI */}
                {tab === 'openai' && (
                    <form onSubmit={saveOpenAi}>
                        <FormSection
                            title="OpenAI Integration & Product Auto-Fill"
                            description="Used for AI item descriptions, SEO generation, and smart catalog assistance."
                            columns={2}
                        >
                            <div className="md:col-span-2 flex items-center justify-between rounded-lg border border-slate-200 px-4 py-3">
                                <span className="text-sm font-medium text-slate-800">Enable OpenAI Assistant</span>
                                <StatusToggle
                                    checked={openAiStatus}
                                    label="Toggle OpenAI"
                                    onToggle={async (next) => setOpenAiStatus(next)}
                                />
                            </div>
                            <FormField name="openai_api_key" label="OpenAI API Key">
                                <input
                                    id="openai_api_key"
                                    type="password"
                                    value={openAiKey}
                                    onChange={(e) => setOpenAiKey(e.target.value)}
                                    placeholder="sk-..."
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                                />
                            </FormField>
                            <FormField name="openai_org" label="Organization ID (Optional)">
                                <input
                                    id="openai_org"
                                    type="text"
                                    value={openAiOrg}
                                    onChange={(e) => setOpenAiOrg(e.target.value)}
                                    placeholder="org-..."
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                                />
                            </FormField>
                            <FormField name="openai_model" label="Default Model" className="md:col-span-2">
                                <select
                                    id="openai_model"
                                    value={openAiModel}
                                    onChange={(e) => setOpenAiModel(e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                                >
                                    <option value="gpt-4o-mini">gpt-4o-mini (Fast &amp; Low Cost)</option>
                                    <option value="gpt-4o">gpt-4o</option>
                                    <option value="gpt-4.1-mini">gpt-4.1-mini</option>
                                </select>
                            </FormField>
                            <div className="md:col-span-2 flex flex-wrap justify-end gap-2">
                                <button
                                    type="button"
                                    disabled={runningTestKey === 'openai'}
                                    onClick={() =>
                                        runDiagnostic('openai', 'OpenAI API & Credit Diagnostics', async () => {
                                            const { data } = await axios.post(
                                                '/admin/business-settings/third-party/open-ai-test-run',
                                            );
                                            return data;
                                        })
                                    }
                                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                                >
                                    {runningTestKey === 'openai' ? (
                                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                    ) : (
                                        <FlaskConical className="h-3.5 w-3.5 text-teal-400" />
                                    )}
                                    Test OpenAI Connection
                                </button>
                                <button
                                    type="submit"
                                    disabled={savingOpenAi}
                                    className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                                >
                                    {savingOpenAi ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                                    Save OpenAI Config
                                </button>
                            </div>
                        </FormSection>
                    </form>
                )}

                {/* 7. Analytic Scripts */}
                {tab === 'analytics' && (
                    <form onSubmit={saveAnalyticScripts}>
                        <FormSection
                            title="Marketing & Analytic Tracking Scripts"
                            description="Configure GA4, Google Tag Manager, Meta Pixel, and TikTok Pixel tracking IDs."
                            columns={2}
                        >
                            {scripts.map((scr, idx) => (
                                <div
                                    key={scr.type}
                                    className="rounded-xl border border-slate-200 p-4 space-y-3 bg-slate-50/40"
                                >
                                    <div className="flex items-center justify-between">
                                        <span className="text-sm font-semibold text-slate-900">
                                            {scr.label ?? scr.type.replace(/_/g, ' ')}
                                        </span>
                                        <StatusToggle
                                            checked={Boolean(Number(scr.is_active))}
                                            label={`Toggle ${scr.type}`}
                                            onToggle={async (next) => {
                                                setScripts((prev) =>
                                                    prev.map((item, i) =>
                                                        i === idx ? { ...item, is_active: next ? 1 : 0 } : item,
                                                    ),
                                                );
                                                await axios.post('/admin/business-settings/marketing/analytic-store', {
                                                    id: scr.id,
                                                    name: scr.name ?? scr.label ?? scr.type,
                                                    type: scr.type,
                                                    script_id: scr.script_id ?? '',
                                                    is_active: next,
                                                });
                                            }}
                                        />
                                    </div>
                                    <FormField name={`script_${scr.type}`} label="Measurement / Pixel ID">
                                        <input
                                            id={`script_${scr.type}`}
                                            type="text"
                                            value={scr.script_id ?? ''}
                                            onChange={(e) =>
                                                setScripts((prev) =>
                                                    prev.map((item, i) =>
                                                        i === idx ? { ...item, script_id: e.target.value } : item,
                                                    ),
                                                )
                                            }
                                            placeholder="e.g. G-XXXXXXXXXX"
                                            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono"
                                        />
                                    </FormField>
                                </div>
                            ))}

                            <div className="md:col-span-2 flex flex-wrap justify-end gap-2 pt-2">
                                <button
                                    type="button"
                                    disabled={runningTestKey === 'analytics'}
                                    onClick={() =>
                                        runDiagnostic('analytics', 'Analytic Script Diagnostics', async () => {
                                            const { data } = await axios.post(
                                                '/admin/business-settings/third-party/analytic-test-run',
                                            );
                                            return data;
                                        })
                                    }
                                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                                >
                                    {runningTestKey === 'analytics' ? (
                                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                    ) : (
                                        <FlaskConical className="h-3.5 w-3.5 text-teal-400" />
                                    )}
                                    Run Analytic Diagnostics
                                </button>
                                <button
                                    type="submit"
                                    disabled={savingAnalytic}
                                    className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                                >
                                    {savingAnalytic ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                                    Save Analytic Scripts
                                </button>
                            </div>
                        </FormSection>
                    </form>
                )}
            </div>
        </AdminShell>
    );
}
