import { Head, router } from '@inertiajs/react';
import axios from 'axios';
import {
    AlertTriangle,
    Ban,
    Check,
    Copy,
    Eye,
    EyeOff,
    KeyRound,
    Link2,
    Loader2,
    Plus,
    ShieldAlert,
    Trash2,
    Webhook,
    X,
} from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { DataTable, type ColumnDef } from '@/components/ui/DataTable';
import { FormField, FormSection } from '@/components/ui/FormSection';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useToast } from '@/components/ui/ToastProvider';
import { AdminShell } from '@/layouts/AdminShell';
import { formatDateTime } from '@/lib/format';
import type { Paginated } from '@/types';

interface ErpTokenRow {
    id: number;
    name: string;
    api_key: string;
    webhook_url?: string | null;
    is_active?: boolean | number;
    revoked_at?: string | null;
    last_used_at?: string | null;
    created_at?: string | null;
}

interface NewErpCredentials {
    name?: string;
    api_key: string;
    api_secret: string;
    webhook_url?: string | null;
}

interface ErpIntegrationProps {
    tokens?: Paginated<ErpTokenRow> | ErpTokenRow[];
    newCredentials?: NewErpCredentials | null;
    new_credentials?: NewErpCredentials | null;
    filters?: {
        search?: string;
    };
}

