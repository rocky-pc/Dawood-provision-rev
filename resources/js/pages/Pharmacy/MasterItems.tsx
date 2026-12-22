import { Head, Link, router, usePage } from '@inertiajs/react';
import axios from 'axios';
import {
    Download,
    FileCheck2,
    Loader2,
    Pencil,
    Pill,
    Plus,
    Search,
    ShieldAlert,
    Trash2,
} from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { DataTable, type ColumnDef } from '@/components/ui/DataTable';
import { FormField, FormSection } from '@/components/ui/FormSection';
import { MultiLangTabs } from '@/components/ui/MultiLangTabs';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { StatusToggle } from '@/components/ui/StatusToggle';
import { useToast } from '@/components/ui/ToastProvider';
import { AdminShell } from '@/layouts/AdminShell';
import { formatCurrency } from '@/lib/format';
import type { LanguageOption, Paginated, SharedPageProps } from '@/types';

interface TranslationEntry {
    locale: string;
    key: string;
    value: string;
}

interface AlternativeOption {
    id: number;
    name: string;
    strength?: string | null;
    generic_name?: string | null;
    price?: number;
}

interface MasterMedicineRow {
    id: number;
    name: string;
    short_description?: string | null;
    description?: string | null;
    price: number;
    status: boolean;
    is_approved?: boolean;
    sold_outside_zone?: boolean;
    category_id?: number | null;
    unit_id?: number | null;
    pharmacy_store_items_count?: number;
    order_count?: number;
    image_full_url?: string | null;
    category?: { id: number; name: string } | null;
    unit?: { id: number; unit: string } | null;
    generic?: Array<{ id: number; generic_name: string }>;
    alternatives?: AlternativeOption[];
    pharmacy_item_details?: {
        strength?: string | null;
        manufacturer?: string | null;
        unit_value?: string | null;
        common_condition_id?: number | null;
        medicine_form_id?: number | null;
        is_prescription_required?: boolean;
        is_basic?: boolean;
        common_condition?: { id: number; name: string } | null;
        medicine_form?: { id: number; name: string } | null;
    } | null;
    pharmacyItemDetails?: {
        strength?: string | null;
        manufacturer?: string | null;
        unit_value?: string | null;
        common_condition_id?: number | null;
        medicine_form_id?: number | null;
        is_prescription_required?: boolean;
        is_basic?: boolean;
        common_condition?: { id: number; name: string } | null;
        medicine_form?: { id: number; name: string } | null;
    } | null;
    translations?: TranslationEntry[];
}

interface MasterItemsProps {
    items: Paginated<MasterMedicineRow> | MasterMedicineRow[];
    categories?: Array<{ id: number; name: string }>;
    units?: Array<{ id: number; unit: string }>;
    commonConditions?: Array<{ id: number; name: string }>;
    medicineForms?: Array<{ id: number; name: string }>;
    filters?: {
        search?: string;
        category_id?: string | number | null;
        status?: string;
    };
}

