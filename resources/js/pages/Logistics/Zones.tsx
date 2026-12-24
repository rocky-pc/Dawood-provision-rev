import { Head, router } from '@inertiajs/react';
import axios from 'axios';
import {
    AlertTriangle,
    Boxes,
    CheckCircle2,
    ChevronDown,
    Code2,
    Download,
    Hand,
    Info,
    Layers,
    Lightbulb,
    Map as MapIcon,
    MapPin,
    Pencil,
    Pentagon,
    RotateCcw,
    Search,
    Trash2,
    X,
} from 'lucide-react';
import { useMemo, useRef, useState, type FormEvent } from 'react';
import {
    ZonePolygonMap,
    type ExistingZoneOverlay,
    type LatLngPoint,
} from '@/components/settings/ZonePolygonMap';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { DataTable, type ColumnDef } from '@/components/ui/DataTable';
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
    created_at?: string | null;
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
    mapConfig?: {
        map_api_key?: string;
        map_id?: string;
        default_lat?: number;
        default_lng?: number;
    };
    existingZonePolygons?: ExistingZoneOverlay[];
}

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

function parseGeoJsonToLatLng(raw: unknown): LatLngPoint[] {
    let parsed: unknown = raw;
    if (typeof raw === 'string') {
        try {
            parsed = JSON.parse(raw);
        } catch {
            return [];
        }
    }
    if (!parsed || typeof parsed !== 'object') return [];

    const obj = parsed as {
        type?: string;
        geometry?: { type?: string; coordinates?: unknown };
        coordinates?: unknown;
    };
    const geom = obj.type === 'Feature' && obj.geometry ? obj.geometry : obj;

    let ring: unknown[] = [];
    if (geom.type === 'Polygon' && Array.isArray(geom.coordinates) && Array.isArray(geom.coordinates[0])) {
        ring = geom.coordinates[0] as unknown[];
    } else if (
        geom.type === 'MultiPolygon' &&
        Array.isArray(geom.coordinates) &&
        Array.isArray(geom.coordinates[0]) &&
        Array.isArray((geom.coordinates[0] as unknown[])[0])
    ) {
        ring = (geom.coordinates[0] as unknown[])[0] as unknown[];
    } else if (Array.isArray(parsed)) {
        ring = parsed as unknown[];
    }

    const pts = ring
        .filter((pt): pt is [number, number] => Array.isArray(pt) && pt.length >= 2 && typeof pt[0] === 'number' && typeof pt[1] === 'number')
        .map(([lng, lat]) => ({ lat, lng }));

    if (pts.length >= 4) {
        const first = pts[0];
        const last = pts[pts.length - 1];
        if (Math.abs(first.lat - last.lat) < 1e-6 && Math.abs(first.lng - last.lng) < 1e-6) {
            return pts.slice(0, -1);
        }
    }

    return pts;
}

function pointsToGeoJsonString(points: LatLngPoint[]): string {
    if (points.length < 3) return '';
    const ring = points.map((p) => [Number(p.lng.toFixed(6)), Number(p.lat.toFixed(6))]);
    ring.push([Number(points[0].lng.toFixed(6)), Number(points[0].lat.toFixed(6))]);
    return JSON.stringify({
        type: 'Polygon',
        coordinates: [ring],
    });
}

