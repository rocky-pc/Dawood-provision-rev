import { Head, router } from '@inertiajs/react';
import axios from 'axios';
import {
    AlertTriangle,
    Boxes,
    CheckCircle2,
    Download,
    Globe2,
    Layers,
    MapPin,
    Pencil,
    Plus,
    Trash2,
    X,
} from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { DataTable, type ColumnDef } from '@/components/ui/DataTable';
import { FormField, FormSection } from '@/components/ui/FormSection';
import { StatusToggle } from '@/components/ui/StatusToggle';
import { useToast } from '@/components/ui/ToastProvider';
import { AdminShell } from '@/layouts/AdminShell';
import type { ModuleSummary, Paginated } from '@/types';

interface ZoneModulePivot {
    id: number;
    module_name: string;
    module_type: string;
    pivot?: {
        maximum_cod_order_amount?: number | null;
        status?: boolean;
    };
}

interface ZoneReadinessInfo {
    ready: boolean;
    gaps: string[];
    complete_module_ids?: number[];
    incomplete_module_ids?: number[];
    missing_rule_modules?: string[];
    missing_eta_modules?: string[];
    message?: string | null;
}

interface ZoneRow {
    id: number;
    name: string;
    display_name?: string | null;
    coordinates?: unknown;
    geojson?: unknown;
    status: boolean;
    is_default?: boolean;
    cash_on_delivery?: boolean;
    digital_payment?: boolean;
    offline_payment?: boolean;
    stores_count?: number;
    deliverymen_count?: number;
    areas_count?: number;
    zip_codes_count?: number;
    modules?: ZoneModulePivot[];
    readiness?: ZoneReadinessInfo;
    readiness_gaps?: string[];
    is_ready?: boolean;
}

interface ZonesPageProps {
    zones: Paginated<ZoneRow>;
    modules: ModuleSummary[];
    readiness?: Record<number, ZoneReadinessInfo>;
    platformPayments?: {
        cash_on_delivery?: boolean;
        digital_payment?: boolean;
        offline_payment?: boolean;
    };
    filters?: {
        search?: string;
    };
}

const DEFAULT_SG_GEOJSON = JSON.stringify(
    {
        type: 'Polygon',
        coordinates: [
            [
                [103.845, 1.318],
                [103.892, 1.318],
                [103.892, 1.352],
                [103.845, 1.352],
                [103.845, 1.318],
            ],
        ],
    },
    null,
    2,
);

const GAP_LABELS: Record<string, string> = {
    module: 'No Module Connected',
    delivery_rule: 'Missing Delivery Rule',
    eta: 'Missing ETA Config',
    pairing: 'Rule/ETA Module Mismatch',
};

function extractAxiosError(err: unknown, fallback: string): string {
    if (axios.isAxiosError(err)) {
        const data = err.response?.data as
            | {
                  message?: string;
                  errors?: Record<string, string[]> | Array<{ message?: string }>;
              }
            | undefined;
        if (data?.errors) {
            if (Array.isArray(data.errors) && data.errors[0]?.message) {
                return data.errors[0].message;
            }
            if (!Array.isArray(data.errors)) {
                const firstKey = Object.keys(data.errors)[0];
                if (firstKey && Array.isArray(data.errors[firstKey]) && data.errors[firstKey][0]) {
                    return data.errors[firstKey][0];
                }
            }
        }
        if (data?.message) return data.message;
    }
    return err instanceof Error ? err.message : fallback;
}

function serializeCoordinates(raw: unknown): string {
    if (!raw) return DEFAULT_SG_GEOJSON;
    if (typeof raw === 'string') {
        try {
            return JSON.stringify(JSON.parse(raw), null, 2);
        } catch {
            return raw;
        }
    }
    try {
        return JSON.stringify(raw, null, 2);
    } catch {
        return DEFAULT_SG_GEOJSON;
    }
}

