import { Compass, LocateFixed, Maximize2, Minimize2, Minus, Plus, Search } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';

interface LocationMapPickerProps {
    latitude: string;
    longitude: string;
    mapApiKey?: string;
    mapId?: string;
    onChange: (lat: string, lng: string, label?: string) => void;
}

interface GoogleMapsLatLng {
    lat: () => number;
    lng: () => number;
}

interface GoogleMapsGeocoderResult {
    formatted_address?: string;
    geometry?: {
        location?: GoogleMapsLatLng;
    };
}

interface GoogleMapsPlaceResult {
    name?: string;
    formatted_address?: string;
    geometry?: {
        location?: GoogleMapsLatLng;
        viewport?: unknown;
    };
}

interface GoogleMapsMapInstance {
    panTo: (pos: { lat: number; lng: number } | GoogleMapsLatLng) => void;
    fitBounds: (bounds: unknown) => void;
    setCenter: (pos: { lat: number; lng: number } | GoogleMapsLatLng) => void;
    setZoom: (zoom: number) => void;
    getBounds: () => unknown;
    addListener: (event: string, cb: (...args: unknown[]) => void) => { remove: () => void };
    controls: Record<number, { push: (el: HTMLElement) => void }>;
}

interface GoogleMapsMarkerInstance {
    setPosition: (pos: { lat: number; lng: number } | GoogleMapsLatLng) => void;
    setMap: (map: GoogleMapsMapInstance | null) => void;
    getPosition: () => GoogleMapsLatLng | null;
    addListener: (event: string, cb: () => void) => { remove: () => void };
}

interface GoogleMapsSearchBoxInstance {
    setBounds: (bounds: unknown) => void;
    getPlaces: () => GoogleMapsPlaceResult[] | undefined;
    addListener: (event: string, cb: () => void) => { remove: () => void };
}

interface GoogleMapsApi {
    maps: {
        Map: new (el: HTMLElement, opts: Record<string, unknown>) => GoogleMapsMapInstance;
        Marker: new (opts: Record<string, unknown>) => GoogleMapsMarkerInstance;
        Geocoder: new () => {
            geocode: (
                req: { location?: { lat: number; lng: number }; address?: string },
                cb: (results: GoogleMapsGeocoderResult[] | null, status: string) => void,
            ) => void;
        };
        ControlPosition: {
            TOP_LEFT: number;
            TOP_CENTER: number;
        };
        places?: {
            SearchBox?: new (input: HTMLInputElement) => GoogleMapsSearchBoxInstance;
        };
    };
}

declare global {
    interface Window {
        google?: GoogleMapsApi;
        gm_authFailure?: () => void;
        __dawoodGoogleMapsPromise?: Promise<GoogleMapsApi>;
        __dawoodGoogleMapsKey?: string;
    }
}

const SINGAPORE_PRESETS: Array<{ name: string; lat: number; lng: number }> = [
    { name: 'Potong Pasir / Woodleigh', lat: 1.3318, lng: 103.8673 },
    { name: 'Toa Payoh Central', lat: 1.3327, lng: 103.8473 },
    { name: 'Orchard Road', lat: 1.3048, lng: 103.8318 },
    { name: 'Marina Bay', lat: 1.2834, lng: 103.8607 },
    { name: 'Tampines Mall', lat: 1.3525, lng: 103.9447 },
    { name: 'Jurong East', lat: 1.3329, lng: 103.7436 },
];

