import { Head, router, usePage } from '@inertiajs/react';
import axios from 'axios';
import { MessageSquare, Pencil, Plus, Save, ShieldAlert, Trash2 } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { DataTable, type ColumnDef } from '@/components/ui/DataTable';
import { FormField, FormSection } from '@/components/ui/FormSection';
import { MultiLangTabs } from '@/components/ui/MultiLangTabs';
import { StatusToggle } from '@/components/ui/StatusToggle';
import { useToast } from '@/components/ui/ToastProvider';
import { AdminShell } from '@/layouts/AdminShell';
import type { LanguageOption, Paginated, SharedPageProps } from '@/types';

interface InstructionRow {
    id: number;
    instruction: string;
    status: boolean;
    translations?: Array<{ locale: string; key: string; value: string }>;
}

interface ParcelCancelReasonRow {
    id: number;
    reason: string;
    user_type: 'customer' | 'deliveryman' | string;
    cancellation_type: 'before_pickup' | 'after_pickup' | string;
    status: number | boolean;
    translations?: Array<{ locale: string; key: string; value: string }>;
}

interface ParcelSettingsProps {
    parcelCommissionDm?: string | number | null;
    instructions?: Paginated<InstructionRow> | InstructionRow[];
    cancellationReasons?: Paginated<ParcelCancelReasonRow> | ParcelCancelReasonRow[];
    parcelCancellationStatus?: boolean | number;
    parcelCancellationBasicSetup?: {
        return_fee_status?: boolean | number;
        return_fee?: number | string;
        do_not_charge_return_fee_on_deliveryman_cancel?: boolean | number;
    } | null;
    parcelReturnTimeFee?: {
        status?: boolean | number;
        parcel_return_time?: number | string;
        return_time_type?: 'day' | 'hour' | string;
        return_fee_for_dm?: number | string;
    } | null;
}