function unwrapRows<T>(source?: Paginated<T> | T[]): {
    items: T[];
    pagination?: { currentPage: number; perPage: number; total: number; lastPage: number };
} {
    if (!source) return { items: [] };
    if (Array.isArray(source)) return { items: source };
    return {
        items: source.data ?? [],
        pagination: {
            currentPage: source.current_page ?? 1,
            perPage: source.per_page ?? 20,
            total: source.total ?? 0,
            lastPage: source.last_page ?? 1,
        },
    };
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

export default function ErpIntegration({
    tokens,
    newCredentials = null,
    new_credentials = null,
    filters = {},
}: ErpIntegrationProps) {
    const toast = useToast();
    const { items: tokenRows, pagination } = unwrapRows(tokens);
    const initialCreds = newCredentials ?? new_credentials;

    const [search, setSearch] = useState(filters.search ?? '');
    const [tokenName, setTokenName] = useState('');
    const [webhookUrl, setWebhookUrl] = useState('');
    const [creating, setCreating] = useState(false);

    // One-time Credentials Modal
    const [createdCreds, setCreatedCreds] = useState<NewErpCredentials | null>(initialCreds);
    const [revealSecret, setRevealSecret] = useState(true);
    const [copiedField, setCopiedField] = useState<'key' | 'secret' | null>(null);

    // Webhook Edit Modal
    const [editingWebhookToken, setEditingWebhookToken] = useState<ErpTokenRow | null>(null);
    const [editWebhookValue, setEditWebhookValue] = useState('');
    const [savingWebhook, setSavingWebhook] = useState(false);

    // Revoke & Delete Confirmations
    const [revokeTarget, setRevokeTarget] = useState<ErpTokenRow | null>(null);
    const [deleteTarget, setDeleteTarget] = useState<ErpTokenRow | null>(null);

    useEffect(() => {
        const incoming = newCredentials ?? new_credentials;
        if (incoming?.api_key && incoming?.api_secret) {
            setCreatedCreds(incoming);
        }
    }, [newCredentials, new_credentials]);

    const handleCreateToken = async (e: FormEvent) => {
        e.preventDefault();
        if (!tokenName.trim()) {
            toast.error('Token name required', 'Enter a descriptive integration name (e.g. Xero SG / SAP Sync).');
            return;
        }
        setCreating(true);
        try {
            const { data } = await axios.post<{
                new_credentials?: NewErpCredentials;
                credentials?: NewErpCredentials;
                api_key?: string;
                api_secret?: string;
            }>('/admin/business-settings/third-party/integration/token', {
                name: tokenName.trim(),
                webhook_url: webhookUrl.trim() || null,
            });

            const creds =
                data?.credentials ??
                data?.new_credentials ??
                (data?.api_key && data?.api_secret
                    ? {
                          name: tokenName.trim(),
                          api_key: data.api_key,
                          api_secret: data.api_secret,
                          webhook_url: webhookUrl.trim() || null,
                      }
                    : null);

            if (creds) {
                setCreatedCreds(creds);
                setRevealSecret(true);
            }
            setTokenName('');
            setWebhookUrl('');
            toast.success('ERP API Token generated');
            router.reload({ only: ['tokens', 'newCredentials', 'new_credentials'] });
        } catch (err) {
            toast.error('Generation failed', extractAxiosError(err, 'Unable to generate ERP API token.'));
        } finally {
            setCreating(false);
        }
    };

    const copyText = async (field: 'key' | 'secret', value: string) => {
        await navigator.clipboard.writeText(value);
        setCopiedField(field);
        toast.success(field === 'key' ? 'API Key copied' : 'API Secret copied');
        window.setTimeout(() => setCopiedField(null), 1800);
    };

    const handleUpdateWebhook = async (e: FormEvent) => {
        e.preventDefault();
        if (!editingWebhookToken) return;
        setSavingWebhook(true);
        try {
            await axios.post(
                `/admin/business-settings/third-party/integration/webhook/${editingWebhookToken.id}`,
                { webhook_url: editWebhookValue.trim() || null },
            );
            toast.success('Webhook URL updated');
            setEditingWebhookToken(null);
            router.reload({ only: ['tokens'] });
        } catch (err) {
            toast.error('Update failed', extractAxiosError(err, 'Unable to update webhook URL.'));
        } finally {
            setSavingWebhook(false);
        }
    };

    const handleRevoke = async () => {
        if (!revokeTarget) return;
        await axios.post(`/admin/business-settings/third-party/integration/revoke/${revokeTarget.id}`);
        toast.success('ERP token revoked', `${revokeTarget.name} can no longer authenticate.`);
        setRevokeTarget(null);
        router.reload({ only: ['tokens'] });
    };

    const handleDelete = async () => {
        if (!deleteTarget) return;
        await axios.delete(`/admin/business-settings/third-party/integration/delete/${deleteTarget.id}`);
        toast.success('ERP token deleted');
        setDeleteTarget(null);
        router.reload({ only: ['tokens'] });
    };

    const filteredRows = tokenRows.filter((row) => {
        if (!search.trim()) return true;
        const q = search.trim().toLowerCase();
        return (
            row.name.toLowerCase().includes(q) ||
            row.api_key.toLowerCase().includes(q) ||
            (row.webhook_url ?? '').toLowerCase().includes(q)
        );
    });

    const columns: ColumnDef<ErpTokenRow>[] = [
        {
            id: 'name',
            header: 'Integration Name',
            accessor: (row) => (
                <div>
                    <p className="font-semibold text-slate-900">{row.name}</p>
                    <p className="text-xs font-mono text-slate-500">{row.api_key}</p>
                </div>
            ),
        },
        {
            id: 'webhook',
            header: 'Webhook Endpoint',
            accessor: (row) => (
                <div className="flex items-center gap-2 max-w-xs">
                    {row.webhook_url ? (
                        <span className="truncate text-xs font-mono text-slate-700" title={row.webhook_url}>
                            {row.webhook_url}
                        </span>
                    ) : (
                        <span className="text-xs text-slate-400 italic">No webhook configured</span>
                    )}
                    <button
                        type="button"
                        onClick={() => {
                            setEditingWebhookToken(row);
                            setEditWebhookValue(row.webhook_url ?? '');
                        }}
                        className="shrink-0 rounded-md border border-slate-200 px-2 py-0.5 text-[11px] font-medium text-teal-700 hover:bg-teal-50"
                    >
                        Edit
                    </button>
                </div>
            ),
        },
        {
            id: 'status',
            header: 'Status',
            align: 'center',
            accessor: (row) => {
                const revoked = Boolean(row.revoked_at) || row.is_active === false || row.is_active === 0;
                return (
                    <StatusBadge
                        status={revoked ? 'denied' : 'approved'}
                        label={revoked ? 'Revoked' : 'Active'}
                    />
                );
            },
        },
        {
            id: 'last_used',
            header: 'Last Used',
            accessor: (row) => (
                <span className="text-xs text-slate-600">{formatDateTime(row.last_used_at)}</span>
            ),
        },
        {
            id: 'created',
            header: 'Created',
            accessor: (row) => (
                <span className="text-xs text-slate-600">{formatDateTime(row.created_at)}</span>
            ),
        },
        {
            id: 'actions',
            header: 'Actions',
            align: 'right',
            accessor: (row) => {
                const revoked = Boolean(row.revoked_at) || row.is_active === false || row.is_active === 0;
                return (
                    <div className="inline-flex items-center gap-1.5">
                        {!revoked && (
                            <button
                                type="button"
                                onClick={() => setRevokeTarget(row)}
                                className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800 hover:bg-amber-100"
                                title="Revoke Token"
                            >
                                <Ban className="h-3.5 w-3.5" />
                                Revoke
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={() => setDeleteTarget(row)}
                            className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                            title="Delete Token"
                        >
                            <Trash2 className="h-3.5 w-3.5" />
                        </button>
                    </div>
                );
            },
        },
    ];

    return (
        <AdminShell
            title="ERP Integration & API Tokens"
            subtitle="Issue scoped API credentials for external accounting, warehouse, and POS ERP systems."
        >
            <Head title="ERP Integration" />

            <div className="space-y-5">
                {/* Generate Token Form */}
                <form onSubmit={handleCreateToken}>
                    <FormSection
                        title="Generate New ERP API Token"
                        description="A unique API key and one-time plaintext API secret are generated. The secret is hashed immediately after creation."
                        columns={3}
                    >
                        <FormField name="erp_token_name" label="Integration / System Name" required>
                            <input
                                id="erp_token_name"
                                type="text"
                                value={tokenName}
                                onChange={(e) => setTokenName(e.target.value)}
                                placeholder="e.g. Xero Singapore Accounting"
                                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                            />
                        </FormField>

                        <FormField
                            name="erp_webhook_url"
                            label="Webhook Callback URL (Optional)"
                            hint="Receives signed order, stock, and invoice webhook events."
                            className="md:col-span-2"
                        >
                            <div className="flex gap-2">
                                <input
                                    id="erp_webhook_url"
                                    type="url"
                                    value={webhookUrl}
                                    onChange={(e) => setWebhookUrl(e.target.value)}
                                    placeholder="https://erp.example.com/webhooks/dawood-provision"
                                    className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                                />
                                <button
                                    type="submit"
                                    disabled={creating}
                                    className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                                >
                                    {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                                    Generate Token
                                </button>
                            </div>
                        </FormField>
                    </FormSection>
                </form>

                {/* API Authentication Reference */}
                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs flex flex-wrap items-center justify-between gap-4 text-xs text-slate-600">
                    <div className="flex items-center gap-2.5">
                        <KeyRound className="h-4 w-4 text-teal-700 shrink-0" />
                        <span>
                            Authenticate ERP requests with headers{' '}
                            <code className="rounded bg-slate-100 px-1.5 py-0.5 text-slate-800">X-ERP-API-Key</code> &amp;{' '}
                            <code className="rounded bg-slate-100 px-1.5 py-0.5 text-slate-800">X-ERP-API-Secret</code> against{' '}
                            <code className="rounded bg-slate-100 px-1.5 py-0.5 text-slate-800">/api/v1/erp/*</code>.
                        </span>
                    </div>
                    <span className="inline-flex items-center gap-1.5 text-slate-500">
                        <Webhook className="h-3.5 w-3.5" />
                        Payloads signed with HMAC-SHA256
                    </span>
                </div>

                {/* Tokens Table */}
                <DataTable
                    columns={columns}
                    data={filteredRows}
                    search={{
                        value: search,
                        placeholder: 'Filter tokens by name, key, or webhook URL...',
                        onChange: setSearch,
                    }}
                    pagination={
                        pagination
                            ? {
                                  currentPage: pagination.currentPage,
                                  perPage: pagination.perPage,
                                  total: pagination.total,
                                  lastPage: pagination.lastPage,
                                  onPageChange: (nextPage) =>
                                      router.get(
                                          '/admin/business-settings/third-party/integration',
                                          { page: nextPage, search },
                                          { preserveState: true },
                                      ),
                              }
                            : undefined
                    }
                    emptyState={{
                        icon: <Link2 className="h-8 w-8" />,
                        title: 'No ERP API tokens issued',
                        description: 'Generate your first ERP API token above to connect external inventory or accounting systems.',
                    }}
                />
            </div>

            {/* One-Time Credentials Copy Modal */}
            {createdCreds && (
                <div
                    role="dialog"
                    aria-modal="true"
                    className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
                >
                    <div className="w-full max-w-lg rounded-xl bg-white p-6 shadow-2xl border border-slate-200 space-y-4">
                        <div className="flex items-start justify-between gap-3">
                            <div className="flex items-center gap-3">
                                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-amber-50 text-amber-600">
                                    <ShieldAlert className="h-5 w-5" />
                                </div>
                                <div>
                                    <h3 className="text-base font-semibold text-slate-900">
                                        Save Your ERP API Credentials
                                    </h3>
                                    {createdCreds.name && (
                                        <p className="text-xs text-slate-500">Integration: {createdCreds.name}</p>
                                    )}
                                </div>
                            </div>
                        </div>

                        <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
                            <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                            <span>
                                This is the <strong>only time</strong> the plaintext API Secret will be shown. Store it securely in your ERP vault before closing this modal.
                            </span>
                        </div>

                        <div className="space-y-3">
                            <div>
                                <label className="block text-xs font-semibold text-slate-700 mb-1">API Key</label>
                                <div className="flex gap-2">
                                    <input
                                        readOnly
                                        value={createdCreds.api_key}
                                        className="flex-1 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-900"
                                    />
                                    <button
                                        type="button"
                                        onClick={() => copyText('key', createdCreds.api_key)}
                                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                                    >
                                        {copiedField === 'key' ? (
                                            <Check className="h-3.5 w-3.5 text-emerald-600" />
                                        ) : (
                                            <Copy className="h-3.5 w-3.5" />
                                        )}
                                        Copy
                                    </button>
                                </div>
                            </div>

                            <div>
                                <label className="block text-xs font-semibold text-slate-700 mb-1">
                                    Plaintext API Secret (One-Time)
                                </label>
                                <div className="flex gap-2">
                                    <input
                                        readOnly
                                        type={revealSecret ? 'text' : 'password'}
                                        value={createdCreds.api_secret}
                                        className="flex-1 rounded-lg border border-teal-300 bg-teal-50/40 px-3 py-2 font-mono text-xs text-slate-900"
                                    />
                                    <button
                                        type="button"
                                        onClick={() => setRevealSecret((r) => !r)}
                                        className="rounded-lg border border-slate-300 bg-white px-2.5 text-slate-600 hover:bg-slate-50"
                                        title={revealSecret ? 'Hide Secret' : 'Reveal Secret'}
                                    >
                                        {revealSecret ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => copyText('secret', createdCreds.api_secret)}
                                        className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3 py-2 text-xs font-semibold text-white hover:bg-teal-800"
                                    >
                                        {copiedField === 'secret' ? (
                                            <Check className="h-3.5 w-3.5" />
                                        ) : (
                                            <Copy className="h-3.5 w-3.5" />
                                        )}
                                        Copy Secret
                                    </button>
                                </div>
                            </div>
                        </div>

                        <div className="flex justify-end pt-2 border-t border-slate-100">
                            <button
                                type="button"
                                onClick={() => setCreatedCreds(null)}
                                className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                            >
                                I Have Saved These Credentials
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Edit Webhook URL Modal */}
            {editingWebhookToken && (
                <div
                    role="dialog"
                    aria-modal="true"
                    className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
                >
                    <form
                        onSubmit={handleUpdateWebhook}
                        className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl border border-slate-200 space-y-4"
                    >
                        <div className="flex items-center justify-between">
                            <h3 className="text-base font-semibold text-slate-900">
                                Update Webhook URL — {editingWebhookToken.name}
                            </h3>
                            <button
                                type="button"
                                onClick={() => setEditingWebhookToken(null)}
                                className="text-slate-400 hover:text-slate-600"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        </div>

                        <FormField name="edit_webhook_url" label="Webhook URL">
                            <input
                                id="edit_webhook_url"
                                type="url"
                                value={editWebhookValue}
                                onChange={(e) => setEditWebhookValue(e.target.value)}
                                placeholder="https://erp.example.com/webhook"
                                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                            />
                        </FormField>

                        <div className="flex justify-end gap-2">
                            <button
                                type="button"
                                onClick={() => setEditingWebhookToken(null)}
                                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700"
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                disabled={savingWebhook}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                            >
                                {savingWebhook && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                                Save Webhook
                            </button>
                        </div>
                    </form>
                </div>
            )}

            <ConfirmModal
                open={revokeTarget !== null}
                onOpenChange={(open) => !open && setRevokeTarget(null)}
                title="Revoke ERP Token"
                description={`Revoke "${revokeTarget?.name}"? Any ERP sync using this key will immediately fail with 401 Unauthorized.`}
                confirmLabel="Revoke Token"
                tone="warning"
                onConfirm={handleRevoke}
            />

            <ConfirmModal
                open={deleteTarget !== null}
                onOpenChange={(open) => !open && setDeleteTarget(null)}
                title="Delete ERP Token"
                description={`Permanently delete "${deleteTarget?.name}"? This cannot be undone.`}
                confirmLabel="Delete Token"
                tone="danger"
                onConfirm={handleDelete}
            />
        </AdminShell>
    );
}