function loadGoogleMapsScript(apiKey: string): Promise<GoogleMapsApi> {
    if (typeof window === 'undefined') {
        return Promise.reject(new Error('Window unavailable'));
    }

    if (window.google?.maps?.Map && window.__dawoodGoogleMapsKey === apiKey) {
        return Promise.resolve(window.google);
    }

    if (window.__dawoodGoogleMapsPromise && window.__dawoodGoogleMapsKey === apiKey) {
        return window.__dawoodGoogleMapsPromise;
    }

    window.__dawoodGoogleMapsKey = apiKey;
    window.__dawoodGoogleMapsPromise = new Promise<GoogleMapsApi>((resolve, reject) => {
        const existingScript = document.querySelector<HTMLScriptElement>('script[data-dawood-gmaps="1"]');
        if (existingScript) {
            existingScript.remove();
        }

        const prevAuthFailure = window.gm_authFailure;
        window.gm_authFailure = () => {
            if (typeof prevAuthFailure === 'function') prevAuthFailure();
            reject(new Error('Google Maps authentication failed'));
        };

        const script = document.createElement('script');
        script.dataset.dawoodGmaps = '1';
        script.async = true;
        script.defer = true;
        script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}&libraries=places&v=weekly`;
        script.onload = () => {
            if (window.google?.maps?.Map) {
                resolve(window.google);
            } else {
                reject(new Error('Google Maps SDK failed to initialize'));
            }
        };
        script.onerror = () => reject(new Error('Unable to load Google Maps JS API'));
        document.head.appendChild(script);
    });

    return window.__dawoodGoogleMapsPromise;
}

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

export function LocationMapPicker({
    latitude,
    longitude,
    mapApiKey = '',
    onChange,
}: LocationMapPickerProps) {
    const trimmedKey = mapApiKey.trim();
    const latNum = Number.isFinite(parseFloat(latitude)) ? parseFloat(latitude) : 1.3318;
    const lngNum = Number.isFinite(parseFloat(longitude)) ? parseFloat(longitude) : 103.8673;

    const [googleReady, setGoogleReady] = useState(false);
    const [googleFailed, setGoogleFailed] = useState(false);

    // Fallback OSM state
    const [zoom, setZoom] = useState(14);
    const [layer, setLayer] = useState<'map' | 'satellite'>('map');
    const [searchQuery, setSearchQuery] = useState('');
    const [searching, setSearching] = useState(false);
    const [expanded, setExpanded] = useState(false);
    const [tileErrorCount, setTileErrorCount] = useState(0);

    const containerRef = useRef<HTMLDivElement>(null);
    const gmapContainerRef = useRef<HTMLDivElement>(null);
    const gmapRef = useRef<GoogleMapsMapInstance | null>(null);
    const markerRef = useRef<GoogleMapsMarkerInstance | null>(null);
    const onChangeRef = useRef(onChange);
    onChangeRef.current = onChange;

    const useGoogleMaps = trimmedKey !== '' && !googleFailed;

    // Initialize Real Google Maps JS API (matching Adminv4.3 GMaps behavior)
    useEffect(() => {
        if (!useGoogleMaps || !gmapContainerRef.current) {
            setGoogleReady(false);
            return;
        }

        let cancelled = false;
        let clickListener: { remove: () => void } | null = null;
        let dragListener: { remove: () => void } | null = null;
        let boundsListener: { remove: () => void } | null = null;
        let placesListener: { remove: () => void } | null = null;
        let createdInputEl: HTMLInputElement | null = null;

        loadGoogleMapsScript(trimmedKey)
            .then((gmaps) => {
                if (cancelled || !gmapContainerRef.current) return;

                const center = { lat: latNum, lng: lngNum };
                const map = new gmaps.maps.Map(gmapContainerRef.current, {
                    center,
                    zoom: 13,
                    mapTypeId: 'roadmap',
                    mapTypeControl: true,
                    streetViewControl: true,
                    fullscreenControl: true,
                    zoomControl: true,
                });

                const marker = new gmaps.maps.Marker({
                    map,
                    position: center,
                    draggable: true,
                });

                const geocoder = new gmaps.maps.Geocoder();

                const reverseGeocode = (pos: { lat: number; lng: number }) => {
                    onChangeRef.current(String(pos.lat), String(pos.lng));
                    geocoder.geocode({ location: pos }, (results, status) => {
                        if (status === 'OK' && results && results.length > 0) {
                            const formatted = results[0]?.formatted_address || results[1]?.formatted_address;
                            if (formatted) {
                                onChangeRef.current(String(pos.lat), String(pos.lng), formatted);
                            }
                        }
                    });
                };

                clickListener = map.addListener('click', (event: unknown) => {
                    const ev = event as { latLng?: GoogleMapsLatLng };
                    if (!ev?.latLng) return;
                    const pos = { lat: ev.latLng.lat(), lng: ev.latLng.lng() };
                    marker.setPosition(pos);
                    map.panTo(pos);
                    reverseGeocode(pos);
                });

                dragListener = marker.addListener('dragend', () => {
                    const p = marker.getPosition();
                    if (!p) return;
                    const pos = { lat: p.lat(), lng: p.lng() };
                    map.panTo(pos);
                    reverseGeocode(pos);
                });

                const inputEl = document.createElement('input');
                createdInputEl = inputEl;
                inputEl.id = 'pac-input';
                inputEl.type = 'text';
                inputEl.placeholder = 'Search here..';
                inputEl.className =
                    'mt-2.5 ml-2 h-[38px] w-[210px] max-w-[45vw] rounded-[4px] border border-[#dce3ea] bg-white px-3 text-[13px] text-[#334257] shadow-md placeholder:text-[#7a879b] focus:border-[#107980] focus:outline-none';
                inputEl.addEventListener('keydown', (e) => {
                    if (e.key === 'Enter') {
                        e.preventDefault();
                        const val = inputEl.value.trim();
                        if (val !== '') {
                            runGoogleFallbackGeocode(val);
                        }
                    }
                });

                map.controls[gmaps.maps.ControlPosition.TOP_LEFT].push(inputEl);

                if (gmaps.maps.places?.SearchBox) {
                    const searchBox = new gmaps.maps.places.SearchBox(inputEl);
                    boundsListener = map.addListener('bounds_changed', () => {
                        searchBox.setBounds(map.getBounds());
                    });
                    placesListener = searchBox.addListener('places_changed', () => {
                        const places = searchBox.getPlaces();
                        if (!places || places.length === 0) return;
                        const place = places[0];
                        const loc = place?.geometry?.location;
                        if (!loc) return;
                        const pos = { lat: loc.lat(), lng: loc.lng() };
                        marker.setPosition(pos);
                        if (place.geometry?.viewport) {
                            map.fitBounds(place.geometry.viewport);
                        } else {
                            map.setCenter(pos);
                            map.setZoom(16);
                        }
                        onChangeRef.current(
                            String(pos.lat),
                            String(pos.lng),
                            place.formatted_address || place.name,
                        );
                    });
                }

                gmapRef.current = map;
                markerRef.current = marker;
                setGoogleReady(true);
            })
            .catch(() => {
                if (!cancelled) {
                    setGoogleFailed(true);
                    setGoogleReady(false);
                }
            });

        return () => {
            cancelled = true;
            clickListener?.remove();
            dragListener?.remove();
            boundsListener?.remove();
            placesListener?.remove();
            createdInputEl?.remove();
            gmapRef.current = null;
            markerRef.current = null;
        };
    }, [useGoogleMaps, trimmedKey]);

    // Keep Google Maps pin synced if lat/lng inputs are edited manually
    useEffect(() => {
        if (!googleReady || !gmapRef.current || !markerRef.current) return;
        const pos = { lat: latNum, lng: lngNum };
        markerRef.current.setPosition(pos);
        gmapRef.current.panTo(pos);
    }, [googleReady, latNum, lngNum]);

    const runGoogleFallbackGeocode = (query: string) => {
        const gmaps = window.google;
        if (!gmaps?.maps?.Geocoder || !gmapRef.current || !markerRef.current) return;
        const geocoder = new gmaps.maps.Geocoder();
        geocoder.geocode({ address: query }, (results, status) => {
            if (status === 'OK' && results && results[0]?.geometry?.location) {
                const loc = results[0].geometry.location;
                const pos = { lat: loc.lat(), lng: loc.lng() };
                markerRef.current?.setPosition(pos);
                gmapRef.current?.setCenter(pos);
                gmapRef.current?.setZoom(16);
                onChangeRef.current(String(pos.lat), String(pos.lng), results[0].formatted_address);
            }
        });
    };

    // Fallback OSM tiles calculation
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

    const handleOsmMapClick = (e: React.MouseEvent<HTMLDivElement>) => {
        const rect = containerRef.current?.getBoundingClientRect();
        if (!rect) return;
        const offsetPxX = e.clientX - (rect.left + rect.width / 2);
        const offsetPxY = e.clientY - (rect.top + rect.height / 2);
        const { xFloat, yFloat } = latLngToTile(latNum, lngNum, zoom);
        const next = tileToLatLng(xFloat + offsetPxX / 256, yFloat + offsetPxY / 256, zoom);
        onChange(next.lat.toFixed(6), next.lng.toFixed(6));
    };

    const runOsmSearch = async () => {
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

    if (useGoogleMaps) {
        return (
            <div className="relative h-[285px] w-full overflow-hidden rounded-[10px] border border-[#dce3ea] bg-[#eef4f3]">
                {/* Google Maps Canvas */}
                <div ref={gmapContainerRef} id="location_map_canvas" className="h-full w-full" />

                {/* Floating Bottom-Center Latitude | Longitude Pill (matching Adminv4.3) */}
                <div className="pointer-events-auto absolute bottom-2 left-1/2 z-10 flex -translate-x-1/2 items-center gap-1 rounded-[6px] border border-[#dce3ea] bg-white px-2 py-1 shadow-md">
                    <input
                        type="text"
                        id="latitude"
                        value={latitude}
                        onChange={(e) => onChange(e.target.value, longitude)}
                        aria-label="Latitude"
                        className="w-[125px] border-0 bg-transparent p-0 text-center text-xs font-medium text-[#334257] tabular-nums focus:outline-none"
                    />
                    <span className="h-3.5 w-px bg-[#dce3ea]" />
                    <input
                        type="text"
                        id="longitude"
                        value={longitude}
                        onChange={(e) => onChange(latitude, e.target.value)}
                        aria-label="Longitude"
                        className="w-[125px] border-0 bg-transparent p-0 text-center text-xs font-medium text-[#334257] tabular-nums focus:outline-none"
                    />
                </div>
            </div>
        );
    }

    return (
        <div
            className={`relative overflow-hidden rounded-[10px] border border-[#dce3ea] bg-[#eef4f3] select-none ${
                expanded ? 'fixed inset-6 z-50 h-[calc(100vh-48px)] shadow-2xl' : 'h-[285px] w-full'
            }`}
        >
            {/* Interactive Tile Surface (Fallback when Google Maps key is missing/unavailable) */}
            <div
                ref={containerRef}
                onClick={handleOsmMapClick}
                title="Click anywhere on map to move business pin"
                className="relative h-full w-full cursor-crosshair overflow-hidden"
            >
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
                                void runOsmSearch();
                            }
                        }}
                        placeholder={searching ? 'Searching...' : 'Search here..'}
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

            {/* Bottom Center Floating Latitude / Longitude Coordinate Pill */}
            <div className="absolute bottom-2 left-1/2 z-20 flex -translate-x-1/2 items-center gap-1 rounded-[6px] border border-[#dce3ea] bg-white px-2 py-1 shadow-md">
                <input
                    type="text"
                    value={latitude}
                    onChange={(e) => onChange(e.target.value, longitude)}
                    aria-label="Latitude"
                    className="w-[105px] border-0 bg-transparent p-0 text-center text-xs font-medium text-[#334257] tabular-nums focus:outline-none"
                />
                <span className="h-3.5 w-px bg-[#dce3ea]" />
                <input
                    type="text"
                    value={longitude}
                    onChange={(e) => onChange(latitude, e.target.value)}
                    aria-label="Longitude"
                    className="w-[105px] border-0 bg-transparent p-0 text-center text-xs font-medium text-[#334257] tabular-nums focus:outline-none"
                />
            </div>
        </div>
    );
}
