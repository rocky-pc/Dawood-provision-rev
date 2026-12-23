import { Head, router, useForm } from '@inertiajs/react';
import axios from 'axios';
import { CreditCard, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { DataTable, type ColumnDef } from '@/components/ui/DataTable';
import { FormField, FormSection } from '@/components/ui/FormSection';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { StatusToggle } from '@/components/ui/StatusToggle';
import { useToast } from '@/components/ui/ToastProvider';
import { AdminShell } from '@/layouts/AdminShell';

interface MethodField {
    input_name: string;
    input_data: string;
}

interface MethodInfoField {
    customer_input: string;
    customer_placeholder: string;
    is_required: boolean;
}

interface OfflineMethodRow {
    id: number;
    method_name: string;
    method_fields: MethodField[];
    method_informations: MethodInfoField[];
    status: number;
    created_at?: string | null;
}

export default function OfflinePayment({
    methods,
    filters,
}: {
    methods: OfflineMethodRow[];
    offlinePaymentStatus: number;
    filters: { status: string; search: string };
}) {
    const toast = useToast();
    const [editingId, setEditingId] = useState<number | null>(null);
    const [deleteId, setDeleteId] = useState<number | null>(null);
    const [search, setSearch] = useState(filters.search ?? '');

    const form = useForm<{
        method_name: string;
        method_fields: MethodField[];
        method_informations: MethodInfoField[];
    }>({
        method_name: '',
        method_fields: [{ input_name: 'Account Number', input_data: '' }],
        method_informations: [{ customer_input: 'Transaction Reference', customer_placeholder: 'Enter reference ID', is_required: true }],
    });

    const startEdit = (row: OfflineMethodRow) => {
        setEditingId(row.id);
        form.setData({
            method_name: row.method_name,
            method_fields: row.method_fields.length > 0 ? row.method_fields : [{ input_name: '', input_data: '' }],
            method_informations:
                row.method_informations.length > 0
                    ? row.method_informations
                    : [{ customer_input: '', customer_placeholder: '', is_required: true }],
        });
    };

    const submit = (e: FormEvent) => {
        e.preventDefault();
        if (editingId) {
            form.put(`/admin/business-settings/offline-payment/update/${editingId}`, {
                onSuccess: () => {
                    setEditingId(null);
                    form.reset();
                },
            });
        } else {
            form.post('/admin/business-settings/offline-payment/store', {
                onSuccess: () => form.reset(),
            });
        }
    };

    const columns: ColumnDef<OfflineMethodRow>[] = [
        {
            id: 'name',
            header: 'Method Name',
            accessor: (r) => (
                <div className="flex items-center gap-2">
                    <CreditCard className="h-4 w-4 text-teal-700" />
                    <span className="font-semibold text-slate-900">{r.method_name}</span>
                </div>
            ),
        },
        {
            id: 'fields',
            header: 'Payment Details',
            accessor: (r) => (
                <div className="text-xs text-slate-600 space-y-0.5">
                    {r.method_fields.map((f, i) => (
                        <p key={i}>
                            <span className="font-medium text-slate-800">{f.input_name}:</span> {f.input_data}
                        </p>
                    ))}
                </div>
            ),
        },
        {
            id: 'status',
            header: 'Status',
            accessor: (r) => (
                <div className="inline-flex items-center gap-2">
                    <StatusToggle
                        checked={r.status === 1}
                        label={`Toggle ${r.method_name}`}
                        onToggle={async (next) => {
                            await axios.post(`/admin/business-settings/offline-payment/status/${r.id}`, { status: next ? 1 : 0 });
                            toast.success('Updated', `${r.method_name} is now ${next ? 'active' : 'inactive'}.`);
                            router.reload();
                        }}
                    />
                    <StatusBadge status={r.status === 1 ? 'online' : 'offline'} label={r.status === 1 ? 'Active' : 'Inactive'} />
                </div>
            ),
        },
        {
            id: 'actions',
            header: 'Actions',
            align: 'right',
            accessor: (r) => (
                <div className="inline-flex items-center gap-1.5">
                    <button
                        type="button"
                        onClick={() => startEdit(r)}
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                    >
                        <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                        type="button"
                        onClick={() => setDeleteId(r.id)}
                        className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                    >
                        <Trash2 className="h-3.5 w-3.5" />
                    </button>
                </div>
            ),
        },
    ];

    return (
        <AdminShell title="Offline Payment Methods" subtitle="Configure PayNow / Bank Transfer methods for customer offline checkout.">
            <Head title="Offline Payment Methods" />

            <form onSubmit={submit} className="space-y-4">
                <FormSection title={editingId ? 'Edit Offline Method' : 'Add Offline Payment Method'} columns={1}>
                    <FormField name="method_name" label="Method Name (e.g., PayNow UEN, DBS Bank Transfer)" required error={form.errors.method_name}>
                        <input
                            id="method_name"
                            type="text"
                            value={form.data.method_name}
                            onChange={(e) => form.setData('method_name', e.target.value)}
                            className="w-full max-w-md rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                        />
                    </FormField>

                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                        <div className="rounded-lg border border-slate-200 p-3.5 space-y-2.5 bg-slate-50/50">
                            <div className="flex items-center justify-between">
                                <span className="text-xs font-semibold text-slate-700">Payment Account Details</span>
                                <button
                                    type="button"
                                    onClick={() =>
                                        form.setData('method_fields', [...form.data.method_fields, { input_name: '', input_data: '' }])
                                    }
                                    className="text-xs font-medium text-teal-700 hover:underline"
                                >
                                    + Add Field
                                </button>
                            </div>
                            {form.data.method_fields.map((f, idx) => (
                                <div key={idx} className="grid grid-cols-2 gap-2">
                                    <input
                                        type="text"
                                        placeholder="Label (e.g., UEN)"
                                        value={f.input_name}
                                        onChange={(e) => {
                                            const copy = [...form.data.method_fields];
                                            copy[idx] = { ...copy[idx], input_name: e.target.value };
                                            form.setData('method_fields', copy);
                                        }}
                                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                                    />
                                    <input
                                        type="text"
                                        placeholder="Value (e.g., 202612345D)"
                                        value={f.input_data}
                                        onChange={(e) => {
                                            const copy = [...form.data.method_fields];
                                            copy[idx] = { ...copy[idx], input_data: e.target.value };
                                            form.setData('method_fields', copy);
                                        }}
                                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                                    />
                                </div>
                            ))}
                        </div>

                        <div className="rounded-lg border border-slate-200 p-3.5 space-y-2.5 bg-slate-50/50">
                            <div className="flex items-center justify-between">
                                <span className="text-xs font-semibold text-slate-700">Customer Verification Inputs</span>
                                <button
                                    type="button"
                                    onClick={() =>
                                        form.setData('method_informations', [
                                            ...form.data.method_informations,
                                            { customer_input: '', customer_placeholder: '', is_required: false },
                                        ])
                                    }
                                    className="text-xs font-medium text-teal-700 hover:underline"
                                >
                                    + Add Input
                                </button>
                            </div>
                            {form.data.method_informations.map((info, idx) => (
                                <div key={idx} className="grid grid-cols-2 gap-2">
                                    <input
                                        type="text"
                                        placeholder="Field Label"
                                        value={info.customer_input}
                                        onChange={(e) => {
                                            const copy = [...form.data.method_informations];
                                            copy[idx] = { ...copy[idx], customer_input: e.target.value };
                                            form.setData('method_informations', copy);
                                        }}
                                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                                    />
                                    <input
                                        type="text"
                                        placeholder="Placeholder"
                                        value={info.customer_placeholder}
                                        onChange={(e) => {
                                            const copy = [...form.data.method_informations];
                                            copy[idx] = { ...copy[idx], customer_placeholder: e.target.value };
                                            form.setData('method_informations', copy);
                                        }}
                                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                                    />
                                </div>
                            ))}
                        </div>
                    </div>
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
                        className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-5 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                    >
                        <Plus className="h-4 w-4" />
                        {editingId ? 'Update Method' : 'Save Method'}
                    </button>
                </div>
            </form>

            <DataTable
                columns={columns}
                data={methods}
                search={{
                    value: search,
                    placeholder: 'Search method name...',
                    onChange: (val) => {
                        setSearch(val);
                        router.get('/admin/business-settings/offline-payment', { search: val }, { preserveState: true, replace: true });
                    },
                }}
            />

            <ConfirmModal
                open={deleteId !== null}
                onOpenChange={(o) => !o && setDeleteId(null)}
                title="Delete Offline Payment Method"
                description="Are you sure you want to remove this offline payment method?"
                confirmLabel="Delete"
                onConfirm={async () => {
                    if (deleteId) {
                        router.delete(`/admin/business-settings/offline-payment/delete/${deleteId}`);
                    }
                }}
            />
        </AdminShell>
    );
}
