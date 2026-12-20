import { Head, Link, router } from '@inertiajs/react';
import axios from 'axios';
import {
    MessageSquare,
    Paperclip,
    Search,
    Send,
    Settings,
    Sparkles,
    User as UserIcon,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useToast } from '@/components/ui/ToastProvider';
import { AdminShell } from '@/layouts/AdminShell';
import { formatDateTime } from '@/lib/format';
import type { Paginated } from '@/types';

interface PartyInfo {
    id: number;
    user_id?: number | null;
    deliveryman_id?: number | null;
    vendor_id?: number | null;
    admin_id?: number | null;
    f_name?: string | null;
    l_name?: string | null;
    phone?: string | null;
    email?: string | null;
}

interface ChatMessageRow {
    id: number;
    conversation_id: number;
    sender_id: number;
    message?: string | null;
    file?: string | null;
    order_id?: number | null;
    is_seen?: boolean;
    created_at?: string | null;
}

interface ConversationRow {
    id: number;
    sender_id: number;
    sender_type: string;
    receiver_id: number;
    receiver_type: string;
    unread_message_count: number;
    last_message_time?: string | null;
    counterparty?: PartyInfo | null;
    sender?: PartyInfo | null;
    receiver?: PartyInfo | null;
    last_message?: ChatMessageRow | null;
}

interface CannedReply {
    id: number;
    question_for?: string | null;
    question: string;
    message: string;
    status: boolean;
}

interface ChatProps {
    conversations: Paginated<ConversationRow> | ConversationRow[];
    automatedMessages?: CannedReply[];
    totalConversations?: number;
    unreadConversations?: number;
    filters?: {
        search?: string;
        unread?: boolean;
    };
}

function unwrapRows<T>(source?: Paginated<T> | T[]): T[] {
    if (!source) return [];
    return Array.isArray(source) ? source : source.data;
}

function extractAxiosError(err: unknown, fallback: string): string {
    if (axios.isAxiosError(err)) {
        const data = err.response?.data as { message?: string } | undefined;
        if (data?.message) return data.message;
    }
    return err instanceof Error ? err.message : fallback;
}

function resolveCounterparty(conv: ConversationRow): { info: PartyInfo | null | undefined; userType: string } {
    const isAdminSender = conv.sender_type === 'admin';
    const info = conv.counterparty ?? (isAdminSender ? conv.receiver : conv.sender);
    const rawType = isAdminSender ? conv.receiver_type : conv.sender_type;
    return { info, userType: rawType || 'customer' };
}