function parsePolygonRing(rawText: string): Array<[number, number]> {
    try {
        const parsed = JSON.parse(rawText) as {
            type?: string;
            geometry?: { type?: string; coordinates?: unknown };
            coordinates?: unknown;
        };
        const geom = parsed.type === 'Feature' && parsed.geometry ? parsed.geometry : parsed;
        if (geom.type === 'Polygon' && Array.isArray(geom.coordinates) && Array.isArray(geom.coordinates[0])) {
            return (geom.coordinates[0] as unknown[])
                .filter((pt): pt is [number, number] => Array.isArray(pt) && pt.length >= 2 && typeof pt[0] === 'number' && typeof pt[1] === 'number')
                .map(([lng, lat]) => [lng, lat]);
        }
        if (
            geom.type === 'MultiPolygon' &&
            Array.isArray(geom.coordinates) &&
            Array.isArray(geom.coordinates[0]) &&
            Array.isArray((geom.coordinates[0] as unknown[])[0])
        ) {
            return ((geom.coordinates[0] as unknown[])[0] as unknown[])
                .filter((pt): pt is [number, number] => Array.isArray(pt) && pt.length >= 2 && typeof pt[0] === 'number' && typeof pt[1] === 'number')
                .map(([lng, lat]) => [lng, lat]);
        }
        if (Array.isArray(parsed)) {
            return parsed
                .filter((pt): pt is [number, number] => Array.isArray(pt) && pt.length >= 2 && typeof pt[0] === 'number' && typeof pt[1] === 'number')
                .map(([lng, lat]) => [lng, lat]);
        }
    } catch {
        // invalid json
    }
    return [];
}

function PolygonPreview({ raw }: { raw: string }) {
    const ring = useMemo(() => parsePolygonRing(raw), [raw]);

    if (ring.length < 3) {
        return (
            <div className="flex h-44 items-center justify-center rounded-lg border border-dashed border-slate-300 bg-slate-50 text-xs text-slate-500">
                Enter valid GeoJSON Polygon with at least 3 vertices to preview shape
            </div>
        );
    }

    const lngs = ring.map((p) => p[0]);
    const lats = ring.map((p) => p[1]);
    const minLng = Math.min(...lngs);
    const maxLng = Math.max(...lngs);
    const minLat = Math.min(...lats);
    const maxLat = Math.max(...lats);
    const spanLng = Math.max(0.0001, maxLng - minLng);
    const spanLat = Math.max(0.0001, maxLat - minLat);

    const pointsAttr = ring
        .map(([lng, lat]) => {
            const x = 16 + ((lng - minLng) / spanLng) * 268;
            const y = 144 - ((lat - minLat) / spanLat) * 128;
            return `${x.toFixed(1)},${y.toFixed(1)}`;
        })
        .join(' ');

    return (
        <div className="rounded-lg border border-slate-200 bg-slate-900 p-3">
            <div className="mb-1.5 flex items-center justify-between text-[11px] text-slate-300">
                <span className="font-medium">GeoJSON Boundary Preview ({ring.length} vertices)</span>
                <span className="tabular-nums text-slate-400">
                    {minLat.toFixed(4)}°N–{maxLat.toFixed(4)}°N, {minLng.toFixed(4)}°E–{maxLng.toFixed(4)}°E
                </span>
            </div>
            <svg viewBox="0 0 300 160" className="h-36 w-full rounded bg-slate-950/60">
                <polygon points={pointsAttr} fill="rgba(15, 118, 110, 0.35)" stroke="#14b8a6" strokeWidth="2" />
                {ring.map(([lng, lat], idx) => {
                    const x = 16 + ((lng - minLng) / spanLng) * 268;
                    const y = 144 - ((lat - minLat) / spanLat) * 128;
                    return <circle key={idx} cx={x} cy={y} r="3" fill="#5eead4" />;
                })}
            </svg>
        </div>
    );
}

