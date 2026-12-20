import { Head, router, useForm } from '@inertiajs/react';
import { Download, Eye, Mail, MessageSquare, Send, Trash2, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { DataTable, type ColumnDef } from '@/components/ui/DataTable';
import { FormField } from '@/components/ui/FormSection';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useToast } from '@/components/ui/ToastProvider';
import { AdminShell } from '@/layouts/AdminShell';
import { formatDateTime } from '@/lib/format';
import type { Paginated } from '@/types';

interface ContactRow {
    id: number;
    name: string;
    email: string;
    subject: string;
    message: string;
    seen: number;
    feedback?: string | null;
    reply?: string | null;
    created_at?: string | null;
}

interface ContactsProps {
    contacts: Paginated<ContactRow>;
    filters?: { search?: string };
}

function ContactsContent({ contacts, filters }: ContactsProps) {
    const toast = useToast();
    const [search, setSearch] = useState(filters?.search ?? '');
    const [activeContact, setActiveContact] = useState<ContactRow | null>(null);
    const [deleteTarget, setDeleteTarget] = useState<ContactRow | null>(null);

    const replyForm = useForm({
        subject: '',
        mail_body: '',
    });

    const openReplyModal = (c: ContactRow) => {
        setActiveContact(c);
        replyForm.setData({
            subject: `Re: ${c.subject}`,
            mail_body: '',
        });
        replyForm.clearErrors();
    };

    const submitReply = (e: FormEvent) => {
        e.preventDefault();
        if (!activeContact) return;
        replyForm.post(`/admin/users/contact/reply/${activeContact.id}`, {
            onSuccess: () => {
                setActiveContact(null);
                toast.success('Reply saved', `Reply sent to ${activeContact.email}.`);
            },
        });
    };

    const columns: ColumnDef<ContactRow>[] = [
        {
            id: 'sender',
            header: 'Sender',
            accessor: (c) => (
                <div>
                    <p className="font-semibold text-slate-900">{c.name}</p>
                    <p className="text-xs text-slate-500">{c.email}</p>
                </div>
            ),
        },
        {
            id: 'subject',
            header: 'Subject & Message',
            accessor: (c) => (
                <div className="max-w-md">
                    <p className="font-medium text-slate-800">{c.subject}</p>
                    <p className="text-xs text-slate-500 line-clamp-2">{c.message}</p>
                </div>
            ),
        },
        {
            id: 'status',
            header: 'Status',
            accessor: (c) => (
                <StatusBadge
                    status={c.reply ? 'approved' : c.seen ? 'confirmed' : 'pending'}
                    label={c.reply ? 'Replied' : c.seen ? 'Seen' : 'Unread'}
                />
            ),
        },
        {
            id: 'created_at',
            header: 'Received',
            accessor: (c) => <span className="text-xs text-slate-500">{formatDateTime(c.created_at)}</span>,
        },
        {
            id: 'actions',
            header: 'Actions',
            align: 'right',
            accessor: (c) => (
                <div className="inline-flex items-center gap-1.5">
                    <button
                        type="button"
                        onClick={() => openReplyModal(c)}
                        className="inline-flex items-center gap-1 rounded-lg border border-teal-200 bg-teal-50 px-2.5 py-1 text-xs font-semibold text-teal-800 hover:bg-teal-100"
                        title="View & reply by email"
                    >
                        {c.reply ? <Eye className="h-3.5 w-3.5" /> : <Mail className="h-3.5 w-3.5" />}
                        {c.reply ? 'Inspect' : 'Reply'}
                    </button>
                    <button
                        type="button"
                        onClick={() => setDeleteTarget(c)}
                        className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                        title="Delete message"
                    >
                        <Trash2 className="h-3.5 w-3.5" />
                    </button>
                </div>
            ),
        },
    ];

    return (
        <div className="space-y-5">
            <DataTable
                columns={columns}
                data={contacts.data}
                search={{
                    value: search,
                    placeholder: 'Search sender name, email, subject...',
                    onChange: (val) => {
                        setSearch(val);
                        router.get(
                            '/admin/users/contact/contact-list',
                            { search: val || undefined },
                            { preserveState: true, replace: true },
                        );
                    },
                }}
                toolbarSlot={
                    <a
                        href={`/admin/users/contact/contact-list-export?type=excel&search=${encodeURIComponent(search)}`}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                        <Download className="h-3.5 w-3.5" />
                        Export XLSX
                    </a>
                }
                pagination={{
                    currentPage: contacts.current_page,
                    perPage: contacts.per_page,
                    total: contacts.total,
                    lastPage: contacts.last_page,
                    onPageChange: (p) =>
                        router.get(
                            '/admin/users/contact/contact-list',
                            { search: search || undefined, page: p },
                            { preserveState: true, replace: true },
                        ),
                }}
                emptyState={{
                    icon: <MessageSquare className="h-8 w-8" />,
                    title: 'No contact messages found',
                    description: 'Customer inquiries submitted through Contact Us will appear here.',
                }}
            />

            {/* View & Email Reply Modal */}
            {activeContact && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
                    <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-2xl overflow-hidden">
                        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
                            <div>
                                <h2 className="text-base font-semibold text-slate-900">Contact Inquiry #{activeContact.id}</h2>
                                <p className="text-xs text-slate-500">
                                    From {activeContact.name} ({activeContact.email})
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setActiveContact(null)}
                                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        </div>

                        <div className="p-5 space-y-4 max-h-[80vh] overflow-y-auto">
                            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs space-y-1.5">
                                <p className="font-semibold text-slate-900">Subject: {activeContact.subject}</p>
                                <p className="whitespace-pre-wrap text-slate-700 leading-relaxed">{activeContact.message}</p>
                            </div>

                            {activeContact.reply && (
                                <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 p-3.5 text-xs space-y-1">
                                    <p className="font-semibold text-emerald-900">Previous Reply Sent</p>
                                    <p className="whitespace-pre-wrap text-emerald-800">{activeContact.reply}</p>
                                </div>
                            )}

                            <form onSubmit={submitReply} className="space-y-3 border-t border-slate-100 pt-3">
                                <FormField name="subject" label="Email Subject" required error={replyForm.errors.subject}>
                                    <input
                                        id="subject"
                                        type="text"
                                        required
                                        value={replyForm.data.subject}
                                        onChange={(e) => replyForm.setData('subject', e.target.value)}
                                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                    />
                                </FormField>
                                <FormField name="mail_body" label="Reply Message" required error={replyForm.errors.mail_body}>
                                    <textarea
                                        id="mail_body"
                                        rows={4}
                                        required
                                        value={replyForm.data.mail_body}
                                        onChange={(e) => replyForm.setData('mail_body', e.target.value)}
                                        placeholder="Write your response to the customer..."
                                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                    />
                                </FormField>
                                <div className="flex justify-end gap-2 pt-2">
                                    <button
                                        type="button"
                                        onClick={() => setActiveContact(null)}
                                        className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700"
                                    >
                                        Close
                                    </button>
                                    <button
                                        type="submit"
                                        disabled={replyForm.processing}
                                        className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                                    >
                                        <Send className="h-3.5 w-3.5" />
                                        {replyForm.processing ? 'Sending...' : 'Send Email Reply'}
                                    </button>
                                </div>
                            </form>
                        </div>
                    </div>
                </div>
            )}

            <ConfirmModal
                open={deleteTarget !== null}
                onOpenChange={(o) => !o && setDeleteTarget(null)}
                title="Delete Contact Message"
                description={`Delete message from ${deleteTarget?.name ?? ''} (${deleteTarget?.email ?? ''})?`}
                confirmLabel="Delete Message"
                tone="danger"
                onConfirm={async () => {
                    if (!deleteTarget) return;
                    router.delete(`/admin/users/contact/delete/${deleteTarget.id}`);
                }}
            />
        </div>
    );
}

export default function Contacts(props: ContactsProps) {
    return (
        <AdminShell
            title="Contact Us Messages"
            subtitle="Read customer contact inquiries and dispatch direct email replies."
        >
            <Head title="Contact Messages" />
            <ContactsContent {...props} />
        </AdminShell>
    );
}
