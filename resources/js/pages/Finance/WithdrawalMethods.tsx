import { Head, router } from '@inertiajs/react';
import axios from 'axios';
import {
    CheckCircle2,
    CreditCard,
    Eye,
    Loader2,
    PauseCircle,
    Pencil,
    Plus,
    Star,
    Trash2,
    X,
} from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { DataTable, type ColumnDef } from '@/components/ui/DataTable';
import { FormField, FormSection } from '@/components/ui/FormSection';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { StatusToggle } from '@/components/ui/StatusToggle';
import { useToast } from '@/components/ui/ToastProvider';
import { AdminShell } from '@/layouts/AdminShell';
import type { Paginated } from '@/types';

type InputFieldType = 'string' | 'number' | 'date' | 'email' | 'phone';

export interface WithdrawalMethodField {
    input_name: string;
    input_type: InputFieldType;
    placeholder: string;
    is_required: boolean;
}

interface WithdrawalMethodRow {
    id: number;
    method_name: string;
    method_fields: WithdrawalMethodField[] | string | null;
    is_default: boolean | number;
    is_active: boolean | number;
    created_at?: string | null;
    withdraw_requests_count?: number;
    payees_count?: number;
}

interface WithdrawalMethodsProps {
    withdrawalMethods?: Paginated<WithdrawalMethodRow> | WithdrawalMethodRow[];
    withdrawal_methods?: Paginated<WithdrawalMethodRow> | WithdrawalMethodRow[];
    methods?: Paginated<WithdrawalMethodRow> | WithdrawalMethodRow[];
    summary?: {
        total?: number;
        active?: number;
        inactive?: number;
        default?: string | null;
    };
    filters?: {
        search?: string;
    };
}

const INPUT_TYPE_OPTIONS: Array<{ value: InputFieldType; label: string }> = [
    { value: 'string', label: 'Text' },
    { value: 'number', label: 'Number' },
    { value: 'email', label: 'Email' },
    { value: 'phone', label: 'Phone' },
    { value: 'date', label: 'Date' },
];

const EMPTY_FIELD = (): WithdrawalMethodField => ({
    input_name: '',
    input_type: 'string',
    placeholder: '',
    is_required: true,
});

function unwrapRows<T>(source?: Paginated<T> | T[]): T[] {
    if (!source) return [];
    return Array.isArray(source) ? source : source.data;
}

function extractAxiosError(err: unknown, fallback: string): string {
    if (axios.isAxiosError(err)) {
        const data = err.response?.data as { message?: string; errors?: Record<string, string[]> | Array<{ message?: string }> } | undefined;
        if (data?.errors) {
            if (Array.isArray(data.errors) && data.errors[0]?.message) return data.errors[0].message;
            if (!Array.isArray(data.errors)) {
                const first = Object.keys(data.errors)[0];
                if (first && data.errors[first]?.[0]) return data.errors[first][0];
            }
        }
        if (data?.message) return data.message;
    }
    return err instanceof Error ? err.message : fallback;
}

function parseMethodFields(raw: WithdrawalMethodField[] | string | null | undefined): WithdrawalMethodField[] {
    if (!raw) return [];
    let list: unknown = raw;
    if (typeof raw === 'string') {
        try {
            list = JSON.parse(raw);
        } catch {
            return [];
        }
    }
    if (!Array.isArray(list)) return [];
    return list.map((item) => {
        const obj = (typeof item === 'object' && item !== null ? item : {}) as Record<string, unknown>;
        const rawType = String(obj.input_type ?? 'string') as InputFieldType;
        const validType: InputFieldType = INPUT_TYPE_OPTIONS.some((o) => o.value === rawType) ? rawType : 'string';
        return {
            input_name: String(obj.input_name ?? ''),
            input_type: validType,
            placeholder: String(obj.placeholder ?? ''),
            is_required: Boolean(obj.is_required ?? true),
        };
    });
}

