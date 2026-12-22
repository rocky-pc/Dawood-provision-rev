import { Head, router, usePage } from '@inertiajs/react';
import axios from 'axios';
import { Box, Download, Pencil, Plus, Scale, Trash2 } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { DataTable, type ColumnDef } from '@/components/ui/DataTable';
import { FormField, FormSection } from '@/components/ui/FormSection';
import { MultiLangTabs } from '@/components/ui/MultiLangTabs';
import { StatusToggle } from '@/components/ui/StatusToggle';
import { useToast } from '@/components/ui/ToastProvider';
import { AdminShell } from '@/layouts/AdminShell';
import type { LanguageOption, Paginated, SharedPageProps } from '@/types';

interface WeightRow {
    id: number;
    name: string;
    from_weight: number;
    to_weight: number;
    status: boolean;
    band_label?: string | null;
    translations?: Array<{ locale: string; key: string; value: string }>;
}

interface DimensionRow {
    id: number;
    name: string;
    max_length: number;
    max_width: number;
    max_height: number;
    status: boolean;
    delivery_rules_count?: number;
    translations?: Array<{ locale: string; key: string; value: string }>;
}

interface WeightsDimensionsProps {
    weights: Paginated<WeightRow> | WeightRow[];
    dimensions: Paginated<DimensionRow> | DimensionRow[];
    weightUnitLabel?: string;
    dimensionUnitLabel?: string;
    activeTab?: 'weight' | 'dimension';
    filters?: {
        search?: string;
    };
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

function WeightsDimensionsContent({
    weights,
    dimensions,
    weightUnitLabel = 'KG',
    dimensionUnitLabel = 'in',
    activeTab: initialTab = 'weight',
    filters,
}: WeightsDimensionsProps) {
    const toast = useToast();
    const { languages } = usePage<SharedPageProps>().props;
    const locales: LanguageOption[] = useMemo(
        () => (languages && languages.length > 0 ? languages : [{ code: 'default', label: 'Default' }, { code: 'en', label: 'English (EN)' }]),
        [languages],
    );

    const [tab, setTab] = useState<'weight' | 'dimension'>(initialTab);
    const [search, setSearch] = useState(filters?.search ?? '');
    const [activeLocale, setActiveLocale] = useState(locales[0]?.code ?? 'default');

    // Weight state
    const weightRows = unwrapRows(weights);
    const weightPagination = !Array.isArray(weights) ? weights : null;
    const [editingWeightId, setEditingWeightId] = useState<number | null>(null);
    const [weightNames, setWeightNames] = useState<Record<string, string>>({});
    const [fromWeight, setFromWeight] = useState('0');
    const [toWeight, setToWeight] = useState('2');
    const [savingWeight, setSavingWeight] = useState(false);
    const [deleteWeightId, setDeleteWeightId] = useState<number | null>(null);

    // Dimension state
    const dimensionRows = unwrapRows(dimensions);
    const dimensionPagination = !Array.isArray(dimensions) ? dimensions : null;
    const [editingDimensionId, setEditingDimensionId] = useState<number | null>(null);
    const [dimensionNames, setDimensionNames] = useState<Record<string, string>>({});
    const [maxLength, setMaxLength] = useState('12');
    const [maxWidth, setMaxWidth] = useState('10');
    const [maxHeight, setMaxHeight] = useState('8');
    const [savingDimension, setSavingDimension] = useState(false);
    const [deleteDimensionId, setDeleteDimensionId] = useState<number | null>(null);

    const applySearch = (val: string, page?: number) => {
        router.get(
            '/admin/delivery-management/weight-dimension',
            { search: val || undefined, tab, page },
            { preserveState: true, replace: true },
        );
    };

    const resetWeight = () => {
        setEditingWeightId(null);
        setWeightNames({});
        setFromWeight('0');
        setToWeight('2');
    };

    const startEditWeight = (row: WeightRow) => {
        setEditingWeightId(row.id);
        setFromWeight(String(row.from_weight));
        setToWeight(String(row.to_weight));
        const map: Record<string, string> = {};
        locales.forEach((loc, idx) => {
            if (idx === 0 || loc.code === 'default') {
                map[loc.code] = row.name;
            } else {
                map[loc.code] = row.translations?.find((t) => t.locale === loc.code && t.key === 'name')?.value ?? '';
            }
        });
        setWeightNames(map);
    };

    const submitWeight = async (e: FormEvent) => {
        e.preventDefault();
        const primary = locales[0]?.code ?? 'default';
        const defaultName = (weightNames[primary] ?? '').trim();
        if (!defaultName) {
            toast.error('Weight tier name required');
            return;
        }
        if (Number(toWeight) <= Number(fromWeight)) {
            toast.error('Invalid weight range', 'Max weight must exceed minimum weight.');
            return;
        }

        const payload = {
            name: locales.map((l) => weightNames[l.code] ?? (l.code === primary ? defaultName : '')),
            lang: locales.map((l) => l.code),
            from_weight: Number(fromWeight),
            to_weight: Number(toWeight),
        };

        setSavingWeight(true);
        try {
            if (editingWeightId) {
                await axios.post(`/admin/delivery-management/weight/update/${editingWeightId}`, payload);
                toast.success('Weight tier updated');
            } else {
                await axios.post('/admin/delivery-management/weight/store', payload);
                toast.success('Weight tier created');
            }
            resetWeight();
            router.reload();
        } catch (err) {
            toast.error('Save failed', extractAxiosError(err, 'Unable to save weight tier.'));
        } finally {
            setSavingWeight(false);
        }
    };

    const resetDimension = () => {
        setEditingDimensionId(null);
        setDimensionNames({});
        setMaxLength('12');
        setMaxWidth('10');
        setMaxHeight('8');
    };

    const startEditDimension = (row: DimensionRow) => {
        setEditingDimensionId(row.id);
        setMaxLength(String(row.max_length));
        setMaxWidth(String(row.max_width));
        setMaxHeight(String(row.max_height));
        const map: Record<string, string> = {};
        locales.forEach((loc, idx) => {
            if (idx === 0 || loc.code === 'default') {
                map[loc.code] = row.name;
            } else {
                map[loc.code] = row.translations?.find((t) => t.locale === loc.code && t.key === 'name')?.value ?? '';
            }
        });
        setDimensionNames(map);
    };

    const submitDimension = async (e: FormEvent) => {
        e.preventDefault();
        const primary = locales[0]?.code ?? 'default';
        const defaultName = (dimensionNames[primary] ?? '').trim();
        if (!defaultName) {
            toast.error('Dimension tier name required');
            return;
        }

        const payload = {
            name: locales.map((l) => dimensionNames[l.code] ?? (l.code === primary ? defaultName : '')),
            lang: locales.map((l) => l.code),
            max_length: Number(maxLength),
            max_width: Number(maxWidth),
            max_height: Number(maxHeight),
        };

        setSavingDimension(true);
        try {
            if (editingDimensionId) {
                await axios.post(`/admin/delivery-management/dimension/update/${editingDimensionId}`, payload);
                toast.success('Dimension tier updated');
            } else {
                await axios.post('/admin/delivery-management/dimension/store', payload);
                toast.success('Dimension tier created');
            }
            resetDimension();
            router.reload();
        } catch (err) {
            toast.error('Save failed', extractAxiosError(err, 'Unable to save dimension tier.'));
        } finally {
            setSavingDimension(false);
        }
    };

    const weightColumns: ColumnDef<WeightRow>[] = [
        { id: 'name', header: 'Weight Tier', accessor: (w) => <span className="font-semibold text-slate-900">{w.name}</span> },
        {
            id: 'band',
            header: `Range (${weightUnitLabel})`,
            accessor: (w) => (
                <span className="font-mono text-xs text-slate-700">
                    {w.band_label ?? `${Number(w.from_weight).toFixed(2)} – ${Number(w.to_weight).toFixed(2)} ${weightUnitLabel}`}
                </span>
            ),
        },
        {
            id: 'status',
            header: 'Status',
            accessor: (w) => (
                <StatusToggle
                    checked={Boolean(w.status)}
                    label={`Toggle weight tier ${w.name}`}
                    onToggle={async (next) => {
                        await axios.get(`/admin/delivery-management/weight/status/${w.id}/${next ? 1 : 0}`);
                        toast.success('Weight status updated');
                        router.reload();
                    }}
                />
            ),
        },
        {
            id: 'actions',
            header: 'Actions',
            align: 'right',
            accessor: (w) => (
                <div className="inline-flex items-center gap-1.5">
                    <button
                        type="button"
                        onClick={() => startEditWeight(w)}
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                    >
                        <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                        type="button"
                        onClick={() => setDeleteWeightId(w.id)}
                        className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                    >
                        <Trash2 className="h-3.5 w-3.5" />
                    </button>
                </div>
            ),
        },
    ];

    const dimensionColumns: ColumnDef<DimensionRow>[] = [
        { id: 'name', header: 'Size Class', accessor: (d) => <span className="font-semibold text-slate-900">{d.name}</span> },
        {
            id: 'dims',
            header: `Max L × W × H (${dimensionUnitLabel})`,
            accessor: (d) => (
                <span className="font-mono text-xs text-slate-700">
                    {d.max_length} × {d.max_width} × {d.max_height} {dimensionUnitLabel}
                </span>
            ),
        },
        {
            id: 'status',
            header: 'Status',
            accessor: (d) => (
                <StatusToggle
                    checked={Boolean(d.status)}
                    label={`Toggle dimension tier ${d.name}`}
                    onToggle={async (next) => {
                        await axios.get(`/admin/delivery-management/dimension/status/${d.id}/${next ? 1 : 0}`);
                        toast.success('Dimension status updated');
                        router.reload();
                    }}
                />
            ),
        },
        {
            id: 'actions',
            header: 'Actions',
            align: 'right',
            accessor: (d) => (
                <div className="inline-flex items-center gap-1.5">
                    <button
                        type="button"
                        onClick={() => startEditDimension(d)}
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                    >
                        <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                        type="button"
                        onClick={() => setDeleteDimensionId(d.id)}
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
            {/* Switch Tabs */}
            <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-xs">
                <button
                    type="button"
                    onClick={() => setTab('weight')}
                    className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
                        tab === 'weight' ? 'bg-teal-700 text-white' : 'text-slate-600 hover:bg-slate-100'
                    }`}
                >
                    <Scale className="h-3.5 w-3.5" />
                    Weight Bands ({weightRows.length})
                </button>
                <button
                    type="button"
                    onClick={() => setTab('dimension')}
                    className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
                        tab === 'dimension' ? 'bg-teal-700 text-white' : 'text-slate-600 hover:bg-slate-100'
                    }`}
                >
                    <Box className="h-3.5 w-3.5" />
                    Dimension Tiers ({dimensionRows.length})
                </button>
            </div>

            {tab === 'weight' ? (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                    <form onSubmit={submitWeight} className="lg:col-span-5">
                        <FormSection
                            title={editingWeightId ? 'Edit Weight Band' : 'Add Weight Band'}
                            description="Used by parcel Delivery Rules to price shipments by package weight."
                            columns={2}
                        >
                            <div className="md:col-span-2">
                                <MultiLangTabs locales={locales} activeLocale={activeLocale} onLocaleChange={setActiveLocale}>
                                    {(loc) => (
                                        <FormField
                                            name={`wt-name-${loc.code}`}
                                            label={`Band Name (${loc.label})`}
                                            required={loc.code === locales[0]?.code}
                                        >
                                            <input
                                                id={`wt-name-${loc.code}`}
                                                value={weightNames[loc.code] ?? ''}
                                                onChange={(e) => setWeightNames({ ...weightNames, [loc.code]: e.target.value })}
                                                placeholder="e.g. Light (0–2 kg)"
                                                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                            />
                                        </FormField>
                                    )}
                                </MultiLangTabs>
                            </div>

                            <FormField name="from_weight" label={`From (${weightUnitLabel})`} required>
                                <input
                                    id="from_weight"
                                    type="number"
                                    step="0.01"
                                    min={0}
                                    required
                                    value={fromWeight}
                                    onChange={(e) => setFromWeight(e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
                                />
                            </FormField>

                            <FormField name="to_weight" label={`To (${weightUnitLabel})`} required>
                                <input
                                    id="to_weight"
                                    type="number"
                                    step="0.01"
                                    min={0.01}
                                    required
                                    value={toWeight}
                                    onChange={(e) => setToWeight(e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
                                />
                            </FormField>

                            <div className="md:col-span-2 flex justify-end gap-2">
                                {editingWeightId && (
                                    <button
                                        type="button"
                                        onClick={resetWeight}
                                        className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
                                    >
                                        Cancel
                                    </button>
                                )}
                                <button
                                    type="submit"
                                    disabled={savingWeight}
                                    className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                                >
                                    <Plus className="h-3.5 w-3.5" />
                                    {savingWeight ? 'Saving...' : editingWeightId ? 'Update Weight' : 'Add Weight Band'}
                                </button>
                            </div>
                        </FormSection>
                    </form>

                    <div className="lg:col-span-7">
                        <DataTable
                            columns={weightColumns}
                            data={weightRows}
                            search={{
                                value: search,
                                placeholder: 'Search weight bands...',
                                onChange: (val) => {
                                    setSearch(val);
                                    applySearch(val, 1);
                                },
                            }}
                            toolbarSlot={
                                <a
                                    href="/admin/delivery-management/weight/export/csv"
                                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                                >
                                    <Download className="h-3.5 w-3.5" />
                                    Export CSV
                                </a>
                            }
                            pagination={
                                weightPagination
                                    ? {
                                          currentPage: weightPagination.current_page,
                                          perPage: weightPagination.per_page,
                                          total: weightPagination.total,
                                          lastPage: weightPagination.last_page,
                                          onPageChange: (page) => applySearch(search, page),
                                      }
                                    : undefined
                            }
                            emptyState={{
                                icon: <Scale className="h-8 w-8" />,
                                title: 'No weight bands configured',
                            }}
                        />
                    </div>
                </div>
            ) : (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                    <form onSubmit={submitDimension} className="lg:col-span-5">
                        <FormSection
                            title={editingDimensionId ? 'Edit Dimension Tier' : 'Add Dimension Tier'}
                            description="Used by parcel Delivery Rules to price shipments by max box dimensions."
                            columns={3}
                        >
                            <div className="md:col-span-3">
                                <MultiLangTabs locales={locales} activeLocale={activeLocale} onLocaleChange={setActiveLocale}>
                                    {(loc) => (
                                        <FormField
                                            name={`dim-name-${loc.code}`}
                                            label={`Size Class Name (${loc.label})`}
                                            required={loc.code === locales[0]?.code}
                                        >
                                            <input
                                                id={`dim-name-${loc.code}`}
                                                value={dimensionNames[loc.code] ?? ''}
                                                onChange={(e) =>
                                                    setDimensionNames({ ...dimensionNames, [loc.code]: e.target.value })
                                                }
                                                placeholder="e.g. Small Box"
                                                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                            />
                                        </FormField>
                                    )}
                                </MultiLangTabs>
                            </div>

                            <FormField name="max_length" label={`Max L (${dimensionUnitLabel})`} required>
                                <input
                                    id="max_length"
                                    type="number"
                                    step="0.01"
                                    min={0.1}
                                    required
                                    value={maxLength}
                                    onChange={(e) => setMaxLength(e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
                                />
                            </FormField>

                            <FormField name="max_width" label={`Max W (${dimensionUnitLabel})`} required>
                                <input
                                    id="max_width"
                                    type="number"
                                    step="0.01"
                                    min={0.1}
                                    required
                                    value={maxWidth}
                                    onChange={(e) => setMaxWidth(e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
                                />
                            </FormField>

                            <FormField name="max_height" label={`Max H (${dimensionUnitLabel})`} required>
                                <input
                                    id="max_height"
                                    type="number"
                                    step="0.01"
                                    min={0.1}
                                    required
                                    value={maxHeight}
                                    onChange={(e) => setMaxHeight(e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
                                />
                            </FormField>

                            <div className="md:col-span-3 flex justify-end gap-2">
                                {editingDimensionId && (
                                    <button
                                        type="button"
                                        onClick={resetDimension}
                                        className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
                                    >
                                        Cancel
                                    </button>
                                )}
                                <button
                                    type="submit"
                                    disabled={savingDimension}
                                    className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                                >
                                    <Plus className="h-3.5 w-3.5" />
                                    {savingDimension ? 'Saving...' : editingDimensionId ? 'Update Dimension' : 'Add Dimension'}
                                </button>
                            </div>
                        </FormSection>
                    </form>

                    <div className="lg:col-span-7">
                        <DataTable
                            columns={dimensionColumns}
                            data={dimensionRows}
                            search={{
                                value: search,
                                placeholder: 'Search dimension tiers...',
                                onChange: (val) => {
                                    setSearch(val);
                                    applySearch(val, 1);
                                },
                            }}
                            toolbarSlot={
                                <a
                                    href="/admin/delivery-management/dimension/export/csv"
                                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                                >
                                    <Download className="h-3.5 w-3.5" />
                                    Export CSV
                                </a>
                            }
                            pagination={
                                dimensionPagination
                                    ? {
                                          currentPage: dimensionPagination.current_page,
                                          perPage: dimensionPagination.per_page,
                                          total: dimensionPagination.total,
                                          lastPage: dimensionPagination.last_page,
                                          onPageChange: (page) => applySearch(search, page),
                                      }
                                    : undefined
                            }
                            emptyState={{
                                icon: <Box className="h-8 w-8" />,
                                title: 'No dimension tiers configured',
                            }}
                        />
                    </div>
                </div>
            )}

            <ConfirmModal
                open={deleteWeightId !== null}
                onOpenChange={(o) => !o && setDeleteWeightId(null)}
                title="Delete Weight Band"
                description="Delete this weight band? Weight bands actively referenced by Delivery Rules cannot be removed."
                confirmLabel="Delete"
                tone="danger"
                onConfirm={async () => {
                    if (!deleteWeightId) return;
                    try {
                        await axios.delete(`/admin/delivery-management/weight/delete/${deleteWeightId}`);
                        toast.success('Weight band deleted');
                        router.reload();
                    } catch (err) {
                        toast.error('Delete failed', extractAxiosError(err, 'Unable to delete weight band.'));
                    }
                }}
            />

            <ConfirmModal
                open={deleteDimensionId !== null}
                onOpenChange={(o) => !o && setDeleteDimensionId(null)}
                title="Delete Dimension Tier"
                description="Delete this dimension tier? Dimension tiers actively referenced by Delivery Rules cannot be removed."
                confirmLabel="Delete"
                tone="danger"
                onConfirm={async () => {
                    if (!deleteDimensionId) return;
                    try {
                        await axios.delete(`/admin/delivery-management/dimension/delete/${deleteDimensionId}`);
                        toast.success('Dimension tier deleted');
                        router.reload();
                    } catch (err) {
                        toast.error('Delete failed', extractAxiosError(err, 'Unable to delete dimension tier.'));
                    }
                }}
            />
        </div>
    );
}

export default function WeightsDimensions(props: WeightsDimensionsProps) {
    return (
        <AdminShell
            title="Parcel Weight & Dimension Tiers"
            subtitle="Configure package weight bands and dimension classes referenced by Singapore parcel delivery rules."
        >
            <Head title="Weights & Dimensions" />
            <WeightsDimensionsContent {...props} />
        </AdminShell>
    );
}