function formatDateBadge(iso?: string | null): string {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

function ZonesContent({
    zones,
    modules,
    readiness,
    platformPayments,
    filters,
    mapConfig,
    existingZonePolygons = [],
}: ZonesPageProps) {
    const toast = useToast();
    const formCardRef = useRef<HTMLDivElement>(null);

    const [search, setSearch] = useState(filters?.search ?? '');
    const [deleteId, setDeleteId] = useState<number | null>(null);
    const [exportMenuOpen, setExportMenuOpen] = useState(false);
    const [demoModalOpen, setDemoModalOpen] = useState(false);
    const [showRawGeoJson, setShowRawGeoJson] = useState(false);

    // Inline Add / Edit Zone State (matching Adminv4.3 Zone Setup)
    const [langTab, setLangTab] = useState<'default' | 'en'>('default');
    const [editingZone, setEditingZone] = useState<ZoneRow | null>(null);
    const [zoneName, setZoneName] = useState('');
    const [displayName, setDisplayName] = useState('');
    const [drawnPoints, setDrawnPoints] = useState<LatLngPoint[]>([]);
    const [polygonClosed, setPolygonClosed] = useState(false);
    const [rawGeoJsonDraft, setRawGeoJsonDraft] = useState('');
    const [focusSequence, setFocusSequence] = useState(0);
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

    const derivedExistingZones = useMemo<ExistingZoneOverlay[]>(() => {
        if (existingZonePolygons.length > 0) return existingZonePolygons;
        return zones.data.map((z) => ({
            id: z.id,
            name: z.name,
            points: parseGeoJsonToLatLng(z.geojson ?? z.coordinates),
        }));
    }, [existingZonePolygons, zones.data]);

    const resolveReadiness = (row: ZoneRow): ZoneReadinessInfo => {
        const fromMap = readiness?.[row.id];
        if (fromMap) return fromMap;
        if (row.readiness) return row.readiness;
        const gaps = row.readiness_gaps ?? (row.modules && row.modules.length > 0 ? [] : ['module']);
        const ready = row.is_ready ?? gaps.length === 0;
        return { ready, gaps };
    };

    const handlePolygonChange = (nextPts: LatLngPoint[], nextClosed: boolean) => {
        setDrawnPoints(nextPts);
        setPolygonClosed(nextClosed);
        setRawGeoJsonDraft(nextClosed && nextPts.length >= 3 ? pointsToGeoJsonString(nextPts) : '');
        if (nextClosed && nextPts.length >= 3) {
            setFormErrors((prev) => {
                const copy = { ...prev };
                delete copy.coordinates;
                return copy;
            });
        }
    };

    const applyRawGeoJson = () => {
        const pts = parseGeoJsonToLatLng(rawGeoJsonDraft);
        if (pts.length < 3) {
            toast.error('Invalid GeoJSON', 'Provide a Polygon with at least 3 [lng, lat] vertices.');
            return;
        }
        setDrawnPoints(pts);
        setPolygonClosed(true);
        setFocusSequence((n) => n + 1);
        toast.success('Boundary loaded', `${pts.length} vertices plotted on the map.`);
    };

    const resetZoneForm = () => {
        setEditingZone(null);
        setZoneName('');
        setDisplayName('');
        setDrawnPoints([]);
        setPolygonClosed(false);
        setRawGeoJsonDraft('');
        setFormErrors({});
    };

    const loadZoneForEdit = (row: ZoneRow) => {
        const pts = parseGeoJsonToLatLng(row.geojson ?? row.coordinates);
        setEditingZone(row);
        setZoneName(row.name);
        setDisplayName(row.display_name ?? row.name);
        setDrawnPoints(pts);
        setPolygonClosed(pts.length >= 3);
        setRawGeoJsonDraft(pts.length >= 3 ? pointsToGeoJsonString(pts) : '');
        setFormErrors({});
        setFocusSequence((n) => n + 1);
        formCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };

    const saveZone = async (e: FormEvent) => {
        e.preventDefault();
        const errors: Record<string, string> = {};
        if (!zoneName.trim()) {
            errors.name = 'Business zone name is required.';
        }
        if (!polygonClosed || drawnPoints.length < 3) {
            errors.coordinates =
                drawnPoints.length >= 3
                    ? 'Connect the last dot to the green first dot (or click Close Shape) before saving.'
                    : 'Click at least 3 points on the map and close the polygon boundary.';
            toast.warning('Close Polygon First', errors.coordinates);
        }

        if (Object.keys(errors).length > 0) {
            setFormErrors(errors);
            return;
        }

        const geoJsonString = pointsToGeoJsonString(drawnPoints);

        setSavingZone(true);
        setFormErrors({});
        try {
            const payload = {
                name: zoneName.trim(),
                display_name: displayName.trim() || zoneName.trim(),
                coordinates: geoJsonString,
            };
            if (editingZone) {
                await axios.post(`/admin/business-settings/zone/edit/${editingZone.id}`, payload);
                toast.success('Zone updated', `${zoneName} boundary updated.`);
            } else {
                await axios.post('/admin/business-settings/zone/store', payload);
                toast.success('Zone created', `${zoneName} created. Connect a module to make it live.`);
            }
            resetZoneForm();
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
            header: 'Business Zone Name',
            accessor: (r) => {
                const readinessInfo = resolveReadiness(r);
                return (
                    <div>
                        <div className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold text-[#334257]">{r.name}</span>
                            {r.is_default && (
                                <span className="rounded-full border border-[#a8d8db] bg-[#e3f1f2] px-2.5 py-0.5 text-[10px] font-semibold text-[#107980]">
                                    Default
                                </span>
                            )}
                            {!readinessInfo.ready && (
                                <span
                                    title={readinessInfo.gaps.map((g) => GAP_LABELS[g] ?? g).join(', ')}
                                    className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-medium text-amber-800 ring-1 ring-amber-600/20"
                                >
                                    <AlertTriangle className="h-3 w-3 text-amber-600" />
                                    {GAP_LABELS[readinessInfo.gaps[0] ?? ''] ?? 'Setup incomplete'}
                                </span>
                            )}
                        </div>
                        {r.display_name && (
                            <p className="mt-0.5 text-xs text-[#7a879b]">{r.display_name}</p>
                        )}
                    </div>
                );
            },
        },
        {
            id: 'modules',
            header: 'Modules',
            accessor: (r) =>
                r.modules && r.modules.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                        {r.modules.map((m) => (
                            <span
                                key={m.id}
                                className="inline-flex items-center rounded-[5px] bg-[#f1f4f8] px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-[#4f5a54]"
                            >
                                {m.module_name}
                            </span>
                        ))}
                    </div>
                ) : (
                    <button
                        type="button"
                        onClick={() => openConnectModal(r)}
                        className="text-xs font-medium text-[#107980] hover:underline"
                    >
                        + Connect module
                    </button>
                ),
        },
        {
            id: 'stores_count',
            header: 'Vendors',
            align: 'center',
            accessor: (r) => (
                <span className="inline-flex min-w-[44px] items-center justify-center rounded-full border border-[#bce4e6] bg-[#e3f1f2]/70 px-3 py-0.5 text-xs font-semibold text-[#107980] tabular-nums">
                    {r.stores_count ?? 0}
                </span>
            ),
        },
        {
            id: 'deliverymen_count',
            header: 'Deliverymen',
            align: 'center',
            accessor: (r) => (
                <span className="inline-flex min-w-[44px] items-center justify-center rounded-full border border-emerald-200 bg-emerald-50 px-3 py-0.5 text-xs font-semibold text-emerald-700 tabular-nums">
                    {r.deliverymen_count ?? 0}
                </span>
            ),
        },
        {
            id: 'created_at',
            header: 'Created At',
            accessor: (r) => (
                <span className="text-xs font-medium text-[#4f5a54] tabular-nums">
                    {formatDateBadge(r.created_at)}
                </span>
            ),
        },
        {
            id: 'status',
            header: 'Status',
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
            header: 'Action',
            align: 'right',
            accessor: (r) => (
                <div className="inline-flex items-center gap-1.5">
                    <button
                        type="button"
                        onClick={() => openConnectModal(r)}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-[7px] border border-[#dce3ea] bg-white text-[#4f5a54] hover:border-[#107980] hover:text-[#107980]"
                        title="Connect business modules & payment methods"
                    >
                        <Boxes className="h-3.5 w-3.5" />
                    </button>
                    <button
                        type="button"
                        onClick={() => loadZoneForEdit(r)}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-[7px] border border-[#dce3ea] bg-white text-[#4f5a54] hover:border-[#107980] hover:text-[#107980]"
                        title="Edit Zone & Redraw Polygon on Map"
                    >
                        <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                        type="button"
                        disabled={Boolean(r.is_default)}
                        onClick={() => setDeleteId(r.id)}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-[7px] border border-[#dce3ea] bg-white text-rose-600 hover:border-rose-300 hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-40"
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
            {/* Admin Info Callout Banner (exact Adminv4.3 match) */}
            <div className="flex items-start gap-2.5 rounded-[10px] border border-[#f5e3b3] bg-[#fff8e6] px-4 py-3 text-[13px] text-[#5e512e]">
                <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-[#107980]" />
                <span>
                    A new zone stays invisible to customers until a module is connected to it. Use the connect module
                    action on the zone&apos;s row to choose what it sells and deliver its first order.
                </span>
            </div>

            {/* Inline Add New Zone / Edit Zone Card with Google Maps Polygon Drawing */}
            <div ref={formCardRef} className="rounded-[12px] border border-[#eaeeec] bg-white shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#eaeeec] px-5 py-4">
                    <div className="flex items-center gap-3">
                        <div className="grid h-10 w-10 place-items-center rounded-[10px] bg-[#e3f1f2] text-[#107980]">
                            <MapIcon className="h-5 w-5" />
                        </div>
                        <div>
                            <h2 className="text-[15px] font-semibold text-[#334257]">
                                {editingZone ? `Edit Zone — ${editingZone.name}` : 'Add New Zone'}
                            </h2>
                            <p className="text-xs text-[#7a879b]">
                                Name the zone, then draw its boundary on the map.
                            </p>
                        </div>
                    </div>

                    <button
                        type="button"
                        onClick={() => setDemoModalOpen(true)}
                        className="inline-flex items-center gap-1.5 rounded-full border border-[#bce4e6] bg-[#e3f1f2]/55 px-3.5 py-1.5 text-xs font-semibold text-[#107980] hover:bg-[#e3f1f2]"
                    >
                        View Demo
                        <Info className="h-3.5 w-3.5" />
                    </button>
                </div>

                <form onSubmit={saveZone}>
                    <div className="grid grid-cols-1 gap-6 p-5 lg:grid-cols-12">
                        {/* Left Column: Language Tabs & Zone Names */}
                        <div className="space-y-4 lg:col-span-5">
                            <div className="flex items-center gap-5 border-b border-[#eaeeec]">
                                <button
                                    type="button"
                                    onClick={() => setLangTab('default')}
                                    className={`border-b-2 pb-2 text-xs font-semibold transition ${
                                        langTab === 'default'
                                            ? 'border-[#107980] text-[#107980]'
                                            : 'border-transparent text-[#7a879b] hover:text-[#334257]'
                                    }`}
                                >
                                    Default
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setLangTab('en')}
                                    className={`inline-flex items-center gap-1.5 border-b-2 pb-2 text-xs font-semibold transition ${
                                        langTab === 'en'
                                            ? 'border-[#107980] text-[#107980]'
                                            : 'border-transparent text-[#7a879b] hover:text-[#334257]'
                                    }`}
                                >
                                    English
                                    <span className="rounded bg-[#f1f4f8] px-1.5 py-0.5 text-[10px] font-bold text-[#7a879b]">
                                        EN
                                    </span>
                                </button>
                            </div>

                            <div>
                                <label
                                    htmlFor="zone_name"
                                    className="mb-1.5 block text-[13px] font-medium text-[#334257]"
                                >
                                    Business zone name ({langTab === 'default' ? 'Default' : 'EN'}){' '}
                                    <span className="text-[#e5484d]">*</span>
                                </label>
                                <input
                                    id="zone_name"
                                    type="text"
                                    value={zoneName}
                                    onChange={(e) => setZoneName(e.target.value)}
                                    placeholder="Write a new business zone name"
                                    maxLength={191}
                                    className="w-full rounded-[8px] border border-[#dce3ea] px-3.5 py-2.5 text-sm text-[#334257] placeholder:text-[#98a6b3] focus:border-[#107980] focus:outline-none"
                                />
                                {formErrors.name && (
                                    <p className="mt-1 text-xs text-[#e5484d]">{formErrors.name}</p>
                                )}
                            </div>

                            <div>
                                <label
                                    htmlFor="display_name"
                                    className="mb-1.5 block text-[13px] font-medium text-[#334257]"
                                >
                                    Display name ({langTab === 'default' ? 'Default' : 'EN'}){' '}
                                    <span className="text-[#e5484d]">*</span>
                                </label>
                                <input
                                    id="display_name"
                                    type="text"
                                    value={displayName}
                                    onChange={(e) => setDisplayName(e.target.value)}
                                    placeholder="Write a new display zone name"
                                    maxLength={191}
                                    className="w-full rounded-[8px] border border-[#dce3ea] px-3.5 py-2.5 text-sm text-[#334257] placeholder:text-[#98a6b3] focus:border-[#107980] focus:outline-none"
                                />
                            </div>

                            {/* Optional Collapsible Raw GeoJSON Drawer for Inspection / Paste */}
                            <div className="pt-1">
                                <button
                                    type="button"
                                    onClick={() => setShowRawGeoJson((v) => !v)}
                                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#7a879b] hover:text-[#107980]"
                                >
                                    <Code2 className="h-3.5 w-3.5" />
                                    {showRawGeoJson ? 'Hide GeoJSON Coordinates' : 'Paste / View GeoJSON Coordinates'}
                                </button>
                                {showRawGeoJson && (
                                    <div className="mt-2 space-y-2 rounded-[8px] border border-[#dce3ea] bg-[#f7f9fb] p-3">
                                        <textarea
                                            id="coordinates"
                                            rows={4}
                                            value={rawGeoJsonDraft}
                                            onChange={(e) => setRawGeoJsonDraft(e.target.value)}
                                            placeholder='{"type":"Polygon","coordinates":[[[103.845,1.318],...]]}'
                                            className="w-full rounded-[6px] border border-[#dce3ea] bg-white px-2.5 py-1.5 font-mono text-[11px] text-[#334257] focus:border-[#107980] focus:outline-none"
                                        />
                                        <div className="flex justify-end">
                                            <button
                                                type="button"
                                                onClick={applyRawGeoJson}
                                                className="rounded-[6px] bg-[#107980] px-3 py-1 text-[11px] font-semibold text-white hover:bg-[#006161]"
                                            >
                                                Plot GeoJSON on Map
                                            </button>
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Right Column: Interactive Google Map Polygon Drawer */}
                        <div className="lg:col-span-7">
                            <div className="mb-1.5">
                                <span className="block text-[13px] font-medium text-[#334257]">
                                    Select Area <span className="text-[#e5484d]">*</span>
                                </span>
                                <p className="text-xs text-[#7a879b]">
                                    To select an area click on map and connect the dots together
                                </p>
                            </div>

                            <ZonePolygonMap
                                points={drawnPoints}
                                closed={polygonClosed}
                                onPolygonChange={handlePolygonChange}
                                mapApiKey={mapConfig?.map_api_key ?? ''}
                                defaultLat={mapConfig?.default_lat ?? 1.3318}
                                defaultLng={mapConfig?.default_lng ?? 103.8673}
                                existingZones={derivedExistingZones}
                                editingZoneId={editingZone?.id ?? null}
                                focusSequence={focusSequence}
                            />

                            {formErrors.coordinates && (
                                <p className="mt-1.5 text-xs text-[#e5484d]">{formErrors.coordinates}</p>
                            )}
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-[#eaeeec] bg-[#fafcfc] px-5 py-3.5 rounded-b-[12px]">
                        {editingZone && (
                            <button
                                type="button"
                                onClick={resetZoneForm}
                                className="inline-flex h-[38px] items-center justify-center rounded-[8px] border border-[#dce3ea] bg-white px-4 text-xs font-semibold text-[#334257] hover:bg-[#f7f9fb]"
                            >
                                Cancel Edit
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={resetZoneForm}
                            className="inline-flex h-[38px] min-w-[110px] items-center justify-center gap-1.5 rounded-[8px] bg-[#f1f4f8] px-4 text-xs font-semibold text-[#334257] hover:bg-[#e4eaee]"
                        >
                            <RotateCcw className="h-3.5 w-3.5" />
                            Reset
                        </button>
                        <button
                            type="submit"
                            disabled={savingZone}
                            className="inline-flex h-[38px] min-w-[120px] items-center justify-center gap-1.5 rounded-[8px] bg-[#107980] px-5 text-xs font-semibold text-white hover:bg-[#006161] disabled:opacity-50"
                        >
                            <CheckCircle2 className="h-4 w-4" />
                            {savingZone ? 'Saving...' : editingZone ? 'Update Zone' : 'Submit'}
                        </button>
                    </div>
                </form>
            </div>

            {/* Zone List Table Card */}
            <div className="rounded-[12px] border border-[#eaeeec] bg-white shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#eaeeec] px-5 py-4">
                    <div className="flex items-center gap-2">
                        <h3 className="text-[15px] font-semibold text-[#334257]">Zone List</h3>
                        <span className="rounded-full bg-[#f1f4f8] px-2.5 py-0.5 text-xs font-semibold text-[#334257] tabular-nums">
                            {zones.total}
                        </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5">
                        <form
                            onSubmit={(e) => {
                                e.preventDefault();
                                router.get(
                                    '/admin/business-settings/zone',
                                    { search },
                                    { preserveState: true, replace: true },
                                );
                            }}
                            className="flex items-center overflow-hidden rounded-[8px] border border-[#dce3ea] bg-white"
                        >
                            <input
                                type="search"
                                value={search}
                                onChange={(e) => {
                                    const val = e.target.value;
                                    setSearch(val);
                                    if (val === '') {
                                        router.get(
                                            '/admin/business-settings/zone',
                                            {},
                                            { preserveState: true, replace: true },
                                        );
                                    }
                                }}
                                placeholder="Search business zone"
                                className="h-[36px] w-48 border-0 px-3 text-xs text-[#334257] placeholder:text-[#98a6b3] focus:outline-none sm:w-56"
                            />
                            <button
                                type="submit"
                                className="grid h-[36px] w-[38px] place-items-center bg-[#107980] text-white hover:bg-[#006161]"
                                aria-label="Search zones"
                            >
                                <Search className="h-3.5 w-3.5" />
                            </button>
                        </form>

                        <div className="relative">
                            <button
                                type="button"
                                onClick={() => setExportMenuOpen((v) => !v)}
                                className="inline-flex h-[36px] items-center gap-1.5 rounded-[8px] border border-[#dce3ea] bg-white px-3.5 text-xs font-semibold text-[#334257] hover:bg-[#f7f9fb]"
                            >
                                <Download className="h-3.5 w-3.5" />
                                Export
                                <ChevronDown className="h-3.5 w-3.5 text-[#7a879b]" />
                            </button>
                            {exportMenuOpen && (
                                <div className="absolute right-0 z-20 mt-1 w-36 rounded-[8px] border border-[#dce3ea] bg-white py-1 shadow-lg">
                                    <a
                                        href={`/admin/business-settings/zone/export/xlsx?search=${encodeURIComponent(search)}`}
                                        onClick={() => setExportMenuOpen(false)}
                                        className="block px-3.5 py-2 text-xs font-medium text-[#334257] hover:bg-[#f7f9fb]"
                                    >
                                        Excel (.xlsx)
                                    </a>
                                    <a
                                        href={`/admin/business-settings/zone/export/csv?search=${encodeURIComponent(search)}`}
                                        onClick={() => setExportMenuOpen(false)}
                                        className="block px-3.5 py-2 text-xs font-medium text-[#334257] hover:bg-[#f7f9fb]"
                                    >
                                        CSV (.csv)
                                    </a>
                                </div>
                            )}
                        </div>
                    </div>
                </div>

                <DataTable
                    columns={columns}
                    data={zones.data}
                    pagination={{
                        currentPage: zones.current_page,
                        perPage: zones.per_page,
                        total: zones.total,
                        lastPage: zones.last_page,
                        onPageChange: (p) =>
                            router.get('/admin/business-settings/zone', { page: p, search }, { preserveState: true }),
                    }}
                    emptyState={{
                        icon: <MapPin className="h-8 w-8" />,
                        title: 'No zones configured',
                        description: 'Draw a polygon on the map above and click Submit to add your first zone.',
                    }}
                />
            </div>

            {/* Instructions ("View Demo") Modal matching Adminv4.3 offcanvas */}
            {demoModalOpen && (
                <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-end bg-slate-950/40">
                    <div className="flex h-full w-full max-w-md flex-col justify-between bg-white shadow-2xl">
                        <div>
                            <div className="flex items-center justify-between border-b border-[#eaeeec] bg-[#f7f9fb] px-5 py-4">
                                <h3 className="text-base font-semibold text-[#334257]">Instructions</h3>
                                <button
                                    type="button"
                                    onClick={() => setDemoModalOpen(false)}
                                    className="grid h-7 w-7 place-items-center rounded-full border border-[#dce3ea] bg-white text-[#4f5a54] hover:bg-[#f1f4f8]"
                                >
                                    <X className="h-4 w-4" />
                                </button>
                            </div>
                            <div className="space-y-4 p-5 text-sm text-[#4f5a54]">
                                <p>
                                    Create &amp; connect dots in a specific area on the map to add a new business zone.
                                </p>
                                <div className="flex items-start gap-3 rounded-[10px] border border-[#eaeeec] bg-[#fafcfc] p-3.5">
                                    <div className="grid h-9 w-9 shrink-0 place-items-center rounded-[8px] bg-[#e3f1f2] text-[#107980]">
                                        <Hand className="h-4 w-4" />
                                    </div>
                                    <p className="text-xs leading-relaxed">
                                        Use the <strong className="text-[#334257]">Hand Tool</strong> to pan and find your target zone area on Google Maps.
                                    </p>
                                </div>
                                <div className="flex items-start gap-3 rounded-[10px] border border-[#eaeeec] bg-[#fafcfc] p-3.5">
                                    <div className="grid h-9 w-9 shrink-0 place-items-center rounded-[8px] bg-[#e3f1f2] text-[#107980]">
                                        <Pentagon className="h-4 w-4" />
                                    </div>
                                    <p className="text-xs leading-relaxed">
                                        Use the <strong className="text-[#334257]">Shape Tool</strong> to click points around the zone boundary (minimum 3 points). Once 3+ points are plotted, click the <strong className="text-emerald-700">green first dot</strong> (or <strong>Close Shape</strong>) to complete and adjust the polygon.
                                    </p>
                                </div>
                            </div>
                        </div>
                        <div className="border-t border-[#eaeeec] p-4 flex justify-end">
                            <button
                                type="button"
                                onClick={() => setDemoModalOpen(false)}
                                className="rounded-[8px] bg-[#107980] px-5 py-2 text-xs font-semibold text-white hover:bg-[#006161]"
                            >
                                Got it
                            </button>
                        </div>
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
                                    <p className="text-xs text-slate-500">Select modules served in this zone and configure payment &amp; COD caps.</p>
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
            title="Zone Setup"
            subtitle="Name the zone, draw its polygon boundary on Google Maps, and connect business modules."
        >
            <Head title="Zone Setup" />
            <ZonesContent {...props} />
        </AdminShell>
    );
}