function ZonesContent({ zones, modules, readiness, platformPayments, filters }: ZonesPageProps) {
    const toast = useToast();
    const [search, setSearch] = useState(filters?.search ?? '');
    const [deleteId, setDeleteId] = useState<number | null>(null);

    // GeoJSON Editor Modal State
    const [editorOpen, setEditorOpen] = useState(false);
    const [editingZone, setEditingZone] = useState<ZoneRow | null>(null);
    const [zoneName, setZoneName] = useState('');
    const [displayName, setDisplayName] = useState('');
    const [coordinatesJson, setCoordinatesJson] = useState(DEFAULT_SG_GEOJSON);
    const [formErrors, setFormErrors] = useState<Record<string, string>>({});
    const [savingZone, setSavingZone] = useState(false);

    // Connect Module Modal State
    const [connectZone, setConnectZone] = useState<ZoneRow | null>(null);
    const [selectedModuleIds, setSelectedModuleIds] = useState<number[]>([]);
    const [codEnabled, setCodEnabled] = useState(true);
    const [digitalEnabled, setDigitalEnabled] = useState(true);
    const [offlineEnabled, setOfflineEnabled] = useState(false);
    const [maxCodStatus, setMaxCodStatus] = useState(false);
    const [codLimits, setCodLimits] = useState<Record<number, string>>({});
    const [savingConnect, setSavingConnect] = useState(false);

    const resolveReadiness = (row: ZoneRow): ZoneReadinessInfo => {
        const fromMap = readiness?.[row.id];
        if (fromMap) return fromMap;
        if (row.readiness) return row.readiness;
        const gaps = row.readiness_gaps ?? (row.modules && row.modules.length > 0 ? [] : ['module']);
        const ready = row.is_ready ?? gaps.length === 0;
        return { ready, gaps };
    };

    const openCreateModal = () => {
        setEditingZone(null);
        setZoneName('');
        setDisplayName('');
        setCoordinatesJson(DEFAULT_SG_GEOJSON);
        setFormErrors({});
        setEditorOpen(true);
    };

    const openEditModal = (row: ZoneRow) => {
        setEditingZone(row);
        setZoneName(row.name);
        setDisplayName(row.display_name ?? row.name);
        setCoordinatesJson(serializeCoordinates(row.geojson ?? row.coordinates));
        setFormErrors({});
        setEditorOpen(true);
    };

    const saveZone = async (e: FormEvent) => {
        e.preventDefault();
        const errors: Record<string, string> = {};
        if (!zoneName.trim()) errors.name = 'Zone name is required.';

        const ring = parsePolygonRing(coordinatesJson);
        if (ring.length < 3) {
            errors.coordinates = 'Provide a valid GeoJSON Polygon with at least 3 [lng, lat] coordinate pairs.';
        }

        if (Object.keys(errors).length > 0) {
            setFormErrors(errors);
            return;
        }

        setSavingZone(true);
        setFormErrors({});
        try {
            const payload = {
                name: zoneName.trim(),
                display_name: displayName.trim() || zoneName.trim(),
                coordinates: coordinatesJson,
            };
            if (editingZone) {
                await axios.post(`/admin/business-settings/zone/edit/${editingZone.id}`, payload);
                toast.success('Zone updated', `${zoneName} boundary saved.`);
            } else {
                await axios.post('/admin/business-settings/zone/store', payload);
                toast.success('Zone created', `${zoneName} created. Connect a module and pricing to activate.`);
            }
            setEditorOpen(false);
            router.reload();
        } catch (err) {
            const message = extractAxiosError(err, 'Failed to save zone.');
            toast.error('Zone save failed', message);
            setFormErrors({ coordinates: message });
        } finally {
            setSavingZone(false);
        }
    };

    const openConnectModal = (row: ZoneRow) => {
        setConnectZone(row);
        const currentIds = (row.modules ?? []).map((m) => m.id);
        setSelectedModuleIds(currentIds);
        setCodEnabled(row.cash_on_delivery ?? true);
        setDigitalEnabled(row.digital_payment ?? true);
        setOfflineEnabled(row.offline_payment ?? false);

        const limitsMap: Record<number, string> = {};
        let hasLimit = false;
        for (const m of row.modules ?? []) {
            const val = Number(m.pivot?.maximum_cod_order_amount ?? 0);
            if (val > 0) {
                hasLimit = true;
                limitsMap[m.id] = String(val);
            }
        }
        setMaxCodStatus(hasLimit);
        setCodLimits(limitsMap);
    };

    const toggleConnectModule = (moduleId: number) => {
        setSelectedModuleIds((prev) =>
            prev.includes(moduleId) ? prev.filter((id) => id !== moduleId) : [...prev, moduleId],
        );
    };

    const submitConnectModule = async (e: FormEvent) => {
        e.preventDefault();
        if (!connectZone) return;
        if (selectedModuleIds.length === 0) {
            toast.error('Validation error', 'Select at least one business module for this zone.');
            return;
        }
        if (!codEnabled && !digitalEnabled && !offlineEnabled) {
            toast.error('Validation error', 'Enable at least one payment method.');
            return;
        }

        const formattedLimits: Record<number, number> = {};
        if (maxCodStatus) {
            for (const mId of selectedModuleIds) {
                const n = Number(codLimits[mId] ?? 0);
                if (!Number.isFinite(n) || n <= 0) {
                    toast.error('COD limit required', 'Enter a positive Max COD Order Amount for each selected module.');
                    return;
                }
                formattedLimits[mId] = n;
            }
        }

        setSavingConnect(true);
        try {
            await axios.post(`/admin/business-settings/zone/connect-module/${connectZone.id}`, {
                module_id: selectedModuleIds,
                cash_on_delivery: codEnabled ? 1 : 0,
                digital_payment: digitalEnabled ? 1 : 0,
                offline_payment: offlineEnabled ? 1 : 0,
                max_cod_status: maxCodStatus ? 1 : 0,
                max_cod_order_amount: maxCodStatus ? formattedLimits : {},
            });
            toast.success('Modules connected', `Updated module & payment configuration for ${connectZone.name}.`);
            setConnectZone(null);
            router.reload();
        } catch (err) {
            toast.error('Failed to connect modules', extractAxiosError(err, 'Unable to update zone modules.'));
        } finally {
            setSavingConnect(false);
        }
    };

    const handleToggleStatus = async (row: ZoneRow, next: boolean) => {
        try {
            await axios.post(`/admin/business-settings/zone/status/${row.id}`, {
                status: next ? 1 : 0,
            });
            toast.success('Zone status updated', `${row.name} is now ${next ? 'Active' : 'Inactive'}.`);
            router.reload();
        } catch (err) {
            const msg = extractAxiosError(err, 'Zone Z3 readiness check failed. Ensure module, delivery rule, and ETA are configured.');
            throw new Error(msg);
        }
    };

    const columns: ColumnDef<ZoneRow>[] = [
        {
            id: 'name',
            header: 'Singapore Zone',
            accessor: (r) => (
                <div>
                    <div className="flex items-center gap-2">
                        <span className="font-semibold text-slate-900">{r.name}</span>
                        {r.is_default && (
                            <span className="rounded-full bg-teal-50 px-2 py-0.5 text-[10px] font-semibold text-teal-800 ring-1 ring-teal-600/20">
                                Default
                            </span>
                        )}
                    </div>
                    {r.display_name && r.display_name !== r.name && (
                        <p className="text-xs text-slate-500">Display: {r.display_name}</p>
                    )}
                    <p className="mt-0.5 text-[11px] text-slate-400 tabular-nums">
                        {r.areas_count ?? 0} areas · {r.zip_codes_count ?? 0} postal codes · {r.stores_count ?? 0} stores · {r.deliverymen_count ?? 0} riders
                    </p>
                </div>
            ),
        },
        {
            id: 'modules',
            header: 'Connected Modules',
            accessor: (r) =>
                r.modules && r.modules.length > 0 ? (
                    <div className="flex flex-wrap gap-1">
                        {r.modules.map((m) => (
                            <span
                                key={m.id}
                                className="inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700"
                            >
                                {m.module_name}
                            </span>
                        ))}
                    </div>
                ) : (
                    <span className="text-xs italic text-slate-400">No modules linked</span>
                ),
        },
        {
            id: 'readiness',
            header: 'Z3 Readiness',
            accessor: (r) => {
                const info = resolveReadiness(r);
                if (info.ready) {
                    return (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-800 ring-1 ring-inset ring-emerald-600/20">
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                            Ready
                        </span>
                    );
                }
                return (
                    <div className="flex flex-wrap gap-1">
                        {info.gaps.map((gap) => (
                            <span
                                key={gap}
                                className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-medium text-amber-800 ring-1 ring-inset ring-amber-600/20"
                            >
                                <AlertTriangle className="h-3 w-3 text-amber-600" />
                                {GAP_LABELS[gap] ?? gap}
                            </span>
                        ))}
                    </div>
                );
            },
        },
        {
            id: 'payments',
            header: 'Payments',
            accessor: (r) => (
                <div className="flex flex-wrap gap-1 text-[11px]">
                    {r.cash_on_delivery && <span className="rounded bg-slate-100 px-1.5 py-0.5 text-slate-700">COD</span>}
                    {r.digital_payment && <span className="rounded bg-sky-50 px-1.5 py-0.5 text-sky-700">Digital</span>}
                    {r.offline_payment && <span className="rounded bg-violet-50 px-1.5 py-0.5 text-violet-700">Offline</span>}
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
                    label={`Toggle status for ${r.name}`}
                    onToggle={(next) => handleToggleStatus(r, next)}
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
                        onClick={() => openConnectModal(r)}
                        className="inline-flex items-center gap-1 rounded-lg border border-teal-200 bg-teal-50 px-2.5 py-1.5 text-xs font-medium text-teal-800 hover:bg-teal-100"
                    >
                        <Boxes className="h-3.5 w-3.5" />
                        Connect Module
                    </button>
                    <button
                        type="button"
                        onClick={() => openEditModal(r)}
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                        title="Edit Zone & GeoJSON Polygon"
                    >
                        <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                        type="button"
                        disabled={Boolean(r.is_default)}
                        onClick={() => setDeleteId(r.id)}
                        className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50 disabled:opacity-40"
                        title={r.is_default ? 'Default zone cannot be deleted' : 'Delete Zone'}
                    >
                        <Trash2 className="h-3.5 w-3.5" />
                    </button>
                </div>
            ),
        },
    ];

    return (
        <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-teal-50 text-teal-700">
                        <Globe2 className="h-5 w-5" />
                    </div>
                    <div>
                        <p className="text-sm font-semibold text-slate-900">Z3 Zone Activation Gate</p>
                        <p className="text-xs text-slate-500">
                            A zone can only be activated when at least one connected module has both an active Delivery Rule and an active ETA Configuration.
                        </p>
                    </div>
                </div>
                <div className="flex items-center gap-2">
                    <a
                        href="/admin/business-settings/zone/export/xlsx"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                        <Download className="h-3.5 w-3.5" />
                        Export XLSX
                    </a>
                    <button
                        type="button"
                        onClick={openCreateModal}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-800"
                    >
                        <Plus className="h-4 w-4" />
                        New Zone & Polygon
                    </button>
                </div>
            </div>

            <DataTable
                columns={columns}
                data={zones.data}
                search={{
                    value: search,
                    placeholder: 'Search Singapore zone name...',
                    onChange: (val) => {
                        setSearch(val);
                        router.get('/admin/business-settings/zone', { search: val }, { preserveState: true, replace: true });
                    },
                }}
                pagination={{
                    currentPage: zones.current_page,
                    perPage: zones.per_page,
                    total: zones.total,
                    lastPage: zones.last_page,
                    onPageChange: (p) => router.get('/admin/business-settings/zone', { page: p, search }, { preserveState: true }),
                }}
                emptyState={{
                    icon: <MapPin className="h-8 w-8" />,
                    title: 'No zones configured',
                    description: 'Create a Singapore coverage zone with a GeoJSON polygon boundary.',
                }}
            />

            {/* GeoJSON Polygon Editor Modal */}
            {editorOpen && (
                <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
                    <div className="w-full max-w-2xl rounded-xl border border-slate-200 bg-white shadow-xl overflow-hidden max-h-[92vh] flex flex-col">
                        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
                            <div>
                                <h2 className="text-base font-semibold text-slate-900">
                                    {editingZone ? `Edit Zone: ${editingZone.name}` : 'Create Singapore Coverage Zone'}
                                </h2>
                                <p className="text-xs text-slate-500">Define zone display metadata and GeoJSON polygon coordinates.</p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setEditorOpen(false)}
                                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        </div>

                        <form onSubmit={saveZone} className="overflow-y-auto p-5 space-y-4">
                            <FormSection title="Zone Details" columns={2}>
                                <FormField name="zone_name" label="Zone Name" required error={formErrors.name}>
                                    <input
                                        id="zone_name"
                                        type="text"
                                        value={zoneName}
                                        onChange={(e) => setZoneName(e.target.value)}
                                        placeholder="e.g. Potong Pasir & Central SG"
                                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                                    />
                                </FormField>
                                <FormField name="display_name" label="Customer Display Name">
                                    <input
                                        id="display_name"
                                        type="text"
                                        value={displayName}
                                        onChange={(e) => setDisplayName(e.target.value)}
                                        placeholder="e.g. Central Singapore"
                                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                                    />
                                </FormField>
                            </FormSection>

                            <FormSection title="GeoJSON Polygon Coordinates" columns={1}>
                                <PolygonPreview raw={coordinatesJson} />
                                <FormField
                                    name="coordinates"
                                    label="GeoJSON Polygon / MultiPolygon"
                                    required
                                    error={formErrors.coordinates}
                                    hint="Coordinates follow GeoJSON [longitude, latitude] order. Ring must close on its starting vertex."
                                >
                                    <textarea
                                        id="coordinates"
                                        rows={8}
                                        value={coordinatesJson}
                                        onChange={(e) => setCoordinatesJson(e.target.value)}
                                        className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-xs focus:border-teal-700 focus:bg-white focus:outline-none"
                                    />
                                </FormField>
                                <div className="flex flex-wrap gap-2">
                                    <button
                                        type="button"
                                        onClick={() => setCoordinatesJson(DEFAULT_SG_GEOJSON)}
                                        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                                    >
                                        Load Potong Pasir (350137) Sample Polygon
                                    </button>
                                </div>
                            </FormSection>

                            <div className="flex items-center justify-end gap-2 pt-2">
                                <button
                                    type="button"
                                    onClick={() => setEditorOpen(false)}
                                    className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={savingZone}
                                    className="rounded-lg bg-teal-700 px-5 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                                >
                                    {savingZone ? 'Saving...' : editingZone ? 'Save Zone' : 'Create Zone'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Connect Module Modal */}
            {connectZone && (
                <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
                    <div className="w-full max-w-xl rounded-xl border border-slate-200 bg-white shadow-xl overflow-hidden max-h-[92vh] flex flex-col">
                        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
                            <div className="flex items-center gap-2.5">
                                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-teal-50 text-teal-700">
                                    <Layers className="h-4 w-4" />
                                </div>
                                <div>
                                    <h2 className="text-base font-semibold text-slate-900">Connect Modules — {connectZone.name}</h2>
                                    <p className="text-xs text-slate-500">Select modules served in this zone and configure payment & COD caps.</p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setConnectZone(null)}
                                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        </div>

                        <form onSubmit={submitConnectModule} className="overflow-y-auto p-5 space-y-5">
                            <div>
                                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
                                    Allowed Payment Methods
                                </p>
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                                    {(platformPayments?.cash_on_delivery ?? true) && (
                                        <label className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 cursor-pointer">
                                            <input
                                                type="checkbox"
                                                checked={codEnabled}
                                                onChange={(e) => setCodEnabled(e.target.checked)}
                                                className="rounded border-slate-300 text-teal-700 focus:ring-teal-700"
                                            />
                                            Cash on Delivery
                                        </label>
                                    )}
                                    {(platformPayments?.digital_payment ?? true) && (
                                        <label className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 cursor-pointer">
                                            <input
                                                type="checkbox"
                                                checked={digitalEnabled}
                                                onChange={(e) => setDigitalEnabled(e.target.checked)}
                                                className="rounded border-slate-300 text-teal-700 focus:ring-teal-700"
                                            />
                                            Digital Payment
                                        </label>
                                    )}
                                    {(platformPayments?.offline_payment ?? true) && (
                                        <label className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 cursor-pointer">
                                            <input
                                                type="checkbox"
                                                checked={offlineEnabled}
                                                onChange={(e) => setOfflineEnabled(e.target.checked)}
                                                className="rounded border-slate-300 text-teal-700 focus:ring-teal-700"
                                            />
                                            Offline Payment
                                        </label>
                                    )}
                                </div>
                            </div>

                            <div>
                                <div className="flex items-center justify-between mb-2">
                                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                                        Business Modules ({selectedModuleIds.length} selected)
                                    </p>
                                    <label className="flex items-center gap-1.5 text-xs font-medium text-slate-700 cursor-pointer">
                                        <input
                                            type="checkbox"
                                            checked={maxCodStatus}
                                            onChange={(e) => setMaxCodStatus(e.target.checked)}
                                            className="rounded border-slate-300 text-teal-700 focus:ring-teal-700"
                                        />
                                        Enforce Max COD Cap (S$)
                                    </label>
                                </div>
                                <div className="space-y-2">
                                    {modules.map((mod) => {
                                        const checked = selectedModuleIds.includes(mod.id);
                                        return (
                                            <div
                                                key={mod.id}
                                                className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border px-3 py-2.5 ${
                                                    checked ? 'border-teal-300 bg-teal-50/40' : 'border-slate-200 bg-white'
                                                }`}
                                            >
                                                <label className="flex items-center gap-2.5 text-sm font-medium text-slate-800 cursor-pointer">
                                                    <input
                                                        type="checkbox"
                                                        checked={checked}
                                                        onChange={() => toggleConnectModule(mod.id)}
                                                        className="rounded border-slate-300 text-teal-700 focus:ring-teal-700"
                                                    />
                                                    <span>{mod.module_name}</span>
                                                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] uppercase text-slate-500">
                                                        {mod.module_type}
                                                    </span>
                                                </label>
                                                {checked && maxCodStatus && (
                                                    <div className="flex items-center gap-1.5">
                                                        <span className="text-xs text-slate-500">Max COD (S$):</span>
                                                        <input
                                                            type="number"
                                                            min="0.01"
                                                            step="0.01"
                                                            value={codLimits[mod.id] ?? ''}
                                                            onChange={(e) =>
                                                                setCodLimits((prev) => ({ ...prev, [mod.id]: e.target.value }))
                                                            }
                                                            placeholder="250.00"
                                                            className="w-28 rounded-lg border border-slate-300 px-2.5 py-1 text-xs tabular-nums focus:border-teal-700 focus:outline-none"
                                                        />
                                                    </div>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>

                            <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
                                <button
                                    type="button"
                                    onClick={() => setConnectZone(null)}
                                    className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={savingConnect}
                                    className="rounded-lg bg-teal-700 px-5 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                                >
                                    {savingConnect ? 'Saving...' : 'Save Module Connections'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            <ConfirmModal
                open={deleteId !== null}
                onOpenChange={(o) => !o && setDeleteId(null)}
                title="Delete Singapore Zone"
                description="Deleting a zone is blocked if it is default or still has stores, riders, or running orders."
                confirmLabel="Delete Zone"
                onConfirm={async () => {
                    if (deleteId) {
                        router.delete(`/admin/business-settings/zone/delete/${deleteId}`);
                    }
                }}
            />
        </div>
    );
}

export default function Zones(props: ZonesPageProps) {
    return (
        <AdminShell
            title="Singapore Zones & Polygons"
            subtitle="Manage GeoJSON delivery boundaries, Z3 activation readiness, and module connections."
        >
            <Head title="Zones & Polygons" />
            <ZonesContent {...props} />
        </AdminShell>
    );
}
