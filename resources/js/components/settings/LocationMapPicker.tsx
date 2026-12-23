import { Compass, LocateFixed, Maximize2, Minimize2, Minus, Plus, Search } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';

interface LocationMapPickerProps {
    latitude: string;
    longitude: string;
    onChange: (lat: string, lng: string, label?: string) => void;
}

const SINGAPORE_PRESETS: Array<{ name: string; lat: number; lng: number }> = [
    { name: 'Potong Pasir / Woodleigh', lat: 1.3318, lng: 103.8673 },
    { name: 'Toa Payoh Central', lat: 1.3327, lng: 103.8473 },
    { name: 'Orchard Road', lat: 1.3048, lng: 103.8318 },
    { name: 'Marina Bay', lat: 1.2834, lng: 103.8607 },
    { name: 'Tampines Mall', lat: 1.3525, lng: 103.9447 },
    { name: 'Jurong East', lat: 1.3329, lng: 103.7436 },
];

function latLngToTile(lat: number, lng: number, zoom: number) {
    const n = 2 ** zoom;
    const xFloat = ((lng + 180) / 360) * n;
    const latRad = (lat * Math.PI) / 180;
    const yFloat = ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n;
    return { xFloat, yFloat };
}

function tileToLatLng(xFloat: number, yFloat: number, zoom: number) {
    const n = 2 ** zoom;
    const lng = (xFloat / n) * 360 - 180;
    const latRad = Math.atan(Math.sinh(Math.PI * (1 - (2 * yFloat) / n)));
    const lat = (latRad * 180) / Math.PI;
    return { lat, lng };
}