function WithdrawalMethodsContent({
    withdrawalMethods,
    withdrawal_methods,
    methods,
    summary,
    filters,
}: WithdrawalMethodsProps) {
    const toast = useToast();
    const source = withdrawalMethods ?? withdrawal_methods ?? methods;
    const rows = unwrapRows(source);
    const pagination = source && !Array.isArray(source) ? source : null;

    const [search, setSearch] = useState(filters?.search ?? '');
    const [editingId, setEditingId] = useState<number | null>(null);
    const [methodName, setMethodName] = useState('');
    const [isDefault, setIsDefault] = useState(false);
    const [fields, setFields] = useState<WithdrawalMethodField[]>([EMPTY_FIELD()]);
    const [saving, setSaving] = useState(false);

    const [inspectRow, setInspectRow] = useState<WithdrawalMethodRow | null>(null);
    const [deleteId, setDeleteId] = useState<number | null>(null);

    const kpi = useMemo(() => {
        const total = summary?.total ?? pagination?.total ?? rows.length;
        const active = summary?.active ?? rows.filter((r) => Boolean(r.is_active)).length;
        const inactive = summary?.inactive ?? rows.filter((r) => !Boolean(r.is_active)).length;
        const defaultName =
            summary?.default ?? rows.find((r) => Boolean(r.is_default))?.method_name ?? 'None';
        return { total, active, inactive, defaultName };
    }, [summary, pagination, rows]);

    const applySearch = (val: string, page?: number) => {
        router.get(
            '/admin/transactions/withdraw-method/list',
            { search: val || undefined, page },
            { preserveState: true, replace: true },
        );
    };

    const resetForm = () => {
        setEditingId(null);
        setMethodName('');
        setIsDefault(false);
        setFields([EMPTY_FIELD()]);
    };

    const startEdit = (row: WithdrawalMethodRow) => {
        setEditingId(row.id);
        setMethodName(row.method_name);
        setIsDefault(Boolean(row.is_default));
        const parsed = parseMethodFields(row.method_fields);
        setFields(parsed.length > 0 ? parsed : [EMPTY_FIELD()]);
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    const addFieldRow = () => {
        if (fields.length >= 15) {
            toast.warning('Field limit reached', 'Maximum of 15 custom fields per withdrawal method.');
            return;
        }
        setFields((prev) => [...prev, EMPTY_FIELD()]);
    };

    const removeFieldRow = (index: number) => {
        if (fields.length <= 1) {
            toast.warning('At least one field required', 'A withdrawal method must have at least one input field.');
            return;
        }
        setFields((prev) => prev.filter((_, idx) => idx !== index));
    };

    const updateFieldRow = <K extends keyof WithdrawalMethodField>(
        index: number,
        key: K,
        value: WithdrawalMethodField[K],
    ) => {
        setFields((prev) => prev.map((item, idx) => (idx === index ? { ...item, [key]: value } : item)));
    };

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        const trimmedName = methodName.trim();
        if (!trimmedName) {
            toast.error('Method name required', 'Enter a withdrawal method name (e.g. PayNow, Bank Transfer).');
            return;
        }

        const sanitizedFields = fields.map((f) => ({
            input_name: f.input_name.trim(),
            input_type: f.input_type,
            placeholder: f.placeholder.trim(),
            is_required: f.is_required,
        }));

        if (sanitizedFields.some((f) => !f.input_name || !f.placeholder)) {
            toast.error('Incomplete custom fields', 'Every custom field needs both a field name and placeholder text.');
            return;
        }

        const isRequiredMap: Record<number, number> = {};
        sanitizedFields.forEach((f, idx) => {
            if (f.is_required) isRequiredMap[idx] = 1;
        });

        const payload = {
            id: editingId ?? undefined,
            method_name: trimmedName,
            is_default: isDefault ? 1 : 0,
            method_fields: sanitizedFields,
            field_name: sanitizedFields.map((f) => f.input_name),
            field_type: sanitizedFields.map((f) => f.input_type),
            placeholder_text: sanitizedFields.map((f) => f.placeholder),
            is_required: isRequiredMap,
        };

        setSaving(true);
        try {
            if (editingId) {
                await axios.put('/admin/transactions/withdraw-method/update', payload);
                toast.success('Withdrawal method updated', `"${trimmedName}" changes saved.`);
            } else {
                await axios.post('/admin/transactions/withdraw-method/store', payload);
                toast.success('Withdrawal method created', `"${trimmedName}" added to payout options.`);
            }
            resetForm();
            router.reload();
        } catch (err) {
            toast.error('Save failed', extractAxiosError(err, 'Unable to save withdrawal method.'));
        } finally {
            setSaving(false);
        }
    };

    const columns: ColumnDef<WithdrawalMethodRow>[] = [
        {
            id: 'id',
            header: 'ID',
            width: '72px',
            accessor: (m) => <span className="font-mono text-xs text-slate-500">#{m.id}</span>,
        },
        {
            id: 'method_name',
            header: 'Method Name',
            accessor: (m) => (
                <div className="flex items-center gap-2">
                    <CreditCard className="h-4 w-4 text-teal-700 shrink-0" />
                    <div>
                        <p className="font-semibold text-slate-900">{m.method_name}</p>
                        {Boolean(m.is_default) && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-700">
                                <Star className="h-3 w-3 fill-amber-400 text-amber-500" />
                                Default Method
                            </span>
                        )}
                    </div>
                </div>
            ),
        },
        {
            id: 'fields',
            header: 'Custom Input Fields',
            accessor: (m) => {
                const parsed = parseMethodFields(m.method_fields);
                if (parsed.length === 0) return <span className="text-xs text-slate-400">No fields</span>;
                return (
                    <div className="flex flex-wrap gap-1.5 max-w-md">
                        {parsed.map((f, idx) => (
                            <span
                                key={`${m.id}-f-${idx}`}
                                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] text-slate-700"
                            >
                                <span className="font-medium">{f.input_name.replace(/_/g, ' ')}</span>
                                <span className="text-slate-400">({f.input_type})</span>
                                {f.is_required && <span className="text-rose-600 font-bold">*</span>}
                            </span>
                        ))}
                    </div>
                );
            },
        },
        {
            id: 'is_active',
            header: 'Active',
            align: 'center',
            accessor: (m) => (
                <div className="inline-flex items-center gap-2">
                    <StatusToggle
                        checked={Boolean(m.is_active)}
                        label={`Toggle active status for ${m.method_name}`}
                        onToggle={async () => {
                            try {
                                await axios.post('/admin/transactions/withdraw-method/status-update', { id: m.id });
                                toast.success('Method status updated');
                                router.reload();
                            } catch (err) {
                                throw new Error(extractAxiosError(err, 'Unable to update active status.'));
                            }
                        }}
                    />
                    <StatusBadge status={m.is_active ? 'approved' : 'offline'} label={m.is_active ? 'Active' : 'Off'} />
                </div>
            ),
        },
        {
            id: 'is_default',
            header: 'Default',
            align: 'center',
            accessor: (m) => (
                <StatusToggle
                    checked={Boolean(m.is_default)}
                    label={`Set ${m.method_name} as default`}
                    confirm={{
                        title: `Set "${m.method_name}" as Default?`,
                        description: 'Payees without a selected method preference will default to this withdrawal method.',
                        confirmLabel: 'Set Default',
                    }}
                    onToggle={async () => {
                        try {
                            await axios.post('/admin/transactions/withdraw-method/default-status-update', { id: m.id });
                            toast.success('Default withdrawal method updated');
                            router.reload();
                        } catch (err) {
                            throw new Error(extractAxiosError(err, 'Unable to update default method.'));
                        }
                    }}
                />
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
                        onClick={() => setInspectRow(m)}
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                        title="Preview form fields"
                    >
                        <Eye className="h-3.5 w-3.5" />
                    </button>
                    <button
                        type="button"
                        onClick={() => startEdit(m)}
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                        title="Edit method"
                    >
                        <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                        type="button"
                        onClick={() => setDeleteId(m.id)}
                        className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                        title="Delete method"
                    >
                        <Trash2 className="h-3.5 w-3.5" />
                    </button>
                </div>
            ),
        },
    ];

    return (
        <div className="space-y-6">
            {/* Summary Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                    <div className="flex items-center justify-between text-xs text-slate-500">
                        <span>Methods Set Up</span>
                        <CreditCard className="h-4 w-4 text-teal-700" />
                    </div>
                    <p className="mt-1.5 text-2xl font-bold tabular-nums text-slate-900">{kpi.total}</p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                    <div className="flex items-center justify-between text-xs text-slate-500">
                        <span>Offered to Payees</span>
                        <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    </div>
                    <p className="mt-1.5 text-2xl font-bold tabular-nums text-emerald-700">{kpi.active}</p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                    <div className="flex items-center justify-between text-xs text-slate-500">
                        <span>Turned Off</span>
                        <PauseCircle className="h-4 w-4 text-slate-400" />
                    </div>
                    <p className="mt-1.5 text-2xl font-bold tabular-nums text-slate-700">{kpi.inactive}</p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                    <div className="flex items-center justify-between text-xs text-slate-500">
                        <span>Default Method</span>
                        <Star className="h-4 w-4 text-amber-500" />
                    </div>
                    <p className="mt-1.5 text-lg font-bold text-slate-900 truncate">{kpi.defaultName || 'None'}</p>
                </div>
            </div>

            {/* Dynamic Method & Field Builder Form */}
            <form onSubmit={submit} className="space-y-4">
                <FormSection
                    title={editingId ? `Edit Withdrawal Method #${editingId}` : 'Create Withdrawal Method'}
                    description="Define payout methods (e.g. Singapore Bank Transfer, PayNow UEN/Mobile) and the custom input fields payees must complete."
                    columns={2}
                >
                    <FormField name="method_name" label="Method Name" required>
                        <input
                            id="method_name"
                            type="text"
                            required
                            maxLength={191}
                            value={methodName}
                            onChange={(e) => setMethodName(e.target.value)}
                            placeholder="e.g. PayNow / DBS Bank Transfer"
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                        />
                    </FormField>

                    <div className="flex items-end pb-2">
                        <label className="inline-flex items-center gap-2 text-sm font-medium text-slate-700 cursor-pointer">
                            <input
                                type="checkbox"
                                checked={isDefault}
                                onChange={(e) => setIsDefault(e.target.checked)}
                                className="h-4 w-4 rounded border-slate-300 text-teal-700 focus:ring-teal-700"
                            />
                            Mark this method as default
                        </label>
                    </div>

                    {/* Dynamic Custom Input Fields Builder */}
                    <div className="md:col-span-2 space-y-3 pt-2 border-t border-slate-100">
                        <div className="flex items-center justify-between">
                            <div>
                                <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-700">
                                    Custom Input Fields ({fields.length}/15)
                                </h4>
                                <p className="text-xs text-slate-500">
                                    Configure each input presented to vendors and deliverymen when setting up payout accounts.
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={addFieldRow}
                                className="inline-flex items-center gap-1 rounded-lg border border-teal-200 bg-teal-50 px-3 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-100"
                            >
                                <Plus className="h-3.5 w-3.5" />
                                Add Field
                            </button>
                        </div>

                        <div className="space-y-3">
                            {fields.map((field, idx) => (
                                <div
                                    key={idx}
                                    className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 grid grid-cols-1 md:grid-cols-12 gap-3 items-end"
                                >
                                    <div className="md:col-span-3">
                                        <label className="block text-xs font-medium text-slate-700 mb-1">
                                            Input Type <span className="text-rose-600">*</span>
                                        </label>
                                        <select
                                            value={field.input_type}
                                            onChange={(e) =>
                                                updateFieldRow(idx, 'input_type', e.target.value as InputFieldType)
                                            }
                                            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm focus:border-teal-700 focus:outline-none"
                                        >
                                            {INPUT_TYPE_OPTIONS.map((opt) => (
                                                <option key={opt.value} value={opt.value}>
                                                    {opt.label}
                                                </option>
                                            ))}
                                        </select>
                                    </div>

                                    <div className="md:col-span-4">
                                        <label className="block text-xs font-medium text-slate-700 mb-1">
                                            Field Name <span className="text-rose-600">*</span>
                                        </label>
                                        <input
                                            type="text"
                                            required
                                            value={field.input_name}
                                            onChange={(e) => updateFieldRow(idx, 'input_name', e.target.value)}
                                            placeholder="e.g. Account Number"
                                            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                                        />
                                    </div>

                                    <div className="md:col-span-3">
                                        <label className="block text-xs font-medium text-slate-700 mb-1">
                                            Placeholder <span className="text-rose-600">*</span>
                                        </label>
                                        <input
                                            type="text"
                                            required
                                            value={field.placeholder}
                                            onChange={(e) => updateFieldRow(idx, 'placeholder', e.target.value)}
                                            placeholder="e.g. Enter 10-digit account no"
                                            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                                        />
                                    </div>

                                    <div className="md:col-span-2 flex items-center justify-between gap-2 pb-1.5">
                                        <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 cursor-pointer">
                                            <input
                                                type="checkbox"
                                                checked={field.is_required}
                                                onChange={(e) => updateFieldRow(idx, 'is_required', e.target.checked)}
                                                className="h-4 w-4 rounded border-slate-300 text-teal-700"
                                            />
                                            Required
                                        </label>
                                        {fields.length > 1 && (
                                            <button
                                                type="button"
                                                onClick={() => removeFieldRow(idx)}
                                                className="rounded-lg border border-rose-200 bg-white p-1.5 text-rose-600 hover:bg-rose-50"
                                                title="Remove field"
                                            >
                                                <Trash2 className="h-3.5 w-3.5" />
                                            </button>
                                        )}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>

                    <div className="md:col-span-2 flex items-center justify-end gap-2 pt-2">
                        {editingId && (
                            <button
                                type="button"
                                onClick={resetForm}
                                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                            >
                                Cancel Edit
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={resetForm}
                            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                            Reset
                        </button>
                        <button
                            type="submit"
                            disabled={saving}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                        >
                            {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                            {editingId ? 'Update Method' : 'Save Method'}
                        </button>
                    </div>
                </FormSection>
            </form>

            {/* Methods Table */}
            <DataTable
                columns={columns}
                data={rows}
                search={{
                    value: search,
                    placeholder: 'Search withdrawal method...',
                    onChange: (val) => {
                        setSearch(val);
                        applySearch(val, 1);
                    },
                }}
                pagination={
                    pagination
                        ? {
                              currentPage: pagination.current_page,
                              lastPage: pagination.last_page,
                              perPage: pagination.per_page,
                              total: pagination.total,
                              onPageChange: (p) => applySearch(search, p),
                          }
                        : undefined
                }
                emptyState={{
                    icon: <CreditCard className="h-8 w-8" />,
                    title: 'No withdrawal methods configured',
                    description: 'Add a withdrawal method above to let vendors and deliverymen save payout details.',
                }}
            />

            {/* Field Preview Modal */}
            {inspectRow && (
                <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
                    <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
                        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                            <div>
                                <h3 className="text-base font-semibold text-slate-900">{inspectRow.method_name}</h3>
                                <p className="text-xs text-slate-500">Payee input schema preview</p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setInspectRow(null)}
                                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        </div>

                        <div className="mt-4 space-y-3">
                            {parseMethodFields(inspectRow.method_fields).map((f, idx) => (
                                <div key={idx} className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
                                    <div className="flex items-center justify-between">
                                        <span className="font-semibold text-slate-900">
                                            {f.input_name.replace(/_/g, ' ')}
                                            {f.is_required && <span className="ml-0.5 text-rose-600">*</span>}
                                        </span>
                                        <span className="rounded bg-white px-2 py-0.5 font-mono text-[10px] uppercase text-slate-600 border border-slate-200">
                                            {f.input_type}
                                        </span>
                                    </div>
                                    <p className="mt-1 text-slate-500">Placeholder: {f.placeholder || '—'}</p>
                                </div>
                            ))}
                        </div>

                        <div className="mt-5 flex justify-end gap-2">
                            <button
                                type="button"
                                onClick={() => {
                                    startEdit(inspectRow);
                                    setInspectRow(null);
                                }}
                                className="rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800"
                            >
                                Edit Method
                            </button>
                            <button
                                type="button"
                                onClick={() => setInspectRow(null)}
                                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                            >
                                Close
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Delete ConfirmModal */}
            <ConfirmModal
                open={deleteId !== null}
                onOpenChange={(open) => !open && setDeleteId(null)}
                title="Delete Withdrawal Method?"
                description="Deleting this withdrawal method removes it from the active catalog. Historical withdrawal requests keep their recorded JSON snapshot."
                confirmLabel="Delete Method"
                tone="danger"
                onConfirm={async () => {
                    if (deleteId === null) return;
                    try {
                        await axios.delete(`/admin/transactions/withdraw-method/delete/${deleteId}`);
                        toast.success('Withdrawal method deleted');
                        if (editingId === deleteId) resetForm();
                        router.reload();
                    } catch (err) {
                        toast.error('Delete failed', extractAxiosError(err, 'Unable to delete withdrawal method.'));
                    }
                }}
            />
        </div>
    );
}

export default function WithdrawalMethods(props: WithdrawalMethodsProps) {
    return (
        <AdminShell
            title="Withdrawal Methods"
            subtitle="Configure payout methods and custom input fields for store vendors and deliverymen."
        >
            <Head title="Withdrawal Methods" />
            <WithdrawalMethodsContent {...props} />
        </AdminShell>
    );
}
