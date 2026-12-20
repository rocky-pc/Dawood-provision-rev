import { Head, router } from '@inertiajs/react';
import axios from 'axios';
import { CalendarClock, Download, Flame, Pencil, Plus, Trash2, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { DataTable, type ColumnDef } from '@/components/ui/DataTable';
import { FormField, FormSection } from '@/components/ui/FormSection';
import { StatusToggle } from '@/components/ui/StatusToggle';
import { useToast } from '@/components/ui/ToastProvider';
import { AdminShell } from '@/layouts/AdminShell';
import { formatCurrency } from '@/lib/format';
import type { ModuleSummary, Paginated } from '@/types';

type ScheduleKind = 'daily' | 'dated_weekly' | 'permanent_weekly' | 'custom';

interface SurgePriceRow {
    id: number;
    surge_price_name: string;
    customer_note?: string | null;
    customer_note_status: boolean;
    module_ids: number[];
    zone_id: number;
    price: number;
    price_type: 'amount' | 'percent';
    status: boolean;
    is_permanent: boolean;
    duration_type: 'daily' | 'weekly' | 'custom';
    weekly_days?: string[] | null;
    custom_days?: string[] | null;
    custom_times?: string[] | null;
    start_date?: string | null;
    end_date?: string | null;
    start_time?: string | null;
    end_time?: string | null;
    zone?: { id: number; name: string } | null;
}

interface SurgePricesProps {
    surges: Paginated<SurgePriceRow>;
    zones: Array<{ id: number; name: string }>;
    modules: ModuleSummary[];
    filters?: {
        search?: string;
        zone_id?: string | number | null;
    };
}

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

function extractAxiosError(err: unknown, fallback: string): string {
    if (axios.isAxiosError(err)) {
        const data = err.response?.data as
            | { message?: string; errors?: Record<string, string[]> }
            | undefined;
        if (data?.errors) {
            const first = Object.keys(data.errors)[0];
            if (first && data.errors[first]?.[0]) return data.errors[first][0];
        }
        if (data?.message) return data.message;
    }
    return err instanceof Error ? err.message : fallback;
}

function SurgePricesContent({ surges, zones, modules, filters }: SurgePricesProps) {
    const toast = useToast();
    const [search, setSearch] = useState(filters?.search ?? '');
    const [zoneFilter, setZoneFilter] = useState(filters?.zone_id ? String(filters.zone_id) : '');
    const [editingId, setEditingId] = useState<number | null>(null);
    const [deleteId, setDeleteId] = useState<number | null>(null);
    const [saving, setSaving] = useState(false);

    const [name, setName] = useState('');
    const [zoneId, setZoneId] = useState(zones[0]?.id ? String(zones[0].id) : '');
    const [selectedModuleIds, setSelectedModuleIds] = useState<number[]>(modules[0]?.id ? [modules[0].id] : []);
    const [priceType, setPriceType] = useState<'percent' | 'amount'>('percent');
    const [price, setPrice] = useState('15');
    const [scheduleKind, setScheduleKind] = useState<ScheduleKind>('daily');
    const [startDate, setStartDate] = useState('');
    const [endDate, setEndDate] = useState('');
    const [startTime, setStartTime] = useState('18:00');
    const [endTime, setEndTime] = useState('21:00');
    const [weeklyDays, setWeeklyDays] = useState<string[]>(['Friday', 'Saturday', 'Sunday']);
    const [customDateInput, setCustomDateInput] = useState('');
    const [customDays, setCustomDays] = useState<string[]>([]);
    const [noteEnabled, setNoteEnabled] = useState(false);
    const [customerNote, setCustomerNote] = useState('');

    const moduleNameMap = Object.fromEntries(modules.map((m) => [m.id, m.module_name]));

    const toggleModule = (id: number) => {
        setSelectedModuleIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
    };

    const toggleWeekday = (day: string) => {
        setWeeklyDays((prev) => (prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]));
    };

    const addCustomDate = () => {
        if (!customDateInput) return;
        if (!customDays.includes(customDateInput)) {
            setCustomDays((prev) => [...prev, customDateInput].sort());
        }
        setCustomDateInput('');
    };

    const resetForm = () => {
        setEditingId(null);
        setName('');
        setPriceType('percent');
        setPrice('15');
        setScheduleKind('daily');
        setStartDate('');
        setEndDate('');
        setStartTime('18:00');
        setEndTime('21:00');
        setWeeklyDays(['Friday', 'Saturday', 'Sunday']);
        setCustomDays([]);
        setNoteEnabled(false);
        setCustomerNote('');
    };

    const startEdit = (row: SurgePriceRow) => {
        setEditingId(row.id);
        setName(row.surge_price_name);
        setZoneId(String(row.zone_id));
        setSelectedModuleIds((row.module_ids ?? []).map(Number));
        setPriceType(row.price_type);
        setPrice(String(row.price));
        if (row.duration_type === 'weekly') {
            setScheduleKind(row.is_permanent ? 'permanent_weekly' : 'dated_weekly');
        } else if (row.duration_type === 'custom') {
            setScheduleKind('custom');
        } else {
            setScheduleKind('daily');
        }
        setStartDate(row.start_date ? row.start_date.slice(0, 10) : '');
        setEndDate(row.end_date ? row.end_date.slice(0, 10) : '');
        setStartTime((row.start_time ?? '18:00').slice(0, 5));
        setEndTime((row.end_time ?? '21:00').slice(0, 5));
        setWeeklyDays(row.weekly_days ?? []);
        setCustomDays(row.custom_days ?? []);
        setNoteEnabled(Boolean(row.customer_note_status));
        setCustomerNote(row.customer_note ?? '');
    };

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        if (!name.trim() || !zoneId || selectedModuleIds.length === 0) {
            toast.error('Missing fields', 'Enter surge name, zone, and at least one module.');
            return;
        }
        if (scheduleKind === 'dated_weekly' || scheduleKind === 'permanent_weekly') {
            if (weeklyDays.length === 0) {
                toast.error('Weekdays required', 'Select at least one weekday.');
                return;
            }
        }
        if (scheduleKind === 'custom' && customDays.length === 0) {
            toast.error('Custom dates required', 'Add at least one custom surge date.');
            return;
        }

        const duration_type: 'daily' | 'weekly' | 'custom' =
            scheduleKind === 'daily' ? 'daily' : scheduleKind === 'custom' ? 'custom' : 'weekly';
        const is_permanent = scheduleKind === 'permanent_weekly';

        const payload = {
            surge_price_name: name.trim(),
            zone_id: Number(zoneId),
            module_ids: selectedModuleIds,
            price_type: priceType,
            price: Number(price || 0),
            duration_type,
            is_permanent,
            start_date: is_permanent || duration_type === 'custom' ? null : startDate || null,
            end_date: is_permanent || duration_type === 'custom' ? null : endDate || null,
            start_time: startTime,
            end_time: endTime,
            weekly_days: duration_type === 'weekly' ? weeklyDays : [],
            custom_days: duration_type === 'custom' ? customDays : [],
            custom_times: duration_type === 'custom' ? [`${startTime} - ${endTime}`] : [],
            customer_note_status: noteEnabled ? 1 : 0,
            customer_note: noteEnabled ? customerNote.trim() : null,
        };

        setSaving(true);
        try {
            if (editingId) {
                await axios.post(`/admin/delivery-management/surge-price/update/${editingId}`, payload);
                toast.success('Surge rule updated', `${name} saved.`);
            } else {
                await axios.post('/admin/delivery-management/surge-price/store', payload);
                toast.success('Surge rule created', `${name} saved.`);
            }
            resetForm();
            router.reload();
        } catch (err) {
            toast.error('Save failed', extractAxiosError(err, 'Unable to save surge pricing rule.'));
        } finally {
            setSaving(false);
        }
    };

    const describeSchedule = (r: SurgePriceRow) => {
        if (r.duration_type === 'daily') return 'Daily';
        if (r.duration_type === 'custom') return `Custom (${(r.custom_days ?? []).length} dates)`;
        return r.is_permanent ? 'Permanent Weekly' : 'Dated Weekly';
    };

    const columns: ColumnDef<SurgePriceRow>[] = [
        {
            id: 'name',
            header: 'Surge Rule',
            accessor: (r) => (
                <div>
                    <p className="font-semibold text-slate-900">{r.surge_price_name}</p>
                    <p className="text-xs text-slate-500">
                        {r.zone?.name ?? `Zone #${r.zone_id}`} ·{' '}
                        {(r.module_ids ?? []).map((id) => moduleNameMap[id] ?? `#${id}`).join(', ')}
                    </p>
                </div>
            ),
        },
        {
            id: 'rate',
            header: 'Increase Rate',
            accessor: (r) => (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800 tabular-nums">
                    <Flame className="h-3 w-3" />
                    {r.price_type === 'percent' ? `+${r.price}%` : `+${formatCurrency(r.price)}`}
                </span>
            ),
        },
        {
            id: 'schedule',
            header: 'Schedule & Time Window',
            accessor: (r) => (
                <div className="text-xs">
                    <p className="font-semibold text-slate-800">{describeSchedule(r)}</p>
                    <p className="text-slate-500 tabular-nums">
                        {r.start_time ?? '00:00'} – {r.end_time ?? '23:59'}
                        {!r.is_permanent && r.start_date && r.end_date
                            ? ` · ${r.start_date.slice(0, 10)} to ${r.end_date.slice(0, 10)}`
                            : ''}
                    </p>
                    {r.duration_type === 'weekly' && r.weekly_days && r.weekly_days.length > 0 && (
                        <p className="text-[11px] text-slate-400">{r.weekly_days.map((d) => d.slice(0, 3)).join(', ')}</p>
                    )}
                </div>
            ),
        },
        {
            id: 'status',
            header: 'Active',
            align: 'center',
            accessor: (r) => (
                <StatusToggle
                    checked={Boolean(r.status)}
                    label={`Toggle surge ${r.surge_price_name}`}
                    onToggle={async (next) => {
                        await axios.post(`/admin/delivery-management/surge-price/status/${r.id}`, {
                            status: next ? 1 : 0,
                        });
                        toast.success('Surge status updated', `${r.surge_price_name} is now ${next ? 'Active' : 'Inactive'}.`);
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
        <div className="space-y-5">
            <form onSubmit={submit} className="space-y-4">
                <FormSection
                    title={editingId ? 'Update Surge Pricing Rule' : 'Create Surge Pricing Rule'}
                    description="Configure peak-hour surcharges across Daily, Dated Weekly, Permanent Weekly, or Custom date schedules."
                    columns={3}
                >
                    <FormField name="surge_price_name" label="Surge Name" required>
                        <input
                            id="surge_price_name"
                            type="text"
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            placeholder="e.g. Dinner Peak & Rain Surge"
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                        />
                    </FormField>

                    <FormField name="zone_id" label="Singapore Zone" required>
                        <select
                            id="zone_id"
                            value={zoneId}
                            onChange={(e) => setZoneId(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                        >
                            {zones.map((z) => (
                                <option key={z.id} value={z.id}>
                                    {z.name}
                                </option>
                            ))}
                        </select>
                    </FormField>

                    <FormField name="schedule_kind" label="Schedule Type" required>
                        <select
                            id="schedule_kind"
                            value={scheduleKind}
                            onChange={(e) => setScheduleKind(e.target.value as ScheduleKind)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                        >
                            <option value="daily">Daily (Date Range)</option>
                            <option value="dated_weekly">Dated Weekly (Start–End + Weekdays)</option>
                            <option value="permanent_weekly">Permanent Weekly (Recurring)</option>
                            <option value="custom">Custom Dates</option>
                        </select>
                    </FormField>

                    <FormField name="price_type" label="Increase Type" required>
                        <select
                            id="price_type"
                            value={priceType}
                            onChange={(e) => setPriceType(e.target.value as 'amount' | 'percent')}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                        >
                            <option value="percent">Percentage (%)</option>
                            <option value="amount">Fixed Amount (S$)</option>
                        </select>
                    </FormField>

                    <FormField name="price" label={priceType === 'percent' ? 'Increase (%)' : 'Increase Amount (S$)'} required>
                        <input
                            id="price"
                            type="number"
                            step="0.01"
                            min="0"
                            max={priceType === 'percent' ? '100' : undefined}
                            value={price}
                            onChange={(e) => setPrice(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums focus:border-teal-700 focus:outline-none"
                        />
                    </FormField>

                    <div className="grid grid-cols-2 gap-2">
                        <FormField name="start_time" label="Start Time" required>
                            <input
                                id="start_time"
                                type="time"
                                value={startTime}
                                onChange={(e) => setStartTime(e.target.value)}
                                className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm focus:border-teal-700 focus:outline-none"
                            />
                        </FormField>
                        <FormField name="end_time" label="End Time" required>
                            <input
                                id="end_time"
                                type="time"
                                value={endTime}
                                onChange={(e) => setEndTime(e.target.value)}
                                className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm focus:border-teal-700 focus:outline-none"
                            />
                        </FormField>
                    </div>

                    {(scheduleKind === 'daily' || scheduleKind === 'dated_weekly') && (
                        <>
                            <FormField name="start_date" label="Start Date" required>
                                <input
                                    id="start_date"
                                    type="date"
                                    value={startDate}
                                    onChange={(e) => setStartDate(e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                                />
                            </FormField>
                            <FormField name="end_date" label="End Date" required>
                                <input
                                    id="end_date"
                                    type="date"
                                    value={endDate}
                                    onChange={(e) => setEndDate(e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                                />
                            </FormField>
                        </>
                    )}

                    {(scheduleKind === 'dated_weekly' || scheduleKind === 'permanent_weekly') && (
                        <div className="md:col-span-3">
                            <p className="text-xs font-medium text-slate-700 mb-2">Active Weekdays *</p>
                            <div className="flex flex-wrap gap-2">
                                {WEEKDAYS.map((day) => {
                                    const active = weeklyDays.includes(day);
                                    return (
                                        <button
                                            key={day}
                                            type="button"
                                            onClick={() => toggleWeekday(day)}
                                            className={`rounded-lg border px-3 py-1.5 text-xs font-medium ${
                                                active
                                                    ? 'border-teal-700 bg-teal-50 text-teal-900'
                                                    : 'border-slate-200 bg-white text-slate-600'
                                            }`}
                                        >
                                            {day}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    )}

                    {scheduleKind === 'custom' && (
                        <div className="md:col-span-3 space-y-2">
                            <p className="text-xs font-medium text-slate-700">Custom Surge Dates *</p>
                            <div className="flex flex-wrap items-center gap-2">
                                <input
                                    type="date"
                                    value={customDateInput}
                                    onChange={(e) => setCustomDateInput(e.target.value)}
                                    className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm focus:border-teal-700 focus:outline-none"
                                />
                                <button
                                    type="button"
                                    onClick={addCustomDate}
                                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                                >
                                    Add Date
                                </button>
                            </div>
                            {customDays.length > 0 && (
                                <div className="flex flex-wrap gap-1.5">
                                    {customDays.map((d) => (
                                        <span
                                            key={d}
                                            className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700"
                                        >
                                            {d}
                                            <button
                                                type="button"
                                                onClick={() => setCustomDays((prev) => prev.filter((x) => x !== d))}
                                                className="text-slate-400 hover:text-rose-600"
                                            >
                                                <X className="h-3 w-3" />
                                            </button>
                                        </span>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}

                    <div className="md:col-span-3">
                        <p className="text-xs font-medium text-slate-700 mb-2">Modules Covered *</p>
                        <div className="flex flex-wrap gap-2">
                            {modules.map((m) => {
                                const checked = selectedModuleIds.includes(m.id);
                                return (
                                    <label
                                        key={m.id}
                                        className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium cursor-pointer ${
                                            checked
                                                ? 'border-teal-600 bg-teal-50 text-teal-900'
                                                : 'border-slate-200 bg-white text-slate-700'
                                        }`}
                                    >
                                        <input
                                            type="checkbox"
                                            checked={checked}
                                            onChange={() => toggleModule(m.id)}
                                            className="rounded border-slate-300 text-teal-700 focus:ring-teal-700"
                                        />
                                        {m.module_name}
                                    </label>
                                );
                            })}
                        </div>
                    </div>

                    <div className="md:col-span-3 border-t border-slate-100 pt-3 flex flex-col sm:flex-row sm:items-center gap-3">
                        <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer shrink-0">
                            <input
                                type="checkbox"
                                checked={noteEnabled}
                                onChange={(e) => setNoteEnabled(e.target.checked)}
                                className="rounded border-slate-300 text-teal-700 focus:ring-teal-700"
                            />
                            Show Customer Surge Note
                        </label>
                        {noteEnabled && (
                            <div className="flex-1 flex items-center gap-2">
                                <input
                                    type="text"
                                    maxLength={50}
                                    value={customerNote}
                                    onChange={(e) => setCustomerNote(e.target.value)}
                                    placeholder="e.g. High demand in your area"
                                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:border-teal-700 focus:outline-none"
                                />
                                <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                                    {customerNote.length}/50
                                </span>
                            </div>
                        )}
                    </div>
                </FormSection>

                <div className="flex justify-end gap-2">
                    {editingId && (
                        <button
                            type="button"
                            onClick={resetForm}
                            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                        >
                            Cancel
                        </button>
                    )}
                    <button
                        type="submit"
                        disabled={saving}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-5 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                    >
                        <Plus className="h-4 w-4" />
                        {saving ? 'Saving...' : editingId ? 'Save Surge Rule' : 'Add Surge Rule'}
                    </button>
                </div>
            </form>

            <DataTable
                columns={columns}
                data={surges.data}
                search={{
                    value: search,
                    placeholder: 'Search surge rule...',
                    onChange: (val) => {
                        setSearch(val);
                        router.get(
                            '/admin/delivery-management/surge-price',
                            { search: val, zone_id: zoneFilter || undefined },
                            { preserveState: true, replace: true },
                        );
                    },
                }}
                toolbarSlot={
                    <div className="flex items-center gap-2">
                        <select
                            value={zoneFilter}
                            onChange={(e) => {
                                const next = e.target.value;
                                setZoneFilter(next);
                                router.get(
                                    '/admin/delivery-management/surge-price',
                                    { search, zone_id: next || undefined },
                                    { preserveState: true, replace: true },
                                );
                            }}
                            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 focus:border-teal-700 focus:outline-none"
                        >
                            <option value="">All Zones</option>
                            {zones.map((z) => (
                                <option key={z.id} value={z.id}>
                                    {z.name}
                                </option>
                            ))}
                        </select>
                        <a
                            href="/admin/delivery-management/surge-price/export/xlsx"
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                            <Download className="h-3.5 w-3.5" />
                            Export XLSX
                        </a>
                    </div>
                }
                pagination={{
                    currentPage: surges.current_page,
                    perPage: surges.per_page,
                    total: surges.total,
                    lastPage: surges.last_page,
                    onPageChange: (p) =>
                        router.get(
                            '/admin/delivery-management/surge-price',
                            { page: p, search, zone_id: zoneFilter || undefined },
                            { preserveState: true },
                        ),
                }}
                emptyState={{
                    icon: <CalendarClock className="h-8 w-8" />,
                    title: 'No surge pricing rules',
                    description: 'Create surge windows for peak meal times or high-demand periods.',
                }}
            />

            <ConfirmModal
                open={deleteId !== null}
                onOpenChange={(o) => !o && setDeleteId(null)}
                title="Delete Surge Rule"
                description="Are you sure you want to delete this surge pricing schedule?"
                confirmLabel="Delete Surge"
                onConfirm={async () => {
                    if (deleteId) {
                        router.delete(`/admin/delivery-management/surge-price/delete/${deleteId}`);
                    }
                }}
            />
        </div>
    );
}

export default function SurgePrices(props: SurgePricesProps) {
    return (
        <AdminShell
            title="Surge Pricing"
            subtitle="Configure peak-hour percentage or fixed delivery surcharges with non-overlapping schedules."
        >
            <Head title="Surge Pricing" />
            <SurgePricesContent {...props} />
        </AdminShell>
    );
}
