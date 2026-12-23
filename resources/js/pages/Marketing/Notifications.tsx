import { Head, router } from '@inertiajs/react';
import axios from 'axios';
import { Bell, Download, Image as ImageIcon, Pencil, Send, Trash2, Users, X } from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { DataTable, type ColumnDef } from '@/components/ui/DataTable';
import { FormField, FormSection } from '@/components/ui/FormSection';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { StatusToggle } from '@/components/ui/StatusToggle';
import { useToast } from '@/components/ui/ToastProvider';
import { AdminShell } from '@/layouts/AdminShell';
import { formatDateTime } from '@/lib/format';
import type { Paginated } from '@/types';

type NotificationTarget = 'customer' | 'deliveryman' | 'store';

interface NotificationRow {
    id: number;
    title: string;
    description: string;
    image?: string | null;
    image_full_url?: string | null;
    tergat?: string | null;
    target?: string | null;
    zone_id?: number | null;
    status: boolean;
    created_at?: string | null;
    zone?: { id: number; name: string } | null;
}

interface NotificationsProps {
    notifications: Paginated<NotificationRow> | NotificationRow[];
    zones?: Array<{ id: number; name: string }>;
    filters?: {
        search?: string;
        target?: string;
        tergat?: string;
        zone_id?: string | number | null;
    };
}

const TARGET_OPTIONS: Array<{ value: NotificationTarget; label: string; hint: string }> = [
    { value: 'customer', label: 'Customer', hint: 'Shoppers on mobile & web storefront' },
    { value: 'deliveryman', label: 'Deliveryman', hint: 'Active fleet & delivery partners' },
    { value: 'store', label: 'Store', hint: 'Vendor & store manager apps' },
];

const TARGET_BADGE_CLASSES: Record<string, string> = {
    customer: 'bg-sky-50 text-sky-800 ring-sky-600/20',
    deliveryman: 'bg-amber-50 text-amber-800 ring-amber-600/20',
    store: 'bg-violet-50 text-violet-800 ring-violet-600/20',
};

function unwrapRows<T>(source: Paginated<T> | T[]): T[] {
    return Array.isArray(source) ? source : source.data;
}

function extractAxiosError(err: unknown, fallback: string): string {
    if (axios.isAxiosError(err)) {
        const data = err.response?.data as { message?: string; errors?: Record<string, string[] | string> } | undefined;
        if (data?.errors) {
            const first = Object.keys(data.errors)[0];
            const entry = first ? data.errors[first] : undefined;
            if (Array.isArray(entry) && entry[0]) return entry[0];
            if (typeof entry === 'string') return entry;
        }
        if (data?.message) return data.message;
    }
    return err instanceof Error ? err.message : fallback;
}

function normalizeTarget(raw?: string | null): NotificationTarget {
    if (raw === 'deliveryman' || raw === 'rider') return 'deliveryman';
    if (raw === 'store') return 'store';
    return 'customer';
}

function formatTargetLabel(raw?: string | null): string {
    const t = normalizeTarget(raw);
    return TARGET_OPTIONS.find((opt) => opt.value === t)?.label ?? 'Customer';
}