function ChatContent({
    conversations,
    automatedMessages = [],
    totalConversations,
    unreadConversations,
    filters,
}: ChatProps) {
    const toast = useToast();
    const convRows = unwrapRows(conversations);
    const [search, setSearch] = useState(filters?.search ?? '');
    const [unreadOnly, setUnreadOnly] = useState(Boolean(filters?.unread ?? false));
    const [selectedConv, setSelectedConv] = useState<ConversationRow | null>(null);
    const [counterpartyInfo, setCounterpartyInfo] = useState<PartyInfo | null>(null);
    const [threadMessages, setThreadMessages] = useState<ChatMessageRow[]>([]);
    const [loadingThread, setLoadingThread] = useState(false);
    const [replyText, setReplyText] = useState('');
    const [attachments, setAttachments] = useState<File[]>([]);
    const [sending, setSending] = useState(false);
    const bottomRef = useRef<HTMLDivElement | null>(null);

    const openConversation = async (conv: ConversationRow) => {
        setSelectedConv(conv);
        const { info } = resolveCounterparty(conv);
        setCounterpartyInfo(info ?? null);
        setLoadingThread(true);
        try {
            const { data } = await axios.get<{
                conversation?: ConversationRow;
                counterparty?: PartyInfo | null;
                messages?: ChatMessageRow[];
            }>(`/admin/message/view/${conv.id}`);
            if (data?.counterparty) setCounterpartyInfo(data.counterparty);
            if (Array.isArray(data?.messages)) setThreadMessages(data.messages);
        } catch (err) {
            toast.error('Load error', extractAxiosError(err, 'Unable to load conversation thread.'));
        } finally {
            setLoadingThread(false);
        }
    };

    useEffect(() => {
        if (!selectedConv && convRows.length > 0) {
            void openConversation(convRows[0]);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    useEffect(() => {
        bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [threadMessages.length]);

    const activeCanned = useMemo(() => automatedMessages.filter((a) => a.status), [automatedMessages]);

    const sendReply = async (e: FormEvent) => {
        e.preventDefault();
        if (!selectedConv) return;
        if (!replyText.trim() && attachments.length === 0) return;

        const formData = new FormData();
        formData.append('message', replyText.trim());
        attachments.forEach((f) => formData.append('images[]', f));

        setSending(true);
        try {
            const { data } = await axios.post<{ message?: ChatMessageRow }>(
                `/admin/message/store/${selectedConv.id}`,
                formData,
                { headers: { 'Content-Type': 'multipart/form-data' } },
            );
            if (data?.message) {
                setThreadMessages((prev) => [...prev, data.message!]);
            }
            setReplyText('');
            setAttachments([]);
        } catch (err) {
            toast.error('Send failed', extractAxiosError(err, 'Unable to send message.'));
        } finally {
            setSending(false);
        }
    };

    const applyFilter = (nextSearch: string, nextUnread: boolean) => {
        router.get(
            '/admin/message/list',
            {
                search: nextSearch || undefined,
                unread: nextUnread ? 1 : undefined,
            },
            { preserveState: true, replace: true },
        );
    };

    const activeCounterparty = selectedConv ? resolveCounterparty(selectedConv) : null;
    const displayParty = counterpartyInfo ?? activeCounterparty?.info;

    return (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 min-h-[620px]">
            {/* Left Conversation Rail */}
            <div className="lg:col-span-4 rounded-xl border border-slate-200 bg-white shadow-xs flex flex-col overflow-hidden">
                <div className="p-3.5 border-b border-slate-200 space-y-2.5 bg-slate-50/70">
                    <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-800">
                            Inbox ({totalConversations ?? convRows.length})
                        </span>
                        <button
                            type="button"
                            onClick={() => {
                                const next = !unreadOnly;
                                setUnreadOnly(next);
                                applyFilter(search, next);
                            }}
                            className={`rounded-full px-2.5 py-0.5 font-semibold transition-colors ${
                                unreadOnly
                                    ? 'bg-teal-700 text-white'
                                    : 'border border-slate-300 bg-white text-slate-600 hover:bg-slate-100'
                            }`}
                        >
                            Unread ({unreadConversations ?? 0})
                        </button>
                    </div>
                    <div className="relative">
                        <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                        <input
                            type="search"
                            value={search}
                            onChange={(e) => {
                                setSearch(e.target.value);
                                applyFilter(e.target.value, unreadOnly);
                            }}
                            placeholder="Search name or phone..."
                            className="w-full rounded-lg border border-slate-300 bg-white pl-8 pr-3 py-1.5 text-xs focus:border-teal-700 focus:outline-none"
                        />
                    </div>
                </div>

                <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
                    {convRows.length === 0 ? (
                        <div className="p-8 text-center text-xs text-slate-500">
                            <MessageSquare className="mx-auto mb-2 h-6 w-6 text-slate-300" />
                            No conversations match this filter.
                        </div>
                    ) : (
                        convRows.map((conv) => {
                            const { info, userType } = resolveCounterparty(conv);
                            const isSelected = selectedConv?.id === conv.id;
                            const name = info ? `${info.f_name ?? ''} ${info.l_name ?? ''}`.trim() : `Thread #${conv.id}`;
                            return (
                                <button
                                    key={conv.id}
                                    type="button"
                                    onClick={() => void openConversation(conv)}
                                    className={`w-full flex items-start gap-3 px-4 py-3 text-left transition-colors ${
                                        isSelected ? 'bg-teal-50/80 border-l-2 border-l-teal-700' : 'hover:bg-slate-50'
                                    }`}
                                >
                                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-200 text-xs font-bold text-slate-700">
                                        {(name?.[0] ?? 'U').toUpperCase()}
                                    </div>
                                    <div className="min-w-0 flex-1">
                                        <div className="flex items-center justify-between gap-2">
                                            <p className="truncate text-xs font-semibold text-slate-900">{name || 'User'}</p>
                                            {conv.unread_message_count > 0 && (
                                                <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-teal-700 px-1.5 text-[10px] font-bold text-white tabular-nums">
                                                    {conv.unread_message_count}
                                                </span>
                                            )}
                                        </div>
                                        <p className="truncate text-[11px] text-slate-500">
                                            <span className="capitalize font-medium text-teal-700">{userType}</span> ·{' '}
                                            {conv.last_message?.message ?? 'Attachment'}
                                        </p>
                                    </div>
                                </button>
                            );
                        })
                    )}
                </div>
            </div>

            {/* Right Conversation Workspace */}
            <div className="lg:col-span-8 rounded-xl border border-slate-200 bg-white shadow-xs flex flex-col overflow-hidden">
                {selectedConv && activeCounterparty ? (
                    <>
                        {/* Thread Header */}
                        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 bg-slate-50/60">
                            <div className="flex items-center gap-3">
                                <div className="flex h-9 w-9 items-center justify-center rounded-full bg-teal-700 text-white">
                                    <UserIcon className="h-4 w-4" />
                                </div>
                                <div>
                                    <p className="text-sm font-semibold text-slate-900">
                                        {displayParty
                                            ? `${displayParty.f_name ?? ''} ${displayParty.l_name ?? ''}`.trim()
                                            : `Conversation #${selectedConv.id}`}
                                    </p>
                                    <p className="text-xs text-slate-500">
                                        <span className="capitalize">{activeCounterparty.userType}</span> ·{' '}
                                        {displayParty?.phone ?? displayParty?.email ?? ''}
                                    </p>
                                </div>
                            </div>
                            <Link
                                href="/admin/business-settings/automated-message"
                                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                            >
                                <Settings className="h-3.5 w-3.5" />
                                Manage Quick Replies
                            </Link>
                        </div>

                        {/* Messages Stream */}
                        <div className="flex-1 overflow-y-auto p-5 space-y-3 bg-slate-50/40 max-h-[380px]">
                            {loadingThread ? (
                                <p className="text-center text-xs text-slate-500 py-8">Loading messages...</p>
                            ) : threadMessages.length === 0 ? (
                                <p className="text-center text-xs text-slate-500 py-8">
                                    No messages in this conversation yet. Send a greeting or pick a canned reply below.
                                </p>
                            ) : (
                                threadMessages.map((msg) => {
                                    const fromCounterparty = displayParty && msg.sender_id === displayParty.id;
                                    return (
                                        <div
                                            key={msg.id}
                                            className={`flex flex-col ${fromCounterparty ? 'items-start' : 'items-end'}`}
                                        >
                                            <div
                                                className={`max-w-[75%] rounded-2xl px-4 py-2.5 text-xs leading-relaxed shadow-xs ${
                                                    fromCounterparty
                                                        ? 'bg-white border border-slate-200 text-slate-800'
                                                        : 'bg-teal-700 text-white'
                                                }`}
                                            >
                                                {msg.order_id && (
                                                    <Link
                                                        href={`/admin/order/details/${msg.order_id}`}
                                                        className={`mb-1 inline-block rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                                                            fromCounterparty
                                                                ? 'bg-teal-50 text-teal-800'
                                                                : 'bg-teal-800 text-teal-100'
                                                        }`}
                                                    >
                                                        Order #{msg.order_id}
                                                    </Link>
                                                )}
                                                {msg.message && <p className="whitespace-pre-wrap">{msg.message}</p>}
                                            </div>
                                            <span className="mt-1 text-[10px] text-slate-400">
                                                {formatDateTime(msg.created_at)}
                                            </span>
                                        </div>
                                    );
                                })
                            )}
                            <div ref={bottomRef} />
                        </div>

                        {/* Canned AutomatedMessage Quick Replies */}
                        {activeCanned.length > 0 && (
                            <div className="border-t border-slate-200 bg-white px-4 py-2.5">
                                <div className="flex items-center gap-1.5 mb-1.5 text-[11px] font-semibold text-slate-500">
                                    <Sparkles className="h-3.5 w-3.5 text-teal-700" />
                                    Quick Replies
                                </div>
                                <div className="flex flex-wrap gap-1.5">
                                    {activeCanned.map((canned) => (
                                        <button
                                            key={canned.id}
                                            type="button"
                                            onClick={() =>
                                                setReplyText((prev) => (prev ? `${prev}\n${canned.message}` : canned.message))
                                            }
                                            className="rounded-full border border-teal-200 bg-teal-50 px-3 py-1 text-xs font-medium text-teal-800 hover:bg-teal-100"
                                            title={canned.message}
                                        >
                                            {canned.question}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        )}

                        {/* Reply Composer */}
                        <form onSubmit={sendReply} className="border-t border-slate-200 bg-white p-3.5 flex items-end gap-2">
                            <label className="cursor-pointer rounded-lg border border-slate-300 p-2 text-slate-500 hover:bg-slate-50">
                                <Paperclip className="h-4 w-4" />
                                <input
                                    type="file"
                                    multiple
                                    accept="image/*"
                                    className="hidden"
                                    onChange={(e) => setAttachments(Array.from(e.target.files ?? []))}
                                />
                            </label>
                            <div className="flex-1">
                                {attachments.length > 0 && (
                                    <p className="mb-1 text-[11px] text-teal-700 font-medium">
                                        {attachments.length} file(s) attached
                                    </p>
                                )}
                                <textarea
                                    rows={2}
                                    value={replyText}
                                    onChange={(e) => setReplyText(e.target.value)}
                                    placeholder="Type a reply or click a quick-reply pill above..."
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                                />
                            </div>
                            <button
                                type="submit"
                                disabled={sending || (!replyText.trim() && attachments.length === 0)}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                            >
                                <Send className="h-3.5 w-3.5" />
                                Send
                            </button>
                        </form>
                    </>
                ) : (
                    <div className="flex-1 flex flex-col items-center justify-center p-10 text-center text-slate-500">
                        <MessageSquare className="h-10 w-10 text-slate-300 mb-3" />
                        <p className="text-sm font-semibold text-slate-800">Select a conversation</p>
                        <p className="mt-1 text-xs">Choose a customer or deliveryman thread from the left rail to respond.</p>
                    </div>
                )}
            </div>
        </div>
    );
}

export default function Chat(props: ChatProps) {
    return (
        <AdminShell
            title="Live Support Chat"
            subtitle="Respond to customer and delivery partner conversations with one-click canned quick replies."
        >
            <Head title="Live Support Chat" />
            <ChatContent {...props} />
        </AdminShell>
    );
}
