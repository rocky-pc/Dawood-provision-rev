import { Head, Link, router, useForm } from '@inertiajs/react';
import { ArrowLeft, FileText, HelpCircle, Plus, Save, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { DataTable, type ColumnDef } from '@/components/ui/DataTable';
import { FormField, FormSection } from '@/components/ui/FormSection';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useToast } from '@/components/ui/ToastProvider';
import { AdminShell } from '@/layouts/AdminShell';
import type { Paginated } from '@/types';

interface FaqRow {
    id: number;
    question: string;
    answer: string;
    priority: number;
    status: boolean;
}

interface AdditionalSetupProps {
    faqs: Paginated<FaqRow> | FaqRow[];
    terms?: { title?: string; description?: string } | string | null;
}

function unwrapRows<T>(source: Paginated<T> | T[]): T[] {
    return Array.isArray(source) ? source : source.data;
}

function AdditionalSetupContent({ faqs, terms }: AdditionalSetupProps) {
    const toast = useToast();
    const faqRows = unwrapRows(faqs);
    const [deleteId, setDeleteId] = useState<number | null>(null);

    const faqForm = useForm({
        question: '',
        answer: '',
        priority: '1',
    });

    const initialTitle = typeof terms === 'object' && terms !== null ? terms.title ?? 'ProCustomer Membership Terms' : 'ProCustomer Membership Terms';
    const initialDesc = typeof terms === 'object' && terms !== null ? terms.description ?? '' : String(terms ?? '');

    const termsForm = useForm({
        title: initialTitle,
        description: initialDesc,
    });

    const submitFaq = (e: FormEvent) => {
        e.preventDefault();
        faqForm.post('/admin/pro-customer/faq/store', {
            onSuccess: () => {
                faqForm.reset();
                toast.success('FAQ added');
            },
        });
    };

    const submitTerms = (e: FormEvent) => {
        e.preventDefault();
        termsForm.post('/admin/pro-customer/terms', {
            preserveScroll: true,
            onSuccess: () => toast.success('Terms & Conditions updated'),
        });
    };

    const columns: ColumnDef<FaqRow>[] = [
        {
            id: 'priority',
            header: '#',
            align: 'center',
            accessor: (f) => <span className="tabular-nums font-semibold text-slate-600">{f.priority}</span>,
        },
        {
            id: 'qa',
            header: 'Question & Answer',
            accessor: (f) => (
                <div className="max-w-xl">
                    <p className="font-semibold text-slate-900">{f.question}</p>
                    <p className="mt-0.5 text-xs text-slate-600 line-clamp-2">{f.answer}</p>
                </div>
            ),
        },
        {
            id: 'status',
            header: 'Status',
            accessor: (f) => <StatusBadge status={f.status ? 'approved' : 'denied'} label={f.status ? 'Visible' : 'Hidden'} />,
        },
        {
            id: 'actions',
            header: 'Actions',
            align: 'right',
            accessor: (f) => (
                <button
                    type="button"
                    onClick={() => setDeleteId(f.id)}
                    className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                >
                    <Trash2 className="h-3.5 w-3.5" />
                </button>
            ),
        },
    ];

    return (
        <div className="space-y-6">
            {/* FAQs CRUD */}
            <form onSubmit={submitFaq} className="space-y-4">
                <FormSection title="Add ProCustomer FAQ" columns={3}>
                    <FormField name="question" label="Question" required className="md:col-span-2" error={faqForm.errors.question}>
                        <input
                            id="question"
                            type="text"
                            required
                            value={faqForm.data.question}
                            onChange={(e) => faqForm.setData('question', e.target.value)}
                            placeholder="Can I cancel my Pro membership anytime?"
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                    </FormField>
                    <FormField name="priority" label="Display Order" error={faqForm.errors.priority}>
                        <input
                            id="priority"
                            type="number"
                            min="0"
                            value={faqForm.data.priority}
                            onChange={(e) => faqForm.setData('priority', e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                    </FormField>
                    <FormField name="answer" label="Answer" required className="md:col-span-3" error={faqForm.errors.answer}>
                        <textarea
                            id="answer"
                            rows={3}
                            required
                            value={faqForm.data.answer}
                            onChange={(e) => faqForm.setData('answer', e.target.value)}
                            placeholder="Yes, you may cancel auto-renewal from your account settings before the next billing cycle."
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                    </FormField>
                </FormSection>

                <div className="flex justify-end">
                    <button
                        type="submit"
                        disabled={faqForm.processing}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-5 py-2 text-sm font-semibold text-white hover:bg-teal-800"
                    >
                        <Plus className="h-4 w-4" />
                        Add FAQ
                    </button>
                </div>
            </form>

            <DataTable
                columns={columns}
                data={faqRows}
                emptyState={{
                    icon: <HelpCircle className="h-8 w-8" />,
                    title: 'No FAQs added yet',
                    description: 'Add frequently asked questions displayed on the ProCustomer sign-up page.',
                }}
            />

            {/* Terms & Conditions */}
            <form onSubmit={submitTerms} className="space-y-4">
                <FormSection
                    title="ProCustomer Terms & Conditions"
                    description="Legal terms displayed before a customer subscribes to a Pro membership."
                    columns={1}
                >
                    <FormField name="terms_title" label="Document Title" required error={termsForm.errors.title}>
                        <input
                            id="terms_title"
                            type="text"
                            required
                            value={termsForm.data.title}
                            onChange={(e) => termsForm.setData('title', e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                    </FormField>
                    <FormField name="terms_description" label="Terms Content" required error={termsForm.errors.description}>
                        <textarea
                            id="terms_description"
                            rows={7}
                            required
                            value={termsForm.data.description}
                            onChange={(e) => termsForm.setData('description', e.target.value)}
                            placeholder="Enter ProCustomer membership terms and conditions..."
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                    </FormField>
                    <div className="flex justify-end">
                        <button
                            type="submit"
                            disabled={termsForm.processing}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-5 py-2 text-sm font-semibold text-white hover:bg-slate-800"
                        >
                            <FileText className="h-4 w-4" />
                            <Save className="h-4 w-4" />
                            {termsForm.processing ? 'Saving...' : 'Save Terms & Conditions'}
                        </button>
                    </div>
                </FormSection>
            </form>

            <ConfirmModal
                open={deleteId !== null}
                onOpenChange={(o) => !o && setDeleteId(null)}
                title="Delete FAQ"
                description="Remove this ProCustomer FAQ item?"
                confirmLabel="Delete FAQ"
                tone="danger"
                onConfirm={async () => {
                    if (deleteId) {
                        router.delete(`/admin/pro-customer/faq/delete/${deleteId}`);
                    }
                }}
            />
        </div>
    );
}

export default function AdditionalSetup(props: AdditionalSetupProps) {
    return (
        <AdminShell
            title="ProCustomer FAQs & Terms"
            subtitle="Manage customer-facing membership FAQs and legal terms & conditions."
            actions={
                <Link
                    href="/admin/pro-customer/plan"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Back to Plans
                </Link>
            }
        >
            <Head title="ProCustomer FAQs & Terms" />
            <AdditionalSetupContent {...props} />
        </AdminShell>
    );
}