function unwrapRows<T>(source?: Paginated<T> | T[]): T[] {
    if (!source) return [];
    return Array.isArray(source) ? source : source.data;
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

function ParcelSettingsContent({
    parcelCommissionDm = '0',
    instructions,
    cancellationReasons,
    parcelCancellationStatus = true,
    parcelCancellationBasicSetup,
    parcelReturnTimeFee,
}: ParcelSettingsProps) {
    const toast = useToast();
    const { languages } = usePage<SharedPageProps>().props;
    const locales: LanguageOption[] = useMemo(
        () => (languages && languages.length > 0 ? languages : [{ code: 'default', label: 'Default' }, { code: 'en', label: 'English (EN)' }]),
        [languages],
    );

    const instructionRows = unwrapRows(instructions);
    const reasonRows = unwrapRows(cancellationReasons);
    const [activeLocale, setActiveLocale] = useState(locales[0]?.code ?? 'default');

    // 1. DM Commission
    const [commissionDm, setCommissionDm] = useState(String(parcelCommissionDm ?? '0'));
    const [savingCommission, setSavingCommission] = useState(false);

    // 2. Delivery Instructions CRUD
    const [editingInstrId, setEditingInstrId] = useState<number | null>(null);
    const [instrTexts, setInstrTexts] = useState<Record<string, string>>({});
    const [savingInstr, setSavingInstr] = useState(false);
    const [deleteInstrId, setDeleteInstrId] = useState<number | null>(null);

    // 3. Cancellation Fees Setup
    const [returnFeeStatus, setReturnFeeStatus] = useState(Boolean(parcelCancellationBasicSetup?.return_fee_status ?? false));
    const [returnFee, setReturnFee] = useState(String(parcelCancellationBasicSetup?.return_fee ?? '0'));
    const [skipReturnFeeOnDmCancel, setSkipReturnFeeOnDmCancel] = useState(
        Boolean(parcelCancellationBasicSetup?.do_not_charge_return_fee_on_deliveryman_cancel ?? false),
    );
    const [returnTimeFeeStatus, setReturnTimeFeeStatus] = useState(Boolean(parcelReturnTimeFee?.status ?? false));
    const [returnTime, setReturnTime] = useState(String(parcelReturnTimeFee?.parcel_return_time ?? '1'));
    const [returnTimeType, setReturnTimeType] = useState(String(parcelReturnTimeFee?.return_time_type ?? 'day'));
    const [returnFeeForDm, setReturnFeeForDm] = useState(String(parcelReturnTimeFee?.return_fee_for_dm ?? '0'));
    const [savingFees, setSavingFees] = useState(false);

    // 4. Cancellation Reasons CRUD
    const [editingReasonId, setEditingReasonId] = useState<number | null>(null);
    const [reasonUserType, setReasonUserType] = useState<'customer' | 'deliveryman'>('customer');
    const [cancellationType, setCancellationType] = useState<'before_pickup' | 'after_pickup'>('before_pickup');
    const [reasonTexts, setReasonTexts] = useState<Record<string, string>>({});
    const [savingReason, setSavingReason] = useState(false);
    const [deleteReasonId, setDeleteReasonId] = useState<number | null>(null);

    const saveCommission = async (e: FormEvent) => {
        e.preventDefault();
        setSavingCommission(true);
        try {
            await axios.post('/admin/parcel/settings', {
                parcel_commission_dm: Number(commissionDm || 0),
            });
            toast.success('Parcel DM commission saved');
            router.reload();
        } catch (err) {
            toast.error('Save failed', extractAxiosError(err, 'Unable to update DM commission.'));
        } finally {
            setSavingCommission(false);
        }
    };

    const startEditInstr = (row: InstructionRow) => {
        setEditingInstrId(row.id);
        const map: Record<string, string> = {};
        locales.forEach((loc, idx) => {
            if (idx === 0 || loc.code === 'default') {
                map[loc.code] = row.instruction;
            } else {
                map[loc.code] =
                    row.translations?.find((t) => t.locale === loc.code && t.key === 'instruction')?.value ?? '';
            }
        });
        setInstrTexts(map);
    };

    const submitInstruction = async (e: FormEvent) => {
        e.preventDefault();
        const primary = locales[0]?.code ?? 'default';
        const defaultInstr = (instrTexts[primary] ?? '').trim();
        if (!defaultInstr) {
            toast.error('Instruction required');
            return;
        }
        setSavingInstr(true);
        try {
            if (editingInstrId) {
                await axios.put('/admin/parcel/instruction_edit', {
                    instruction_id: editingInstrId,
                    instruction: locales.map((l) => instrTexts[l.code] ?? (l.code === primary ? defaultInstr : '')),
                    lang1: locales.map((l) => l.code),
                });
                toast.success('Delivery instruction updated');
            } else {
                await axios.post('/admin/parcel/instruction', {
                    instruction: locales.map((l) => instrTexts[l.code] ?? (l.code === primary ? defaultInstr : '')),
                    lang: locales.map((l) => l.code),
                });
                toast.success('Delivery instruction added');
            }
            setEditingInstrId(null);
            setInstrTexts({});
            router.reload();
        } catch (err) {
            toast.error('Save failed', extractAxiosError(err, 'Unable to save instruction.'));
        } finally {
            setSavingInstr(false);
        }
    };

    const saveCancellationFees = async (e: FormEvent) => {
        e.preventDefault();
        setSavingFees(true);
        try {
            await axios.put('/admin/parcel/cancellation-settings-update', {
                return_fee_status: returnFeeStatus ? 1 : 0,
                return_fee: Number(returnFee || 0),
                do_not_charge_return_fee_on_deliveryman_cancel: skipReturnFeeOnDmCancel ? 1 : 0,
                status: returnTimeFeeStatus ? 1 : 0,
                parcel_return_time: Number(returnTime || 0),
                return_time_type: returnTimeType,
                return_fee_for_dm: Number(returnFeeForDm || 0),
            });
            toast.success('Parcel cancellation & return fees updated');
            router.reload();
        } catch (err) {
            toast.error('Save failed', extractAxiosError(err, 'Unable to update cancellation fees.'));
        } finally {
            setSavingFees(false);
        }
    };

    const startEditReason = (row: ParcelCancelReasonRow) => {
        setEditingReasonId(row.id);
        setReasonUserType((row.user_type as 'customer' | 'deliveryman') || 'customer');
        setCancellationType((row.cancellation_type as 'before_pickup' | 'after_pickup') || 'before_pickup');
        const map: Record<string, string> = {};
        locales.forEach((loc, idx) => {
            if (idx === 0 || loc.code === 'default') {
                map[loc.code] = row.reason;
            } else {
                map[loc.code] = row.translations?.find((t) => t.locale === loc.code && t.key === 'reason')?.value ?? '';
            }
        });
        setReasonTexts(map);
    };

    const submitReason = async (e: FormEvent) => {
        e.preventDefault();
        const primary = locales[0]?.code ?? 'default';
        const defaultReason = (reasonTexts[primary] ?? '').trim();
        if (!defaultReason) {
            toast.error('Reason required');
            return;
        }
        const payload = {
            reason: locales.map((l) => reasonTexts[l.code] ?? (l.code === primary ? defaultReason : '')),
            lang: locales.map((l) => l.code),
            user_type: reasonUserType,
            cancellation_type: cancellationType,
        };
        setSavingReason(true);
        try {
            if (editingReasonId) {
                await axios.put(`/admin/parcel/cancellation-reason-update/${editingReasonId}`, payload);
                toast.success('Parcel cancellation reason updated');
            } else {
                await axios.post('/admin/parcel/cancellation-reason', payload);
                toast.success('Parcel cancellation reason added');
            }
            setEditingReasonId(null);
            setReasonTexts({});
            router.reload();
        } catch (err) {
            toast.error('Save failed', extractAxiosError(err, 'Unable to save cancellation reason.'));
        } finally {
            setSavingReason(false);
        }
    };

    const instructionColumns: ColumnDef<InstructionRow>[] = [
        { id: 'instruction', header: 'Delivery Instruction', accessor: (r) => <span className="font-medium text-slate-900">{r.instruction}</span> },
        {
            id: 'status',
            header: 'Status',
            accessor: (r) => (
                <StatusToggle
                    checked={Boolean(r.status)}
                    label={`Toggle instruction ${r.instruction}`}
                    onToggle={async (next) => {
                        await axios.get(`/admin/parcel/instruction/${r.id}/${next ? 1 : 0}`);
                        toast.success('Instruction status updated');
                        router.reload();
                    }}
                />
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
                        onClick={() => startEditInstr(r)}
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                    >
                        <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                        type="button"
                        onClick={() => setDeleteInstrId(r.id)}
                        className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                    >
                        <Trash2 className="h-3.5 w-3.5" />
                    </button>
                </div>
            ),
        },
    ];

    const reasonColumns: ColumnDef<ParcelCancelReasonRow>[] = [
        { id: 'reason', header: 'Reason', accessor: (r) => <span className="font-medium text-slate-900">{r.reason}</span> },
        {
            id: 'user_type',
            header: 'User Type',
            accessor: (r) => (
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium capitalize text-slate-700">
                    {r.user_type}
                </span>
            ),
        },
        {
            id: 'stage',
            header: 'Stage',
            accessor: (r) => (
                <span className="text-xs capitalize text-slate-600">{r.cancellation_type.replace(/_/g, ' ')}</span>
            ),
        },
        {
            id: 'status',
            header: 'Status',
            accessor: (r) => (
                <StatusToggle
                    checked={Boolean(r.status)}
                    label={`Toggle parcel reason ${r.reason}`}
                    onToggle={async () => {
                        await axios.get(`/admin/parcel/cancellation-reason-status/${r.id}`);
                        toast.success('Cancellation reason status updated');
                        router.reload();
                    }}
                />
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
                        onClick={() => startEditReason(r)}
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                    >
                        <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                        type="button"
                        onClick={() => setDeleteReasonId(r.id)}
                        className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                    >
                        <Trash2 className="h-3.5 w-3.5" />
                    </button>
                </div>
            ),
        },
    ];

    return (
        <div className="space-y-6">
            {/* Section 1: DM Commission & Cancellation Fees */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <form onSubmit={saveCommission} className="lg:col-span-4">
                    <FormSection
                        title="Parcel DM Commission"
                        description="Commission percentage retained on parcel courier orders."
                        columns={1}
                    >
                        <FormField name="parcel_commission_dm" label="Deliveryman Commission (%)" required>
                            <input
                                id="parcel_commission_dm"
                                type="number"
                                step="0.01"
                                min={0}
                                required
                                value={commissionDm}
                                onChange={(e) => setCommissionDm(e.target.value)}
                                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
                            />
                        </FormField>
                        <div className="flex justify-end">
                            <button
                                type="submit"
                                disabled={savingCommission}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                            >
                                <Save className="h-3.5 w-3.5" />
                                {savingCommission ? 'Saving...' : 'Save Commission'}
                            </button>
                        </div>
                    </FormSection>
                </form>

                <form onSubmit={saveCancellationFees} className="lg:col-span-8">
                    <FormSection
                        title="Parcel Cancellation & Return Fees"
                        description="Configure return fees, DM return window, and penalty charges."
                        columns={2}
                    >
                        <div className="md:col-span-2 flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5">
                            <span className="text-xs font-semibold text-slate-800">Enable Parcel Cancellation System</span>
                            <StatusToggle
                                checked={Boolean(parcelCancellationStatus)}
                                label="Toggle Parcel Cancellation System"
                                onToggle={async () => {
                                    await axios.get('/admin/parcel/cancellation-settings-status');
                                    toast.success('Parcel cancellation status updated');
                                    router.reload();
                                }}
                            />
                        </div>

                        <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
                            <input
                                type="checkbox"
                                checked={returnFeeStatus}
                                onChange={(e) => setReturnFeeStatus(e.target.checked)}
                                className="h-4 w-4 rounded border-slate-300 text-teal-700"
                            />
                            Charge Return Fee on After-Pickup Cancel
                        </label>

                        <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
                            <input
                                type="checkbox"
                                checked={skipReturnFeeOnDmCancel}
                                onChange={(e) => setSkipReturnFeeOnDmCancel(e.target.checked)}
                                className="h-4 w-4 rounded border-slate-300 text-teal-700"
                            />
                            Waive Return Fee When Deliveryman Cancels
                        </label>

                        <FormField name="return_fee" label="Return Fee (%)">
                            <input
                                id="return_fee"
                                type="number"
                                step="0.01"
                                min={0}
                                value={returnFee}
                                onChange={(e) => setReturnFee(e.target.value)}
                                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
                            />
                        </FormField>

                        <FormField name="return_fee_for_dm" label="DM Late Return Penalty Fee (S$)">
                            <input
                                id="return_fee_for_dm"
                                type="number"
                                step="0.01"
                                min={0}
                                value={returnFeeForDm}
                                onChange={(e) => setReturnFeeForDm(e.target.value)}
                                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
                            />
                        </FormField>

                        <div className="md:col-span-2 grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                            <label className="flex items-center gap-2 text-xs font-medium text-slate-700 pb-2">
                                <input
                                    type="checkbox"
                                    checked={returnTimeFeeStatus}
                                    onChange={(e) => setReturnTimeFeeStatus(e.target.checked)}
                                    className="h-4 w-4 rounded border-slate-300 text-teal-700"
                                />
                                Enable Return Deadline Penalty
                            </label>
                            <FormField name="parcel_return_time" label="Return Window">
                                <input
                                    id="parcel_return_time"
                                    type="number"
                                    min={0}
                                    value={returnTime}
                                    onChange={(e) => setReturnTime(e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
                                />
                            </FormField>
                            <FormField name="return_time_type" label="Unit">
                                <select
                                    id="return_time_type"
                                    value={returnTimeType}
                                    onChange={(e) => setReturnTimeType(e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                                >
                                    <option value="day">Day(s)</option>
                                    <option value="hour">Hour(s)</option>
                                </select>
                            </FormField>
                        </div>

                        <div className="md:col-span-2 flex justify-end">
                            <button
                                type="submit"
                                disabled={savingFees}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                            >
                                <Save className="h-3.5 w-3.5" />
                                {savingFees ? 'Saving...' : 'Save Cancellation Fees'}
                            </button>
                        </div>
                    </FormSection>
                </form>
            </div>

            {/* Section 2: Delivery Instructions CRUD */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <form onSubmit={submitInstruction} className="lg:col-span-5">
                    <FormSection
                        title={editingInstrId ? 'Edit Delivery Instruction' : 'Add Delivery Instruction'}
                        description="Preset courier handling notes selectable during parcel checkout."
                        columns={1}
                    >
                        <MultiLangTabs locales={locales} activeLocale={activeLocale} onLocaleChange={setActiveLocale}>
                            {(loc) => (
                                <FormField
                                    name={`instr-${loc.code}`}
                                    label={`Instruction (${loc.label})`}
                                    required={loc.code === locales[0]?.code}
                                >
                                    <input
                                        id={`instr-${loc.code}`}
                                        value={instrTexts[loc.code] ?? ''}
                                        onChange={(e) => setInstrTexts({ ...instrTexts, [loc.code]: e.target.value })}
                                        placeholder="e.g. Call recipient upon arrival at lobby"
                                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                    />
                                </FormField>
                            )}
                        </MultiLangTabs>

                        <div className="flex justify-end gap-2">
                            {editingInstrId && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        setEditingInstrId(null);
                                        setInstrTexts({});
                                    }}
                                    className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
                                >
                                    Cancel
                                </button>
                            )}
                            <button
                                type="submit"
                                disabled={savingInstr}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                            >
                                <Plus className="h-3.5 w-3.5" />
                                {savingInstr ? 'Saving...' : editingInstrId ? 'Update Instruction' : 'Add Instruction'}
                            </button>
                        </div>
                    </FormSection>
                </form>

                <div className="lg:col-span-7">
                    <DataTable
                        columns={instructionColumns}
                        data={instructionRows}
                        emptyState={{
                            icon: <MessageSquare className="h-7 w-7" />,
                            title: 'No delivery instructions added',
                        }}
                    />
                </div>
            </div>

            {/* Section 3: Parcel Cancellation Reasons CRUD */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <form onSubmit={submitReason} className="lg:col-span-5">
                    <FormSection
                        title={editingReasonId ? 'Edit Parcel Cancellation Reason' : 'Add Parcel Cancellation Reason'}
                        description="Reasons segmented by actor and pickup stage."
                        columns={2}
                    >
                        <FormField name="pcr_user_type" label="Actor" required>
                            <select
                                id="pcr_user_type"
                                value={reasonUserType}
                                onChange={(e) => setReasonUserType(e.target.value as 'customer' | 'deliveryman')}
                                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                            >
                                <option value="customer">Customer</option>
                                <option value="deliveryman">Deliveryman</option>
                            </select>
                        </FormField>

                        <FormField name="pcr_stage" label="Cancellation Stage" required>
                            <select
                                id="pcr_stage"
                                value={cancellationType}
                                onChange={(e) => setCancellationType(e.target.value as 'before_pickup' | 'after_pickup')}
                                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                            >
                                <option value="before_pickup">Before Pickup</option>
                                <option value="after_pickup">After Pickup</option>
                            </select>
                        </FormField>

                        <div className="md:col-span-2">
                            <MultiLangTabs locales={locales} activeLocale={activeLocale} onLocaleChange={setActiveLocale}>
                                {(loc) => (
                                    <FormField
                                        name={`pcr-reason-${loc.code}`}
                                        label={`Reason (${loc.label})`}
                                        required={loc.code === locales[0]?.code}
                                    >
                                        <input
                                            id={`pcr-reason-${loc.code}`}
                                            value={reasonTexts[loc.code] ?? ''}
                                            onChange={(e) => setReasonTexts({ ...reasonTexts, [loc.code]: e.target.value })}
                                            placeholder="e.g. Recipient unreachable at dropoff"
                                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                        />
                                    </FormField>
                                )}
                            </MultiLangTabs>
                        </div>

                        <div className="md:col-span-2 flex justify-end gap-2">
                            {editingReasonId && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        setEditingReasonId(null);
                                        setReasonTexts({});
                                    }}
                                    className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
                                >
                                    Cancel
                                </button>
                            )}
                            <button
                                type="submit"
                                disabled={savingReason}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                            >
                                <Plus className="h-3.5 w-3.5" />
                                {savingReason ? 'Saving...' : editingReasonId ? 'Update Reason' : 'Add Reason'}
                            </button>
                        </div>
                    </FormSection>
                </form>

                <div className="lg:col-span-7">
                    <DataTable
                        columns={reasonColumns}
                        data={reasonRows}
                        emptyState={{
                            icon: <ShieldAlert className="h-7 w-7" />,
                            title: 'No parcel cancellation reasons configured',
                        }}
                    />
                </div>
            </div>

            <ConfirmModal
                open={deleteInstrId !== null}
                onOpenChange={(o) => !o && setDeleteInstrId(null)}
                title="Delete Delivery Instruction"
                description="Remove this parcel delivery instruction?"
                confirmLabel="Delete"
                tone="danger"
                onConfirm={async () => {
                    if (!deleteInstrId) return;
                    try {
                        await axios.delete(`/admin/parcel/instruction_delete/${deleteInstrId}`);
                        toast.success('Instruction deleted');
                        router.reload();
                    } catch (err) {
                        toast.error('Delete failed', extractAxiosError(err, 'Unable to delete instruction.'));
                    }
                }}
            />

            <ConfirmModal
                open={deleteReasonId !== null}
                onOpenChange={(o) => !o && setDeleteReasonId(null)}
                title="Delete Cancellation Reason"
                description="Remove this parcel cancellation reason?"
                confirmLabel="Delete"
                tone="danger"
                onConfirm={async () => {
                    if (!deleteReasonId) return;
                    try {
                        await axios.delete(`/admin/parcel/cancellation-reason-delete/${deleteReasonId}`);
                        toast.success('Cancellation reason deleted');
                        router.reload();
                    } catch (err) {
                        toast.error('Delete failed', extractAxiosError(err, 'Unable to delete reason.'));
                    }
                }}
            />
        </div>
    );
}

export default function Settings(props: ParcelSettingsProps) {
    return (
        <AdminShell
            title="Parcel Settings"
            subtitle="Configure parcel DM commission, delivery instructions, return fees, and cancellation reasons."
        >
            <Head title="Parcel Settings" />
            <ParcelSettingsContent {...props} />
        </AdminShell>
    );
}