function NotificationsContent({ notifications, zones = [], filters }: NotificationsProps) {
    const toast = useToast();
    const rows = unwrapRows(notifications);
    const pagination = !Array.isArray(notifications) ? notifications : null;

    const [search, setSearch] = useState(filters?.search ?? '');
    const [targetFilter, setTargetFilter] = useState(filters?.target ?? filters?.tergat ?? 'all');
    const [zoneFilter, setZoneFilter] = useState(filters?.zone_id ? String(filters.zone_id) : '');

    // Broadcast composer state
    const [title, setTitle] = useState('');
    const [description, setDescription] = useState('');
    const [target, setTarget] = useState<NotificationTarget>('customer');
    const [zoneId, setZoneId] = useState<string>('all');
    const [imageFile, setImageFile] = useState<File | null>(null);
    const [sending, setSending] = useState(false);

    // Edit modal state
    const [editingRow, setEditingRow] = useState<NotificationRow | null>(null);
    const [editTitle, setEditTitle] = useState('');
    const [editDescription, setEditDescription] = useState('');
    const [editTarget, setEditTarget] = useState<NotificationTarget>('customer');
    const [editZoneId, setEditZoneId] = useState<string>('all');
    const [editImageFile, setEditImageFile] = useState<File | null>(null);
    const [updating, setUpdating] = useState(false);

    // Delete modal state
    const [deleteId, setDeleteId] = useState<number | null>(null);

    const composerPreviewUrl = useMemo(() => {
        if (!imageFile) return null;
        return URL.createObjectURL(imageFile);
    }, [imageFile]);

    const editPreviewUrl = useMemo(() => {
        if (editImageFile) return URL.createObjectURL(editImageFile);
        return editingRow?.image_full_url ?? null;
    }, [editImageFile, editingRow]);

    useEffect(() => {
        return () => {
            if (composerPreviewUrl) URL.revokeObjectURL(composerPreviewUrl);
        };
    }, [composerPreviewUrl]);

    useEffect(() => {
        if (!editImageFile || !editPreviewUrl) return;
        return () => {
            URL.revokeObjectURL(editPreviewUrl);
        };
    }, [editImageFile, editPreviewUrl]);

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape' && editingRow && !updating) {
                setEditingRow(null);
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [editingRow, updating]);

    const applyFilters = (next: { search?: string; target?: string; zone_id?: string; page?: number }) => {
        const nextTarget = next.target ?? targetFilter;
        const nextZone = next.zone_id ?? zoneFilter;
        router.get(
            '/admin/notification/add-new',
            {
                search: (next.search ?? search) || undefined,
                target: nextTarget !== 'all' ? nextTarget : undefined,
                zone_id: nextZone || undefined,
                page: next.page,
            },
            { preserveState: true, replace: true },
        );
    };

    const exportUrl = useMemo(() => {
        const params = new URLSearchParams();
        if (search.trim()) params.set('search', search.trim());
        if (targetFilter && targetFilter !== 'all') params.set('target', targetFilter);
        if (zoneFilter) params.set('zone_id', zoneFilter);
        const qs = params.toString();
        return qs ? `/admin/notification/export/xlsx?${qs}` : '/admin/notification/export/xlsx';
    }, [search, targetFilter, zoneFilter]);

    const resetComposer = () => {
        setTitle('');
        setDescription('');
        setTarget('customer');
        setZoneId('all');
        setImageFile(null);
    };

    const openEditModal = (row: NotificationRow) => {
        setEditingRow(row);
        setEditTitle(row.title ?? '');
        setEditDescription(row.description ?? '');
        setEditTarget(normalizeTarget(row.tergat ?? row.target));
        setEditZoneId(row.zone_id ? String(row.zone_id) : 'all');
        setEditImageFile(null);
    };

    const handleSend = async (e: FormEvent) => {
        e.preventDefault();
        const trimmedTitle = title.trim();
        const trimmedDescription = description.trim();

        if (!trimmedTitle || !trimmedDescription) {
            toast.error('Missing details', 'Provide both notification title and message.');
            return;
        }
        if (trimmedTitle.length > 100) {
            toast.error('Title too long', 'Notification title cannot exceed 100 characters.');
            return;
        }
        if (trimmedDescription.length > 200) {
            toast.error('Message too long', 'Notification description cannot exceed 200 characters.');
            return;
        }

        const fd = new FormData();
        fd.append('notification_title', trimmedTitle);
        fd.append('title', trimmedTitle);
        fd.append('description', trimmedDescription);
        fd.append('tergat', target);
        fd.append('target', target);
        fd.append('zone', zoneId || 'all');
        if (zoneId && zoneId !== 'all') {
            fd.append('zone_id', zoneId);
        }
        if (imageFile) {
            fd.append('image', imageFile);
        }

        setSending(true);
        try {
            await axios.post('/admin/notification/store', fd);
            toast.success('Push notification broadcast queued');
            resetComposer();
            router.reload();
        } catch (err) {
            toast.error('Broadcast failed', extractAxiosError(err, 'Unable to send push notification.'));
        } finally {
            setSending(false);
        }
    };

    const handleUpdate = async (e: FormEvent) => {
        e.preventDefault();
        if (!editingRow) return;

        const trimmedTitle = editTitle.trim();
        const trimmedDescription = editDescription.trim();

        if (!trimmedTitle || !trimmedDescription) {
            toast.error('Missing details', 'Provide both notification title and message.');
            return;
        }

        const fd = new FormData();
        fd.append('notification_title', trimmedTitle);
        fd.append('title', trimmedTitle);
        fd.append('description', trimmedDescription);
        fd.append('tergat', editTarget);
        fd.append('target', editTarget);
        fd.append('zone', editZoneId || 'all');
        if (editZoneId && editZoneId !== 'all') {
            fd.append('zone_id', editZoneId);
        }
        if (editImageFile) {
            fd.append('image', editImageFile);
        }

        setUpdating(true);
        try {
            await axios.post(`/admin/notification/update/${editingRow.id}`, fd);
            toast.success('Notification updated and re-dispatched');
            setEditingRow(null);
            setEditImageFile(null);
            router.reload();
        } catch (err) {
            toast.error('Update failed', extractAxiosError(err, 'Unable to update notification.'));
        } finally {
            setUpdating(false);
        }
    };

    const columns: ColumnDef<NotificationRow>[] = [
        {
            id: 'title',
            header: 'Notification',
            accessor: (n) => (
                <div className="flex items-start gap-3 max-w-md">
                    {n.image_full_url ? (
                        <img
                            src={n.image_full_url}
                            alt={n.title}
                            className="h-11 w-16 rounded-lg border border-slate-200 object-cover shrink-0"
                        />
                    ) : (
                        <div className="flex h-11 w-16 items-center justify-center rounded-lg bg-slate-100 text-slate-400 shrink-0">
                            <Bell className="h-4 w-4" />
                        </div>
                    )}
                    <div className="min-w-0">
                        <p className="font-semibold text-slate-900 truncate">{n.title}</p>
                        <p className="mt-0.5 text-xs text-slate-500 line-clamp-2">{n.description}</p>
                    </div>
                </div>
            ),
        },
        {
            id: 'target',
            header: 'Target',
            accessor: (n) => {
                const rawTarget = normalizeTarget(n.tergat ?? n.target);
                const badgeCls = TARGET_BADGE_CLASSES[rawTarget] ?? 'bg-slate-100 text-slate-700 ring-slate-500/20';
                return (
                    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${badgeCls}`}>
                        <Users className="h-3 w-3" />
                        {formatTargetLabel(rawTarget)}
                    </span>
                );
            },
        },
        {
            id: 'zone',
            header: 'Zone',
            accessor: (n) => (
                <span className="text-xs font-medium text-slate-700">{n.zone?.name ?? 'All Zones'}</span>
            ),
        },
        {
            id: 'sent_at',
            header: 'Sent',
            accessor: (n) => (
                <span className="text-xs text-slate-500 tabular-nums">{formatDateTime(n.created_at)}</span>
            ),
        },
        {
            id: 'status',
            header: 'Status',
            accessor: (n) => (
                <div className="flex items-center gap-2">
                    <StatusToggle
                        checked={Boolean(n.status)}
                        label={`Toggle notification ${n.title}`}
                        onToggle={async (next) => {
                            await axios.post(`/admin/notification/status/${n.id}`, { status: next ? 1 : 0 });
                            toast.success('Notification status updated');
                            router.reload();
                        }}
                    />
                    <StatusBadge status={n.status ? 'approved' : 'denied'} label={n.status ? 'Active' : 'Inactive'} />
                </div>
            ),
        },
        {
            id: 'actions',
            header: 'Actions',
            align: 'right',
            accessor: (n) => (
                <div className="inline-flex items-center gap-1.5">
                    <button
                        type="button"
                        onClick={() => openEditModal(n)}
                        aria-label={`Edit ${n.title}`}
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                    >
                        <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                        type="button"
                        onClick={() => setDeleteId(n.id)}
                        aria-label={`Delete ${n.title}`}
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
            <form onSubmit={handleSend} className="space-y-4">
                <FormSection
                    title="Push Notification Broadcast Composer"
                    description="Compose and send targeted push notifications to customers, deliverymen, or stores across Singapore zones."
                    columns={3}
                >
                    <FormField name="notification_title" label="Notification Title" required className="md:col-span-2" hint={`${title.length}/100 characters`}>
                        <input
                            id="notification_title"
                            type="text"
                            maxLength={100}
                            required
                            value={title}
                            onChange={(e) => setTitle(e.target.value)}
                            placeholder="e.g. Weekend Express Flash Deals — Up to 30% Off"
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                        />
                    </FormField>

                    <FormField name="zone_id" label="Target Zone" required>
                        <select
                            id="zone_id"
                            value={zoneId}
                            onChange={(e) => setZoneId(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                        >
                            <option value="all">All Zones (Singapore-wide)</option>
                            {zones.map((z) => (
                                <option key={z.id} value={z.id}>
                                    {z.name}
                                </option>
                            ))}
                        </select>
                    </FormField>

                    <FormField name="tergat" label="Target Audience" required className="md:col-span-3">
                        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                            {TARGET_OPTIONS.map((opt) => {
                                const selected = target === opt.value;
                                return (
                                    <button
                                        key={opt.value}
                                        type="button"
                                        onClick={() => setTarget(opt.value)}
                                        className={`flex flex-col items-start rounded-lg border px-3.5 py-2.5 text-left transition ${
                                            selected
                                                ? 'border-teal-700 bg-teal-50/60 ring-2 ring-teal-700/20'
                                                : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                                        }`}
                                    >
                                        <span className={`text-xs font-semibold ${selected ? 'text-teal-800' : 'text-slate-800'}`}>
                                            {opt.label}
                                        </span>
                                        <span className="mt-0.5 text-[11px] text-slate-500">{opt.hint}</span>
                                    </button>
                                );
                            })}
                        </div>
                    </FormField>

                    <FormField
                        name="description"
                        label="Message Description"
                        required
                        className="md:col-span-2"
                        hint={`${description.length}/200 characters`}
                    >
                        <textarea
                            id="description"
                            rows={3}
                            maxLength={200}
                            required
                            value={description}
                            onChange={(e) => setDescription(e.target.value)}
                            placeholder="Write a concise push notification body shown on lock screens..."
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                        />
                    </FormField>

                    <FormField name="image" label="Notification Image (Optional)" hint="3:1 landscape PNG or JPG recommended">
                        <div className="space-y-2">
                            <input
                                id="image"
                                type="file"
                                accept="image/*"
                                onChange={(e) => setImageFile(e.target.files?.[0] ?? null)}
                                className="block w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-1.5 file:text-xs file:font-semibold hover:file:bg-slate-200"
                            />
                            {composerPreviewUrl ? (
                                <div className="relative inline-block">
                                    <img
                                        src={composerPreviewUrl}
                                        alt="Notification preview"
                                        className="h-16 w-36 rounded-lg border border-slate-200 object-cover"
                                    />
                                    <button
                                        type="button"
                                        onClick={() => setImageFile(null)}
                                        aria-label="Remove image"
                                        className="absolute -right-2 -top-2 rounded-full bg-slate-800 p-0.5 text-white shadow hover:bg-slate-900"
                                    >
                                        <X className="h-3 w-3" />
                                    </button>
                                </div>
                            ) : (
                                <div className="flex h-16 w-36 items-center justify-center rounded-lg border border-dashed border-slate-300 bg-slate-50 text-slate-400">
                                    <ImageIcon className="h-5 w-5" />
                                </div>
                            )}
                        </div>
                    </FormField>
                </FormSection>

                <div className="flex items-center justify-end gap-2">
                    <button
                        type="button"
                        onClick={resetComposer}
                        disabled={sending}
                        className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                    >
                        Reset
                    </button>
                    <button
                        type="submit"
                        disabled={sending}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-5 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                    >
                        <Send className="h-4 w-4" />
                        {sending ? 'Broadcasting...' : 'Send Notification'}
                    </button>
                </div>
            </form>

            <DataTable
                columns={columns}
                data={rows}
                search={{
                    value: search,
                    placeholder: 'Search notifications by title or message...',
                    onChange: (val) => {
                        setSearch(val);
                        applyFilters({ search: val });
                    },
                }}
                toolbarSlot={
                    <div className="flex flex-wrap items-center gap-2">
                        <select
                            aria-label="Filter by target"
                            value={targetFilter}
                            onChange={(e) => {
                                setTargetFilter(e.target.value);
                                applyFilters({ target: e.target.value });
                            }}
                            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
                        >
                            <option value="all">All Targets</option>
                            {TARGET_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                    {opt.label}
                                </option>
                            ))}
                        </select>

                        {zones.length > 0 && (
                            <select
                                aria-label="Filter by zone"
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
                        )}

                        <a
                            href={exportUrl}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                            <Download className="h-3.5 w-3.5" />
                            Export XLSX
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
                    icon: <Bell className="h-8 w-8" />,
                    title: 'No push notifications sent',
                    description: 'Use the composer above to broadcast push notifications to customers, deliverymen, or stores.',
                }}
            />

            {editingRow && (
                <div
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="edit-notification-title"
                    className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
                >
                    <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
                        <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
                            <div>
                                <h2 id="edit-notification-title" className="text-base font-semibold text-slate-900">
                                    Edit &amp; Resend Push Notification
                                </h2>
                                <p className="mt-0.5 text-xs text-slate-500">
                                    Update notification details and dispatch again to the selected audience.
                                </p>
                            </div>
                            <button
                                type="button"
                                disabled={updating}
                                onClick={() => setEditingRow(null)}
                                aria-label="Close modal"
                                className="text-slate-400 hover:text-slate-600"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        </div>

                        <form onSubmit={handleUpdate} className="mt-4 space-y-4">
                            <FormField name="edit_title" label="Notification Title" required hint={`${editTitle.length}/100 characters`}>
                                <input
                                    id="edit_title"
                                    type="text"
                                    maxLength={100}
                                    required
                                    value={editTitle}
                                    onChange={(e) => setEditTitle(e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                                />
                            </FormField>

                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                <FormField name="edit_target" label="Target Audience" required>
                                    <select
                                        id="edit_target"
                                        value={editTarget}
                                        onChange={(e) => setEditTarget(e.target.value as NotificationTarget)}
                                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                    >
                                        {TARGET_OPTIONS.map((opt) => (
                                            <option key={opt.value} value={opt.value}>
                                                {opt.label}
                                            </option>
                                        ))}
                                    </select>
                                </FormField>

                                <FormField name="edit_zone_id" label="Target Zone" required>
                                    <select
                                        id="edit_zone_id"
                                        value={editZoneId}
                                        onChange={(e) => setEditZoneId(e.target.value)}
                                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                    >
                                        <option value="all">All Zones</option>
                                        {zones.map((z) => (
                                            <option key={z.id} value={z.id}>
                                                {z.name}
                                            </option>
                                        ))}
                                    </select>
                                </FormField>
                            </div>

                            <FormField name="edit_description" label="Message Description" required hint={`${editDescription.length}/200 characters`}>
                                <textarea
                                    id="edit_description"
                                    rows={3}
                                    maxLength={200}
                                    required
                                    value={editDescription}
                                    onChange={(e) => setEditDescription(e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                                />
                            </FormField>

                            <FormField name="edit_image" label="Replace Image (Optional)">
                                <div className="space-y-2">
                                    <input
                                        id="edit_image"
                                        type="file"
                                        accept="image/*"
                                        onChange={(e) => setEditImageFile(e.target.files?.[0] ?? null)}
                                        className="block w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-1.5 file:text-xs file:font-semibold hover:file:bg-slate-200"
                                    />
                                    {editPreviewUrl && (
                                        <img
                                            src={editPreviewUrl}
                                            alt={editTitle || 'Notification image'}
                                            className="h-16 w-36 rounded-lg border border-slate-200 object-cover"
                                        />
                                    )}
                                </div>
                            </FormField>

                            <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
                                <button
                                    type="button"
                                    disabled={updating}
                                    onClick={() => setEditingRow(null)}
                                    className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={updating}
                                    className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                                >
                                    <Send className="h-4 w-4" />
                                    {updating ? 'Updating...' : 'Update & Resend'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            <ConfirmModal
                open={deleteId !== null}
                onOpenChange={(o) => !o && setDeleteId(null)}
                title="Delete Push Notification"
                description="Remove this push notification record from history?"
                confirmLabel="Delete Notification"
                tone="danger"
                onConfirm={async () => {
                    if (deleteId) {
                        router.delete(`/admin/notification/delete/${deleteId}`, {
                            onSuccess: () => toast.success('Notification deleted'),
                            onError: () => toast.error('Delete failed', 'Unable to delete notification.'),
                        });
                    }
                }}
            />
        </div>
    );
}

export default function Notifications(props: NotificationsProps) {
    return (
        <AdminShell
            title="Push Notifications"
            subtitle="Broadcast targeted push notifications to customers, deliverymen, and stores by zone."
        >
            <Head title="Push Notifications" />
            <NotificationsContent {...props} />
        </AdminShell>
    );
}