function unwrapRows<T>(source: Paginated<T> | T[]): T[] {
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

function MasterItemsContent({
    items,
    categories = [],
    units = [],
    commonConditions = [],
    medicineForms = [],
    filters,
}: MasterItemsProps) {
    const toast = useToast();
    const { languages } = usePage<SharedPageProps>().props;
    const locales: LanguageOption[] = useMemo(
        () => (languages && languages.length > 0 ? languages : [{ code: 'default', label: 'Default' }, { code: 'en', label: 'English (EN)' }]),
        [languages],
    );

    const rows = unwrapRows(items);
    const pagination = !Array.isArray(items) ? items : null;

    const [search, setSearch] = useState(filters?.search ?? '');
    const [categoryFilter, setCategoryFilter] = useState(filters?.category_id ? String(filters.category_id) : '');
    const [activeLocale, setActiveLocale] = useState(locales[0]?.code ?? 'default');
    const [editingId, setEditingId] = useState<number | null>(null);
    const [deleteId, setDeleteId] = useState<number | null>(null);
    const [saving, setSaving] = useState(false);

    // Master Medicine Form
    const [names, setNames] = useState<Record<string, string>>({});
    const [descriptions, setDescriptions] = useState<Record<string, string>>({});
    const [categoryId, setCategoryId] = useState(categories[0]?.id ? String(categories[0].id) : '');
    const [unitId, setUnitId] = useState(units[0]?.id ? String(units[0].id) : '');
    const [genericName, setGenericName] = useState('');
    const [conditionId, setConditionId] = useState('');
    const [medicineFormId, setMedicineFormId] = useState('');
    const [strength, setStrength] = useState('');
    const [manufacturer, setManufacturer] = useState('');
    const [unitValue, setUnitValue] = useState('');
    const [price, setPrice] = useState('');
    const [isRxRequired, setIsRxRequired] = useState(false);
    const [isBasic, setIsBasic] = useState(false);
    const [imageFile, setImageFile] = useState<File | null>(null);

    // Alternatives Search
    const [altQuery, setAltQuery] = useState('');
    const [altResults, setAltResults] = useState<AlternativeOption[]>([]);
    const [altSearching, setAltSearching] = useState(false);
    const [selectedAlternatives, setSelectedAlternatives] = useState<AlternativeOption[]>([]);

    const applyFilters = (next: { search?: string; category_id?: string; page?: number }) => {
        router.get(
            '/admin/pharmacy-item/list',
            {
                search: (next.search ?? search) || undefined,
                category_id: (next.category_id ?? categoryFilter) || undefined,
                page: next.page,
            },
            { preserveState: true, replace: true },
        );
    };

    const resetForm = () => {
        setEditingId(null);
        setNames({});
        setDescriptions({});
        setCategoryId(categories[0]?.id ? String(categories[0].id) : '');
        setUnitId(units[0]?.id ? String(units[0].id) : '');
        setGenericName('');
        setConditionId('');
        setMedicineFormId('');
        setStrength('');
        setManufacturer('');
        setUnitValue('');
        setPrice('');
        setIsRxRequired(false);
        setIsBasic(false);
        setImageFile(null);
        setSelectedAlternatives([]);
        setAltResults([]);
        setAltQuery('');
    };

    const startEdit = (row: MasterMedicineRow) => {
        if (row.sold_outside_zone) {
            toast.warning(
                'Zone Lock Active',
                'This medicine is also sold in other zones. Only an all-zone admin can modify it.',
            );
            return;
        }
        setEditingId(row.id);
        const nMap: Record<string, string> = {};
        const dMap: Record<string, string> = {};
        locales.forEach((loc, idx) => {
            if (idx === 0 || loc.code === 'default') {
                nMap[loc.code] = row.name;
                dMap[loc.code] = row.description ?? '';
            } else {
                nMap[loc.code] = row.translations?.find((t) => t.locale === loc.code && t.key === 'name')?.value ?? '';
                dMap[loc.code] = row.translations?.find((t) => t.locale === loc.code && t.key === 'description')?.value ?? '';
            }
        });
        setNames(nMap);
        setDescriptions(dMap);
        setCategoryId(row.category_id ? String(row.category_id) : '');
        setUnitId(row.unit_id ? String(row.unit_id) : '');
        setGenericName(row.generic?.[0]?.generic_name ?? '');
        const details = row.pharmacy_item_details ?? row.pharmacyItemDetails;
        setConditionId(details?.common_condition_id ? String(details.common_condition_id) : '');
        setMedicineFormId(details?.medicine_form_id ? String(details.medicine_form_id) : '');
        setStrength(details?.strength ?? '');
        setManufacturer(details?.manufacturer ?? '');
        setUnitValue(details?.unit_value ?? '');
        setPrice(String(row.price ?? 0));
        setIsRxRequired(Boolean(details?.is_prescription_required));
        setIsBasic(Boolean(details?.is_basic));
        setSelectedAlternatives(row.alternatives ?? []);
        setImageFile(null);
    };

    const searchAlternatives = async () => {
        if (!altQuery.trim()) return;
        setAltSearching(true);
        try {
            const { data } = await axios.get<{ items?: AlternativeOption[]; data?: AlternativeOption[] }>(
                '/admin/pharmacy-item/search-alternatives',
                { params: { search: altQuery.trim(), except_id: editingId ?? undefined } },
            );
            const list = data?.items ?? data?.data ?? [];
            setAltResults(list);
            if (list.length === 0) toast.info('No alternatives found', 'Try a different generic or brand name.');
        } catch (err) {
            toast.error('Search failed', extractAxiosError(err, 'Unable to search alternative medicines.'));
        } finally {
            setAltSearching(false);
        }
    };

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        const primaryCode = locales[0]?.code ?? 'default';
        const defaultName = (names[primaryCode] ?? '').trim();
        if (!defaultName || !categoryId || !price) {
            toast.error('Required fields missing', 'Medicine name, category, and base price are required.');
            return;
        }

        const fd = new FormData();
        fd.append('name', defaultName);
        fd.append('description', descriptions[primaryCode] ?? '');
        locales.forEach((loc) => {
            fd.append('lang[]', loc.code);
            fd.append('name_translations[]', names[loc.code] ?? (loc.code === primaryCode ? defaultName : ''));
        });
        fd.append('category_id', categoryId);
        if (unitId) fd.append('unit_id', unitId);
        if (genericName.trim()) fd.append('generic_name', genericName.trim());
        if (conditionId) fd.append('common_condition_id', conditionId);
        if (medicineFormId) fd.append('medicine_form_id', medicineFormId);
        if (strength.trim()) fd.append('strength', strength.trim());
        if (manufacturer.trim()) fd.append('manufacturer', manufacturer.trim());
        if (unitValue.trim()) fd.append('unit_value', unitValue.trim());
        fd.append('price', price);
        fd.append('is_prescription_required', isRxRequired ? '1' : '0');
        fd.append('is_basic', isBasic ? '1' : '0');
        selectedAlternatives.forEach((alt) => fd.append('alternative_ids[]', String(alt.id)));
        if (imageFile) fd.append('image', imageFile);

        setSaving(true);
        try {
            if (editingId) {
                await axios.post(`/admin/pharmacy-item/update/${editingId}`, fd);
                toast.success('Master medicine updated');
            } else {
                await axios.post('/admin/pharmacy-item/store', fd);
                toast.success('Master medicine created');
            }
            resetForm();
            router.reload();
        } catch (err) {
            toast.error('Save failed', extractAxiosError(err, 'Unable to save master medicine.'));
        } finally {
            setSaving(false);
        }
    };

    const columns: ColumnDef<MasterMedicineRow>[] = [
        {
            id: 'medicine',
            header: 'Medicine & Generic',
            accessor: (m) => (
                <div className="flex items-center gap-3">
                    {m.image_full_url ? (
                        <img src={m.image_full_url} alt={m.name} className="h-10 w-10 rounded-lg object-cover border border-slate-200" />
                    ) : (
                        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-teal-50 text-teal-700">
                            <Pill className="h-4 w-4" />
                        </div>
                    )}
                    <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-semibold text-slate-900">{m.name}</span>
                            {m.pharmacy_item_details?.strength && (
                                <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-700">
                                    {m.pharmacy_item_details.strength}
                                </span>
                            )}
                            {m.pharmacy_item_details?.is_prescription_required && (
                                <span className="inline-flex items-center gap-0.5 rounded bg-rose-50 px-1.5 py-0.5 text-[11px] font-semibold text-rose-700">
                                    <FileCheck2 className="h-3 w-3" /> Rx
                                </span>
                            )}
                        </div>
                        <p className="text-xs text-slate-500">
                            Generic: <strong>{m.generic?.[0]?.generic_name ?? '—'}</strong>
                            {m.pharmacy_item_details?.manufacturer ? ` · ${m.pharmacy_item_details.manufacturer}` : ''}
                        </p>
                    </div>
                </div>
            ),
        },
        {
            id: 'taxonomy',
            header: 'Form & Condition',
            accessor: (m) => (
                <div className="text-xs">
                    <p className="font-medium text-slate-800">{m.pharmacy_item_details?.medicine_form?.name ?? '—'}</p>
                    <p className="text-slate-500">{m.pharmacy_item_details?.common_condition?.name ?? m.category?.name ?? '—'}</p>
                </div>
            ),
        },
        {
            id: 'price',
            header: 'Base Price',
            align: 'right',
            accessor: (m) => <span className="tabular-nums font-semibold text-slate-900">{formatCurrency(m.price)}</span>,
        },
        {
            id: 'stores',
            header: 'Stores Carrying',
            align: 'center',
            accessor: (m) => (
                <Link
                    href={`/admin/pharmacy-item/store-items?item_id=${m.id}`}
                    className="inline-flex items-center rounded-full bg-teal-50 px-2.5 py-0.5 text-xs font-semibold text-teal-800 hover:bg-teal-100 tabular-nums"
                >
                    {m.pharmacy_store_items_count ?? 0} stores
                </Link>
            ),
        },
        {
            id: 'status',
            header: 'Status',
            accessor: (m) => (
                <div className="flex items-center gap-2">
                    <StatusToggle
                        checked={Boolean(m.status)}
                        disabled={Boolean(m.sold_outside_zone)}
                        label={`Toggle status for ${m.name}`}
                        onToggle={async (next) => {
                            try {
                                await axios.post(`/admin/item/status/${m.id}`, { status: next ? 1 : 0 });
                                toast.success('Medicine status updated');
                                router.reload();
                            } catch (err) {
                                throw new Error(extractAxiosError(err, 'Unable to update status.'));
                            }
                        }}
                    />
                    <StatusBadge status={m.status ? 'online' : 'offline'} label={m.status ? 'Active' : 'Inactive'} />
                </div>
            ),
        },
        {
            id: 'actions',
            header: 'Actions',
            align: 'right',
            accessor: (m) => (
                <div className="inline-flex items-center gap-1.5">
                    {m.sold_outside_zone && (
                        <span title="Sold outside your zone — locked" className="text-amber-600">
                            <ShieldAlert className="h-4 w-4" />
                        </span>
                    )}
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
                        disabled={Boolean(m.sold_outside_zone)}
                        className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50 disabled:opacity-40"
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
                    title={editingId ? `Edit Master Medicine #${editingId}` : 'Add Master Medicine'}
                    description="Shared pharmacy catalog item. Stores attach localized pricing and inventory via Pharmacy Store Items."
                    columns={3}
                >
                    <div className="md:col-span-3">
                        <MultiLangTabs locales={locales} activeLocale={activeLocale} onLocaleChange={setActiveLocale}>
                            {(locale) => (
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <FormField
                                        name={`med_name_${locale.code}`}
                                        label={`Medicine Name (${locale.label})`}
                                        required={locale.code === locales[0]?.code}
                                    >
                                        <input
                                            id={`med_name_${locale.code}`}
                                            type="text"
                                            value={names[locale.code] ?? ''}
                                            onChange={(e) => setNames((prev) => ({ ...prev, [locale.code]: e.target.value }))}
                                            placeholder="e.g. Panadol Extra Caplets"
                                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                        />
                                    </FormField>
                                    <FormField name={`med_desc_${locale.code}`} label={`Dosage / Usage Notes (${locale.label})`}>
                                        <input
                                            id={`med_desc_${locale.code}`}
                                            type="text"
                                            value={descriptions[locale.code] ?? ''}
                                            onChange={(e) => setDescriptions((prev) => ({ ...prev, [locale.code]: e.target.value }))}
                                            placeholder="Relieves mild to moderate pain and fever"
                                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                        />
                                    </FormField>
                                </div>
                            )}
                        </MultiLangTabs>
                    </div>

                    <FormField name="generic_name" label="Generic / Active Ingredient">
                        <input
                            id="generic_name"
                            type="text"
                            value={genericName}
                            onChange={(e) => setGenericName(e.target.value)}
                            placeholder="e.g. Paracetamol + Caffeine"
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                    </FormField>

                    <FormField name="common_condition_id" label="Common Condition">
                        <select
                            id="common_condition_id"
                            value={conditionId}
                            onChange={(e) => setConditionId(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        >
                            <option value="">Select condition...</option>
                            {commonConditions.map((c) => (
                                <option key={c.id} value={c.id}>
                                    {c.name}
                                </option>
                            ))}
                        </select>
                    </FormField>

                    <FormField name="medicine_form_id" label="Medicine Form">
                        <select
                            id="medicine_form_id"
                            value={medicineFormId}
                            onChange={(e) => setMedicineFormId(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        >
                            <option value="">Select form...</option>
                            {medicineForms.map((f) => (
                                <option key={f.id} value={f.id}>
                                    {f.name}
                                </option>
                            ))}
                        </select>
                    </FormField>

                    <FormField name="category_id" label="Category" required>
                        <select
                            id="category_id"
                            value={categoryId}
                            onChange={(e) => setCategoryId(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        >
                            <option value="">Select category...</option>
                            {categories.map((c) => (
                                <option key={c.id} value={c.id}>
                                    {c.name}
                                </option>
                            ))}
                        </select>
                    </FormField>

                    <FormField name="strength" label="Strength / Concentration">
                        <input
                            id="strength"
                            type="text"
                            value={strength}
                            onChange={(e) => setStrength(e.target.value)}
                            placeholder="e.g. 500mg, 100ml"
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                    </FormField>

                    <FormField name="manufacturer" label="Manufacturer">
                        <input
                            id="manufacturer"
                            type="text"
                            value={manufacturer}
                            onChange={(e) => setManufacturer(e.target.value)}
                            placeholder="e.g. GSK Consumer Healthcare"
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                    </FormField>

                    <FormField name="unit_id" label="Unit">
                        <select
                            id="unit_id"
                            value={unitId}
                            onChange={(e) => setUnitId(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        >
                            <option value="">Select unit...</option>
                            {units.map((u) => (
                                <option key={u.id} value={u.id}>
                                    {u.unit}
                                </option>
                            ))}
                        </select>
                    </FormField>

                    <FormField name="unit_value" label="Pack Size / Unit Value">
                        <input
                            id="unit_value"
                            type="text"
                            value={unitValue}
                            onChange={(e) => setUnitValue(e.target.value)}
                            placeholder="e.g. 20 caplets / box"
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                    </FormField>

                    <FormField name="price" label="Base Reference Price (SGD)" required>
                        <input
                            id="price"
                            type="number"
                            min="0"
                            step="0.01"
                            value={price}
                            onChange={(e) => setPrice(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
                        />
                    </FormField>

                    <FormField name="med_image" label="Product Image">
                        <input
                            id="med_image"
                            type="file"
                            accept="image/*"
                            onChange={(e) => setImageFile(e.target.files?.[0] ?? null)}
                            className="block w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-slate-700"
                        />
                    </FormField>

                    <div className="md:col-span-2 flex flex-wrap items-center gap-6 pt-5">
                        <label className="inline-flex items-center gap-2 text-xs font-semibold text-rose-700 cursor-pointer">
                            <input
                                type="checkbox"
                                checked={isRxRequired}
                                onChange={(e) => setIsRxRequired(e.target.checked)}
                                className="h-4 w-4 rounded border-slate-300 text-rose-600"
                            />
                            Prescription Required (Rx Only)
                        </label>
                        <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                            <input
                                type="checkbox"
                                checked={isBasic}
                                onChange={(e) => setIsBasic(e.target.checked)}
                                className="h-4 w-4 rounded border-slate-300 text-teal-700"
                            />
                            Basic / Essential Medicine
                        </label>
                    </div>

                    {/* Alternatives Search */}
                    <div className="md:col-span-3 rounded-lg border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                        <label className="block text-xs font-semibold text-slate-800">
                            Therapeutic Alternatives Search
                        </label>
                        <div className="flex flex-wrap gap-2">
                            <div className="relative flex-1 min-w-[220px]">
                                <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                                <input
                                    type="text"
                                    value={altQuery}
                                    onChange={(e) => setAltQuery(e.target.value)}
                                    onKeyDown={(e) => {
                                        if (e.key === 'Enter') {
                                            e.preventDefault();
                                            void searchAlternatives();
                                        }
                                    }}
                                    placeholder="Search alternative medicine by name or generic..."
                                    className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-1.5 text-xs"
                                />
                            </div>
                            <button
                                type="button"
                                onClick={() => void searchAlternatives()}
                                disabled={altSearching}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                            >
                                {altSearching && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                                Search Alternatives
                            </button>
                        </div>

                        {altResults.length > 0 && (
                            <div className="flex flex-wrap gap-1.5">
                                {altResults.map((alt) => {
                                    const already = selectedAlternatives.some((s) => s.id === alt.id);
                                    return (
                                        <button
                                            key={alt.id}
                                            type="button"
                                            disabled={already}
                                            onClick={() => setSelectedAlternatives((prev) => [...prev, alt])}
                                            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs hover:border-teal-500 disabled:opacity-40"
                                        >
                                            + {alt.name} {alt.strength ? `(${alt.strength})` : ''}
                                        </button>
                                    );
                                })}
                            </div>
                        )}

                        {selectedAlternatives.length > 0 && (
                            <div className="flex flex-wrap gap-1.5 pt-1">
                                {selectedAlternatives.map((alt) => (
                                    <span
                                        key={alt.id}
                                        className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 border border-teal-200 px-2.5 py-0.5 text-xs font-medium text-teal-800"
                                    >
                                        {alt.name}
                                        <button
                                            type="button"
                                            onClick={() =>
                                                setSelectedAlternatives((prev) => prev.filter((x) => x.id !== alt.id))
                                            }
                                        >
                                            ×
                                        </button>
                                    </span>
                                ))}
                            </div>
                        )}
                    </div>

                    <div className="md:col-span-3 flex items-center justify-end gap-2 pt-2">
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
                            type="submit"
                            disabled={saving}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                        >
                            <Plus className="h-3.5 w-3.5" />
                            {saving ? 'Saving...' : editingId ? 'Update Master Medicine' : 'Add Master Medicine'}
                        </button>
                    </div>
                </FormSection>
            </form>

            <DataTable
                columns={columns}
                data={rows}
                search={{
                    value: search,
                    placeholder: 'Search medicine name, generic, manufacturer...',
                    onChange: (val) => {
                        setSearch(val);
                        applyFilters({ search: val, page: 1 });
                    },
                }}
                toolbarSlot={
                    <div className="flex flex-wrap items-center gap-2">
                        <select
                            value={categoryFilter}
                            onChange={(e) => {
                                setCategoryFilter(e.target.value);
                                applyFilters({ category_id: e.target.value, page: 1 });
                            }}
                            aria-label="Filter by category"
                            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
                        >
                            <option value="">All Categories</option>
                            {categories.map((c) => (
                                <option key={c.id} value={c.id}>
                                    {c.name}
                                </option>
                            ))}
                        </select>
                        <a
                            href="/admin/pharmacy-item/export?type=xlsx"
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                            <Download className="h-3.5 w-3.5" />
                            Export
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
                    icon: <Pill className="h-8 w-8" />,
                    title: 'No master medicines found',
                    description: 'Create a shared medicine record above.',
                }}
            />

            <ConfirmModal
                open={deleteId !== null}
                onOpenChange={(o) => !o && setDeleteId(null)}
                title="Delete Master Medicine"
                description="Delete this master medicine? Pharmacies carrying it will lose the catalog link."
                confirmLabel="Delete Medicine"
                onConfirm={async () => {
                    if (!deleteId) return;
                    try {
                        await axios.delete(`/admin/item/delete/${deleteId}`);
                        toast.success('Master medicine deleted');
                        router.reload();
                    } catch (err) {
                        toast.error('Delete failed', extractAxiosError(err, 'Unable to delete medicine.'));
                    }
                }}
            />
        </div>
    );
}

export default function MasterItems(props: MasterItemsProps) {
    return (
        <AdminShell
            title="Pharmacy Master Medicines"
            subtitle="Manage shared pharmacy catalog, generic names, Rx requirements, and therapeutic alternatives."
            actions={
                <div className="flex items-center gap-2">
                    <Link
                        href="/admin/pharmacy-item/store-items"
                        className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                        Store Overrides
                    </Link>
                    <Link
                        href="/admin/pharmacy-item/stock"
                        className="rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-800"
                    >
                        Low Stock Queue
                    </Link>
                </div>
            }
        >
            <Head title="Pharmacy Master Items" />
            <MasterItemsContent {...props} />
        </AdminShell>
    );
}