export function LocationMapPicker({ latitude, longitude, onChange }: LocationMapPickerProps) {
    const latNum = Number.isFinite(parseFloat(latitude)) ? parseFloat(latitude) : 1.3318;
    const lngNum = Number.isFinite(parseFloat(longitude)) ? parseFloat(longitude) : 103.8673;

    const [zoom, setZoom] = useState(14);
    const [layer, setLayer] = useState<'map' | 'satellite'>('map');
    const [searchQuery, setSearchQuery] = useState('');
    const [searching, setSearching] = useState(false);
    const [expanded, setExpanded] = useState(false);
    const [tileErrorCount, setTileErrorCount] = useState(0);
    const containerRef = useRef<HTMLDivElement>(null);

    const { centerX, centerY, tiles } = useMemo(() => {
        const { xFloat, yFloat } = latLngToTile(latNum, lngNum, zoom);
        const baseTileX = Math.floor(xFloat);
        const baseTileY = Math.floor(yFloat);
        const fracX = xFloat - baseTileX;
        const fracY = yFloat - baseTileY;

        const tileList: Array<{ x: number; y: number; dx: number; dy: number; url: string }> = [];
        for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -2; dx <= 2; dx++) {
                const n = 2 ** zoom;
                const tx = (((baseTileX + dx) % n) + n) % n;
                const ty = Math.min(Math.max(baseTileY + dy, 0), n - 1);
                const url =
                    layer === 'satellite'
                        ? `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${zoom}/${ty}/${tx}`
                        : `https://tile.openstreetmap.org/${zoom}/${tx}/${ty}.png`;
                tileList.push({ x: tx, y: ty, dx, dy, url });
            }
        }
        return { centerX: fracX, centerY: fracY, tiles: tileList };
    }, [latNum, lngNum, zoom, layer]);

    const handleMapClick = (e: React.MouseEvent<HTMLDivElement>) => {
        const rect = containerRef.current?.getBoundingClientRect();
        if (!rect) return;
        const offsetPxX = e.clientX - (rect.left + rect.width / 2);
        const offsetPxY = e.clientY - (rect.top + rect.height / 2);
        const { xFloat, yFloat } = latLngToTile(latNum, lngNum, zoom);
        const next = tileToLatLng(xFloat + offsetPxX / 256, yFloat + offsetPxY / 256, zoom);
        onChange(next.lat.toFixed(6), next.lng.toFixed(6));
    };

    const runSearch = async () => {
        const q = searchQuery.trim().toLowerCase();
        if (!q) return;

        const preset = SINGAPORE_PRESETS.find((p) => p.name.toLowerCase().includes(q));
        if (preset) {
            onChange(preset.lat.toFixed(6), preset.lng.toFixed(6), preset.name);
            return;
        }

        setSearching(true);
        try {
            const resp = await fetch(
                `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(searchQuery)}`,
            );
            const data = (await resp.json()) as Array<{ lat: string; lon: string; display_name: string }>;
            if (Array.isArray(data) && data[0]) {
                onChange(
                    parseFloat(data[0].lat).toFixed(6),
                    parseFloat(data[0].lon).toFixed(6),
                    data[0].display_name,
                );
            }
        } catch {
            // offline fallback: keep current pin
        } finally {
            setSearching(false);
        }
    };

    return (
        <div
            className={`relative overflow-hidden rounded-[10px] border border-[#dce3ea] bg-[#eef4f3] select-none ${
                expanded ? 'fixed inset-6 z-50 h-[calc(100vh-48px)] shadow-2xl' : 'h-[285px] w-full'
            }`}
        >
            {/* Interactive Tile Surface */}
            <div
                ref={containerRef}
                onClick={handleMapClick}
                title="Click anywhere on map to move business pin"
                className="relative h-full w-full cursor-crosshair overflow-hidden"
            >
                {/* Fallback Subtle Grid when tiles are loading/offline */}
                <div
                    className="absolute inset-0 opacity-35"
                    style={{
                        backgroundImage:
                            'linear-gradient(to right, #cbd5e1 1px, transparent 1px), linear-gradient(to bottom, #cbd5e1 1px, transparent 1px)',
                        backgroundSize: '32px 32px',
                    }}
                />

                {tileErrorCount < 12 &&
                    tiles.map((t) => {
                        const leftExpr = `calc(50% + ${(t.dx - centerX) * 256}px)`;
                        const topExpr = `calc(50% + ${(t.dy - centerY) * 256}px)`;
                        return (
                            <img
                                key={`${layer}-${zoom}-${t.x}-${t.y}`}
                                src={t.url}
                                alt=""
                                draggable={false}
                                onError={() => setTileErrorCount((c) => c + 1)}
                                style={{ left: leftExpr, top: topExpr, width: 256, height: 256 }}
                                className="pointer-events-none absolute max-w-none"
                            />
                        );
                    })}

                {/* Center Red Pin Marker */}
                <div className="pointer-events-none absolute left-1/2 top-1/2 z-10 -translate-x-1/2 -translate-y-full">
                    <div className="flex flex-col items-center">
                        <div className="grid h-9 w-9 place-items-center rounded-full border-2 border-white bg-[#ea4335] text-white shadow-lg">
                            <Compass className="h-4 w-4" />
                        </div>
                        <div className="h-2.5 w-2.5 -mt-1 rotate-45 bg-[#ea4335] shadow" />
                    </div>
                </div>
            </div>

            {/* Top Left Floating Controls: Map | Satellite + Search */}
            <div className="absolute left-3 top-3 z-20 flex flex-wrap items-center gap-2">
                <div className="inline-flex overflow-hidden rounded-[6px] border border-[#dce3ea] bg-white shadow-sm">
                    <button
                        type="button"
                        onClick={() => {
                            setLayer('map');
                            setTileErrorCount(0);
                        }}
                        className={`px-3 py-1.5 text-xs font-semibold transition ${
                            layer === 'map' ? 'bg-white text-[#1a2420]' : 'bg-[#f7f9fb] text-[#7a879b] hover:text-[#334257]'
                        }`}
                    >
                        Map
                    </button>
                    <button
                        type="button"
                        onClick={() => {
                            setLayer('satellite');
                            setTileErrorCount(0);
                        }}
                        className={`border-l border-[#eaeeec] px-3 py-1.5 text-xs font-medium transition ${
                            layer === 'satellite' ? 'bg-white font-semibold text-[#1a2420]' : 'bg-[#f7f9fb] text-[#7a879b] hover:text-[#334257]'
                        }`}
                    >
                        Satellite
                    </button>
                </div>

                <div className="flex h-[32px] w-[195px] items-center gap-1.5 rounded-[6px] border border-[#dce3ea] bg-white px-2.5 shadow-sm">
                    <Search className="h-3.5 w-3.5 shrink-0 text-[#7a879b]" />
                    <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                                e.preventDefault();
                                void runSearch();
                            }
                        }}
                        placeholder={searching ? 'Searching...' : 'Search here.'}
                        className="w-full border-0 bg-transparent p-0 text-xs text-[#334257] placeholder:text-[#7a879b] focus:outline-none"
                    />
                </div>
            </div>

            {/* Top Right Expand + Recenter */}
            <div className="absolute right-3 top-3 z-20 flex flex-col gap-1.5">
                <button
                    type="button"
                    onClick={() => setExpanded(!expanded)}
                    title={expanded ? 'Exit fullscreen map' : 'Expand map'}
                    className="grid h-8 w-8 place-items-center rounded-[6px] border border-[#dce3ea] bg-white text-[#4f5a54] shadow-sm hover:bg-[#f7f9fb]"
                >
                    {expanded ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
                </button>
                <button
                    type="button"
                    onClick={() => onChange('1.331800', '103.867300', '137 Potong Pasir Ave 3, Singapore 350137')}
                    title="Reset to Singapore 350137 HQ"
                    className="grid h-8 w-8 place-items-center rounded-[6px] border border-[#dce3ea] bg-white text-[#107980] shadow-sm hover:bg-[#e3f1f2]"
                >
                    <LocateFixed className="h-4 w-4" />
                </button>
            </div>

            {/* Bottom Right Zoom +/- */}
            <div className="absolute bottom-3 right-3 z-20 flex flex-col overflow-hidden rounded-[6px] border border-[#dce3ea] bg-white shadow-sm">
                <button
                    type="button"
                    onClick={() => setZoom((z) => Math.min(18, z + 1))}
                    aria-label="Zoom in"
                    className="grid h-7 w-7 place-items-center text-[#4f5a54] hover:bg-[#f7f9fb]"
                >
                    <Plus className="h-3.5 w-3.5" />
                </button>
                <button
                    type="button"
                    onClick={() => setZoom((z) => Math.max(3, z - 1))}
                    aria-label="Zoom out"
                    className="grid h-7 w-7 place-items-center border-t border-[#eaeeec] text-[#4f5a54] hover:bg-[#f7f9fb]"
                >
                    <Minus className="h-3.5 w-3.5" />
                </button>
            </div>

            {/* Bottom Floating Latitude / Longitude Coordinate Pill */}
            <div className="absolute bottom-2.5 left-3 z-20 flex items-center gap-1 rounded-[8px] border border-[#dce3ea] bg-white px-2.5 py-1 shadow-sm">
                <input
                    type="text"
                    value={latitude}
                    onChange={(e) => onChange(e.target.value, longitude)}
                    aria-label="Latitude"
                    className="w-[94px] border-0 bg-transparent p-0 text-center text-xs font-medium text-[#334257] tabular-nums focus:outline-none"
                />
                <span className="h-3.5 w-px bg-[#dce3ea]" />
                <input
                    type="text"
                    value={longitude}
                    onChange={(e) => onChange(latitude, e.target.value)}
                    aria-label="Longitude"
                    className="w-[94px] border-0 bg-transparent p-0 text-center text-xs font-medium text-[#334257] tabular-nums focus:outline-none"
                />
            </div>
        </div>
    );
}
