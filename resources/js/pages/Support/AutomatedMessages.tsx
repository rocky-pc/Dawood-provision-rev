import { Head, Link, router, useForm } from '@inertiajs/react';
import axios from 'axios';
import { ArrowLeft, MessageSquarePlus, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { DataTable, type ColumnDef } from '@/components/ui/DataTable';
import { FormField, FormSection } from '@/components/ui/FormSection';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { StatusToggle } from '@/components/ui/StatusToggle';
import { useToast } from '@/components/ui/ToastProvider';
import { AdminShell } from '@/layouts/AdminShell';
import type { Paginated } from '@/types';

interface AutomatedMessageRow {
    id: number;
    question_for?: string | null;
    question: string;
    message?: string | null;
    status: boolean;
}

interface AutomatedMessagesProps {
    messages: Paginated<AutomatedMessageRow> | AutomatedMessageRow[];
    filters?: { search?: string; question_for?: string | null };
}

function unwrapRows<T>(source: Paginated<T> | T[]): T[] {
    return Array.isArray(source) ? source : source.data;
}

function extractAxiosError(err: unknown, fallback: string): string {
    if (axios.isAxiosError(err)) {
        const data = err.response?.data as { message?: string } | undefined;
        if (data?.message) return data.message;
    }
    return err instanceof Error ? err.message : fallback;
}

function AutomatedMessagesContent({ messages, filters }: AutomatedMessagesProps) {
    const toast = useToast();
    const rows = unwrapRows(messages);
    const [search, setSearch] = useState(filters?.search ?? '');
    const [editingId, setEditingId] = useState<number | null>(null);
    const [deleteId, setDeleteId] = useState<number | null>(null);

    const form = useForm({
        question_for: 'customer',
        question: '',
        message: '',
    });

    const startEdit = (row: AutomatedMessageRow) => {
        setEditingId(row.id);
        form.setData({
            question_for: row.question_for ?? 'customer',
            question: row.question,
            message: row.message ?? '',
        });
    };

    const submit = (e: FormEvent) => {
        e.preventDefault();
        if (editingId) {
            form.put(`/admin/business-settings/automated-message/update/${editingId}`, {
                onSuccess: () => {
                    setEditingId(null);
                    form.reset();
                    toast.success('Canned reply updated');
                },
            });
        } else {
            form.post('/admin/business-settings/automated-message/store', {
                onSuccess: () => {
                    form.reset();
                    toast.success('Canned reply added');
                },
            });
        }
    };

    const columns: ColumnDef<AutomatedMessageRow>[] = [
        {
            id: 'question',
            header: 'Shortcut Label / Question',
            accessor: (m) => (
                <div>
                    <p className="font-semibold text-slate-900">{m.question}</p>
                    <span className="inline-block mt-0.5 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium capitalize text-slate-600">
                        {m.question_for ?? 'customer'}
                    </span>
                </div>
            ),
        },
        {
            id: 'message',
            header: 'Reply Template',
            accessor: (m) => <p className="max-w-lg text-xs text-slate-600 line-clamp-2">{m.message ?? '—'}</p>,
        },
        {
            id: 'status',
            header: 'Status',
            accessor: (m) => (
                <div className="flex items-center gap-2">
                    <StatusToggle
                        checked={Boolean(m.status)}
                        label={`Toggle status for ${m.question}`}
                        onToggle={async (next) => {
                            try {
                                await axios.post(`/admin/business-settings/automated-message/status/${m.id}`, {
                                    status: next ? 1 : 0,
                                });
                                toast.success('Status updated');
                                router.reload();
                            } catch (err) {
                                throw new Error(extractAxiosError(err, 'Unable to update status.'));
                            }
                        }}
                    />
                    <StatusBadge status={m.status ? 'approved' : 'denied'} label={m.status ? 'Active' : 'Disabled'} />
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
                    >
                        <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                        type="button"
                        onClick={() => setDeleteId(m.id)}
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
                    title={editingId ? 'Edit Automated Chat Reply' : 'Create Automated Chat Reply'}
                    description="Quick-reply snippets appear inside the Live Chat inbox for one-click agent responses."
                    columns={3}
                >
                    <FormField name="question" label="Quick-Reply Title / Prompt" required className="md:col-span-2" error={form.errors.question}>
                        <input
                            id="question"
                            type="text"
                            required
                            value={form.data.question}
                            onChange={(e) => form.setData('question', e.target.value)}
                            placeholder="Order Delay Apology"
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                    </FormField>

                    <FormField name="question_for" label="Audience Scope" error={form.errors.question_for}>
                        <select
                            id="question_for"
                            value={form.data.question_for}
                            onChange={(e) => form.setData('question_for', e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        >
                            <option value="customer">Customer</option>
                            <option value="deliveryman">Deliveryman</option>
                            <option value="rider">Rider</option>
                            <option value="vendor">Vendor</option>
                        </select>
                    </FormField>

                    <FormField name="message" label="Canned Reply Body" required className="md:col-span-3" error={form.errors.message}>
                        <textarea
                            id="message"
                            rows={3}
                            required
                            value={form.data.message}
                            onChange={(e) => form.setData('message', e.target.value)}
                            placeholder="We apologize for the slight delay — our Singapore dispatch team is checking with your rider now."
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                    </FormField>
                </FormSection>

                <div className="flex justify-end gap-2">
                    {editingId && (
                        <button
                            type="button"
                            onClick={() => {
                                setEditingId(null);
                                form.reset();
                            }}
                            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700"
                        >
                            Cancel
                        </button>
                    )}
                    <button
                        type="submit"
                        disabled={form.processing}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-5 py-2 text-sm font-semibold text-white hover:bg-teal-800"
                    >
                        <Plus className="h-4 w-4" />
                        {editingId ? 'Save Changes' : 'Add Quick Reply'}
                    </button>
                </div>
            </form>

            <DataTable
                columns={columns}
                data={rows}
                search={{
                    value: search,
                    placeholder: 'Search canned replies...',
                    onChange: (val) => {
                        setSearch(val);
                        router.get(
                            '/admin/business-settings/automated-message',
                            { search: val || undefined },
                            { preserveState: true, replace: true },
                        );
                    },
                }}
                pagination={
                    !Array.isArray(messages)
                        ? {
                              currentPage: messages.current_page,
                              perPage: messages.per_page,
                              total: messages.total,
                              lastPage: messages.last_page,
                              onPageChange: (p) =>
                                  router.get(
                                      '/admin/business-settings/automated-message',
                                      { search: search || undefined, page: p },
                                      { preserveState: true, replace: true },
                                  ),
                          }
                        : undefined
                }
                emptyState={{
                    icon: <MessageSquarePlus className="h-8 w-8" />,
                    title: 'No canned messages configured',
                    description: 'Create reusable replies to speed up live chat support.',
                }}
            />

            <ConfirmModal
                open={deleteId !== null}
                onOpenChange={(o) => !o && setDeleteId(null)}
                title="Delete Quick Reply"
                description="Remove this automated quick-reply template?"
                confirmLabel="Delete"
                tone="danger"
                onConfirm={async () => {
                    if (deleteId) {
                        router.delete(`/admin/business-settings/automated-message/delete/${deleteId}`);
                    }
                }}
            />
        </div>
    );
}

export default function AutomatedMessages(props: AutomatedMessagesProps) {
    return (
        <AdminShell
            title="Automated Chat Quick Replies"
            subtitle="Manage canned support responses available in the Live Chat inbox."
            actions={
                <Link
                    href="/admin/message/list"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Open Live Chat
                </Link>
            }
        >
            <Head title="Automated Messages" />
            <AutomatedMessagesContent {...props} />
        </AdminShell>
    );
}
