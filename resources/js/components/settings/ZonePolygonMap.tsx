import { Check, Hand, Minus, Pentagon, Plus, RotateCcw, Search, Undo2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
    loadGoogleMapsScript,
    type GoogleMapsApi,
    type GoogleMapsLatLng,
    type GoogleMapsMapInstance,
    type GoogleMapsMarkerInstance,
    type GoogleMapsPolygonInstance,
    type GoogleMapsPolylineInstance,
} from '@/lib/googleMaps';

export interface LatLngPoint {
    lat: number;
    lng: number;
}

export interface ExistingZoneOverlay {
    id: number;
    name: string;
    points: LatLngPoint[];
}

interface ZonePolygonMapProps {
    points: LatLngPoint[];
    closed: boolean;
    onPolygonChange: (points: LatLngPoint[], closed: boolean) => void;
    mapApiKey?: string;
    defaultLat?: number;
    defaultLng?: number;
    existingZones?: ExistingZoneOverlay[];
    editingZoneId?: number | null;
    focusSequence?: number;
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

export function ZonePolygonMap({
    points,
    closed,
    onPolygonChange,
    mapApiKey = '',
    defaultLat = 1.3318,
    defaultLng = 103.8673,
    existingZones = [],
    editingZoneId = null,
    focusSequence = 0,
}: ZonePolygonMapProps) {
    const trimmedKey = mapApiKey.trim();
    const [googleReady, setGoogleReady] = useState(false);
    const [googleFailed, setGoogleFailed] = useState(false);
    const [drawingMode, setDrawingMode] = useState(true);

    // Fallback OSM state
    const [osmZoom, setOsmZoom] = useState(13);
    const [osmLayer, setOsmLayer] = useState<'map' | 'satellite'>('map');
    const [osmCenter, setOsmCenter] = useState<LatLngPoint>({ lat: defaultLat, lng: defaultLng });
    const [osmSearch, setOsmSearch] = useState('');
    const [tileErrorCount, setTileErrorCount] = useState(0);

    const gmapContainerRef = useRef<HTMLDivElement>(null);
    const osmContainerRef = useRef<HTMLDivElement>(null);
    const gmapApiRef = useRef<GoogleMapsApi | null>(null);
    const gmapRef = useRef<GoogleMapsMapInstance | null>(null);
    const handBtnRef = useRef<HTMLButtonElement | null>(null);
    const drawBtnRef = useRef<HTMLButtonElement | null>(null);

    const polylineRef = useRef<GoogleMapsPolylineInstance | null>(null);
    const polygonRef = useRef<GoogleMapsPolygonInstance | null>(null);
    const vertexMarkersRef = useRef<GoogleMapsMarkerInstance[]>([]);
    const backgroundPolygonsRef = useRef<GoogleMapsPolygonInstance[]>([]);
    const pathListenersRef = useRef<Array<{ remove: () => void }>>([]);

    const pointsRef = useRef(points);
    pointsRef.current = points;
    const closedRef = useRef(closed);
    closedRef.current = closed;
    const drawingModeRef = useRef(drawingMode);
    drawingModeRef.current = drawingMode;
    const onPolygonChangeRef = useRef(onPolygonChange);
    onPolygonChangeRef.current = onPolygonChange;

    const useGoogleMaps = trimmedKey !== '' && !googleFailed;

    const syncDrawingToolButtons = (activeDraw: boolean) => {
        if (gmapRef.current) {
            gmapRef.current.setOptions({ draggableCursor: activeDraw ? 'crosshair' : null });
        }
        if (drawBtnRef.current) {
            drawBtnRef.current.style.backgroundColor = activeDraw ? '#e3f1f2' : '#ffffff';
            drawBtnRef.current.style.color = activeDraw ? '#107980' : '#444444';
        }
        if (handBtnRef.current) {
            handBtnRef.current.style.backgroundColor = !activeDraw ? '#e3f1f2' : '#ffffff';
            handBtnRef.current.style.color = !activeDraw ? '#107980' : '#444444';
        }
    };

    // Initialize Google Maps Canvas & Controls (matching Adminv4.3 Zone Setup)
    useEffect(() => {
        if (!useGoogleMaps || !gmapContainerRef.current) {
            setGoogleReady(false);
            return;
        }

        let cancelled = false;
        let mapClickListener: { remove: () => void } | null = null;
        let boundsListener: { remove: () => void } | null = null;
        let placesListener: { remove: () => void } | null = null;
        let createdSearchEl: HTMLInputElement | null = null;
        let createdToolbarEl: HTMLDivElement | null = null;
        let createdResetEl: HTMLDivElement | null = null;

        loadGoogleMapsScript(trimmedKey)
            .then((gmaps) => {
                if (cancelled || !gmapContainerRef.current) return;

                gmapApiRef.current = gmaps;
                const map = new gmaps.maps.Map(gmapContainerRef.current, {
                    center: { lat: defaultLat, lng: defaultLng },
                    zoom: 13,
                    mapTypeId: 'roadmap',
                    mapTypeControl: true,
                    streetViewControl: true,
                    fullscreenControl: true,
                    zoomControl: true,
                    draggableCursor: drawingModeRef.current ? 'crosshair' : null,
                });
                gmapRef.current = map;

                // Search input inside TOP_LEFT beside Map | Satellite
                const inputEl = document.createElement('input');
                createdSearchEl = inputEl;
                inputEl.id = 'pac-input';
                inputEl.type = 'text';
                inputEl.placeholder = 'Search here..';
                inputEl.className =
                    'mt-2.5 ml-2 h-[38px] w-[205px] max-w-[42vw] rounded-[4px] border border-[#dce3ea] bg-white px-3 text-[13px] text-[#334257] shadow-md placeholder:text-[#7a879b] focus:border-[#107980] focus:outline-none';
                inputEl.addEventListener('keydown', (e) => {
                    if (e.key === 'Enter') {
                        e.preventDefault();
                        const q = inputEl.value.trim();
                        if (!q) return;
                        const geocoder = new gmaps.maps.Geocoder();
                        geocoder.geocode({ address: q }, (results, status) => {
                            if (status === 'OK' && results && results[0]?.geometry?.location) {
                                const loc = results[0].geometry.location;
                                map.setCenter({ lat: loc.lat(), lng: loc.lng() });
                                map.setZoom(14);
                            }
                        });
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
                        if (place?.geometry?.viewport) {
                            map.fitBounds(place.geometry.viewport);
                        } else if (place?.geometry?.location) {
                            map.setCenter(place.geometry.location);
                            map.setZoom(15);
                        }
                    });
                }

                // Hand / Shape Polygon Toolbar in LEFT_TOP (matches Adminv4.3 screenshot)
                const toolbar = document.createElement('div');
                createdToolbarEl = toolbar;
                toolbar.style.cssText =
                    'margin: 6px 10px; display: inline-flex; border-radius: 6px; overflow: hidden; box-shadow: 0 1px 4px rgba(0,0,0,0.28); background: #fff; border: 1px solid #dce3ea;';

                const handBtn = document.createElement('button');
                handBtn.type = 'button';
                handBtn.title = 'Hand Tool — pan & move the map';
                handBtn.style.cssText =
                    'width: 34px; height: 34px; display: flex; align-items: center; justify-content: center; border: 0; cursor: pointer;';
                handBtn.innerHTML =
                    '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 11V6a2 2 0 0 0-2-2a2 2 0 0 0-2 2"/><path d="M14 10V4a2 2 0 0 0-2-2a2 2 0 0 0-2 2v2"/><path d="M10 10.5V6a2 2 0 0 0-2-2a2 2 0 0 0-2 2v8"/><path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15"/></svg>';
                handBtn.addEventListener('click', () => {
                    setDrawingMode(false);
                    syncDrawingToolButtons(false);
                });

                const drawBtn = document.createElement('button');
                drawBtn.type = 'button';
                drawBtn.title = 'Shape Tool — click on map and connect dots to draw polygon';
                drawBtn.style.cssText =
                    'width: 34px; height: 34px; display: flex; align-items: center; justify-content: center; border: 0; border-left: 1px solid #e6e6e6; cursor: pointer;';
                drawBtn.innerHTML =
                    '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2 2 9l4 12h12l4-12-10-7z"/><circle cx="12" cy="2" r="1.5" fill="currentColor"/><circle cx="2" cy="9" r="1.5" fill="currentColor"/><circle cx="22" cy="9" r="1.5" fill="currentColor"/><circle cx="6" cy="21" r="1.5" fill="currentColor"/><circle cx="18" cy="21" r="1.5" fill="currentColor"/></svg>';
                drawBtn.addEventListener('click', () => {
                    setDrawingMode(true);
                    syncDrawingToolButtons(true);
                });

                handBtnRef.current = handBtn;
                drawBtnRef.current = drawBtn;
                toolbar.appendChild(handBtn);
                toolbar.appendChild(drawBtn);
                map.controls[gmaps.maps.ControlPosition.LEFT_TOP].push(toolbar);
                syncDrawingToolButtons(drawingModeRef.current);

                // Reset Drawing "X" Control in RIGHT_TOP (matches Adminv4.3)
                const resetDiv = document.createElement('div');
                createdResetEl = resetDiv;
                resetDiv.style.cssText = 'margin: 10px 10px 0 0;';
                const resetBtn = document.createElement('button');
                resetBtn.type = 'button';
                resetBtn.title = 'Clear drawn boundary';
                resetBtn.textContent = 'X';
                resetBtn.style.cssText =
                    'width: 26px; height: 26px; background: #fff; border: 1px solid #dce3ea; border-radius: 4px; box-shadow: 0 1px 4px rgba(0,0,0,0.25); font-size: 11px; font-weight: 700; color: #334257; cursor: pointer;';
                resetBtn.addEventListener('click', () => {
                    onPolygonChangeRef.current([], false);
                    setDrawingMode(true);
                    syncDrawingToolButtons(true);
                });
                resetDiv.appendChild(resetBtn);
                map.controls[gmaps.maps.ControlPosition.RIGHT_TOP].push(resetDiv);

                mapClickListener = map.addListener('click', (ev: unknown) => {
                    if (!drawingModeRef.current || closedRef.current) return;
                    const latLng = (ev as { latLng?: GoogleMapsLatLng })?.latLng;
                    if (!latLng) return;
                    const next = [
                        ...pointsRef.current,
                        { lat: Number(latLng.lat().toFixed(6)), lng: Number(latLng.lng().toFixed(6)) },
                    ];
                    onPolygonChangeRef.current(next, false);
                });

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
            mapClickListener?.remove();
            boundsListener?.remove();
            placesListener?.remove();
            polylineRef.current?.setMap(null);
            polygonRef.current?.setMap(null);
            vertexMarkersRef.current.forEach((m) => m.setMap(null));
            backgroundPolygonsRef.current.forEach((p) => p.setMap(null));
            pathListenersRef.current.forEach((l) => l.remove());
            createdSearchEl?.remove();
            createdToolbarEl?.remove();
            createdResetEl?.remove();
            polylineRef.current = null;
            polygonRef.current = null;
            vertexMarkersRef.current = [];
            backgroundPolygonsRef.current = [];
            pathListenersRef.current = [];
            gmapRef.current = null;
        };
    }, [useGoogleMaps, trimmedKey, defaultLat, defaultLng]);

    // Keep toolbar cursor synced with drawingMode state
    useEffect(() => {
        if (googleReady) {
            syncDrawingToolButtons(drawingMode);
        }
    }, [googleReady, drawingMode]);

    // Render existing zones lightly on background map
    useEffect(() => {
        const gmaps = gmapApiRef.current;
        const map = gmapRef.current;
        if (!googleReady || !gmaps || !map) return;

        backgroundPolygonsRef.current.forEach((p) => p.setMap(null));
        backgroundPolygonsRef.current = [];

        for (const z of existingZones) {
            if (editingZoneId !== null && z.id === editingZoneId) continue;
            if (!z.points || z.points.length < 3) continue;
            const poly = new gmaps.maps.Polygon({
                map,
                paths: z.points,
                strokeColor: '#ef4444',
                strokeOpacity: 0.45,
                strokeWeight: 1.5,
                fillColor: '#ef4444',
                fillOpacity: 0.08,
                clickable: false,
            });
            backgroundPolygonsRef.current.push(poly);
        }
    }, [googleReady, existingZones, editingZoneId]);

    // Render current drawn polyline / closed editable polygon & dots
    useEffect(() => {
        const gmaps = gmapApiRef.current;
        const map = gmapRef.current;
        if (!googleReady || !gmaps || !map) return;

        pathListenersRef.current.forEach((l) => l.remove());
        pathListenersRef.current = [];
        vertexMarkersRef.current.forEach((m) => m.setMap(null));
        vertexMarkersRef.current = [];

        if (closed && points.length >= 3) {
            if (polylineRef.current) {
                polylineRef.current.setMap(null);
            }
            if (!polygonRef.current) {
                polygonRef.current = new gmaps.maps.Polygon({
                    map,
                    paths: points,
                    editable: true,
                    clickable: false,
                    strokeColor: '#107980',
                    strokeOpacity: 0.9,
                    strokeWeight: 2.5,
                    fillColor: '#107980',
                    fillOpacity: 0.16,
                });
            } else {
                polygonRef.current.setPaths(points);
                polygonRef.current.setMap(map);
            }

            const polyPath = polygonRef.current.getPath();
            const emitUpdatedPath = () => {
                const updated = polyPath.getArray().map((ll) => ({
                    lat: Number(ll.lat().toFixed(6)),
                    lng: Number(ll.lng().toFixed(6)),
                }));
                onPolygonChangeRef.current(updated, updated.length >= 3);
            };
            pathListenersRef.current.push(
                gmaps.maps.event.addListener(polyPath, 'set_at', emitUpdatedPath),
                gmaps.maps.event.addListener(polyPath, 'insert_at', emitUpdatedPath),
                gmaps.maps.event.addListener(polyPath, 'remove_at', emitUpdatedPath),
            );
            return;
        }

        // Open drawing mode: show Polyline + vertex dots (first dot turns green when >= 3 points)
        if (polygonRef.current) {
            polygonRef.current.setMap(null);
        }

        if (!polylineRef.current) {
            polylineRef.current = new gmaps.maps.Polyline({
                map,
                path: points,
                editable: false,
                clickable: false,
                strokeColor: '#ef4444',
                strokeOpacity: 0.9,
                strokeWeight: 2.5,
            });
        } else {
            polylineRef.current.setPath(points);
            polylineRef.current.setMap(map);
        }

        const circlePath = gmaps.maps.SymbolPath?.CIRCLE ?? 0;
        points.forEach((pt, idx) => {
            const canClose = idx === 0 && points.length >= 3;
            const marker = new gmaps.maps.Marker({
                map,
                position: pt,
                clickable: canClose,
                title: canClose ? 'Click first green dot to close polygon' : `Vertex ${idx + 1}`,
                zIndex: canClose ? 9999 : 500,
                icon: {
                    path: circlePath,
                    scale: canClose ? 8 : 5,
                    fillColor: canClose ? '#00b35c' : '#ef4444',
                    fillOpacity: 1,
                    strokeColor: '#ffffff',
                    strokeWeight: 2,
                },
            });
            if (canClose) {
                const l = marker.addListener('click', () => {
                    onPolygonChangeRef.current(pointsRef.current, true);
                });
                pathListenersRef.current.push(l);
            }
            vertexMarkersRef.current.push(marker);
        });
    }, [googleReady, points, closed]);

    // Fit map bounds when explicitly focusing on an existing zone (e.g. clicking Edit)
    useEffect(() => {
        if (focusSequence === 0) return;
        const currentPts = pointsRef.current;
        if (currentPts.length === 0) return;

        if (googleReady && gmapApiRef.current && gmapRef.current) {
            const bounds = new gmapApiRef.current.maps.LatLngBounds();
            currentPts.forEach((p) => bounds.extend(p));
            if (!bounds.isEmpty()) {
                gmapRef.current.fitBounds(bounds);
            }
        } else if (!useGoogleMaps) {
            const avgLat = currentPts.reduce((acc, p) => acc + p.lat, 0) / currentPts.length;
            const avgLng = currentPts.reduce((acc, p) => acc + p.lng, 0) / currentPts.length;
            setOsmCenter({ lat: avgLat, lng: avgLng });
        }
    }, [focusSequence, googleReady, useGoogleMaps]);

    // OSM Fallback tile projection & polygon SVG overlay
    const { centerX, centerY, tiles } = useMemo(() => {
        const { xFloat, yFloat } = latLngToTile(osmCenter.lat, osmCenter.lng, osmZoom);
        const baseTileX = Math.floor(xFloat);
        const baseTileY = Math.floor(yFloat);
        const fracX = xFloat - baseTileX;
        const fracY = yFloat - baseTileY;

        const tileList: Array<{ x: number; y: number; dx: number; dy: number; url: string }> = [];
        for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -2; dx <= 2; dx++) {
                const n = 2 ** osmZoom;
                const tx = (((baseTileX + dx) % n) + n) % n;
                const ty = Math.min(Math.max(baseTileY + dy, 0), n - 1);
                const url =
                    osmLayer === 'satellite'
                        ? `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${osmZoom}/${ty}/${tx}`
                        : `https://tile.openstreetmap.org/${osmZoom}/${tx}/${ty}.png`;
                tileList.push({ x: tx, y: ty, dx, dy, url });
            }
        }
        return { centerX: fracX, centerY: fracY, tiles: tileList };
    }, [osmCenter, osmZoom, osmLayer]);

    const pointToOsmOffset = (pt: LatLngPoint) => {
        const c = latLngToTile(osmCenter.lat, osmCenter.lng, osmZoom);
        const p = latLngToTile(pt.lat, pt.lng, osmZoom);
        return {
            x: (p.xFloat - c.xFloat) * 256,
            y: (p.yFloat - c.yFloat) * 256,
        };
    };

    const handleOsmClick = (e: React.MouseEvent<HTMLDivElement>) => {
        if (!drawingMode || closed) return;
        const rect = osmContainerRef.current?.getBoundingClientRect();
        if (!rect) return;
        const offsetPxX = e.clientX - (rect.left + rect.width / 2);
        const offsetPxY = e.clientY - (rect.top + rect.height / 2);
        const { xFloat, yFloat } = latLngToTile(osmCenter.lat, osmCenter.lng, osmZoom);
        const nextPt = tileToLatLng(xFloat + offsetPxX / 256, yFloat + offsetPxY / 256, osmZoom);
        onPolygonChange([...points, { lat: Number(nextPt.lat.toFixed(6)), lng: Number(nextPt.lng.toFixed(6)) }], false);
    };

    const runOsmSearch = async () => {
        if (!osmSearch.trim()) return;
        try {
            const resp = await fetch(
                `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(osmSearch.trim())}`,
            );
            const data = (await resp.json()) as Array<{ lat: string; lon: string }>;
            if (Array.isArray(data) && data[0]) {
                setOsmCenter({ lat: parseFloat(data[0].lat), lng: parseFloat(data[0].lon) });
            }
        } catch {
            // ignore offline error
        }
    };

    const statusBar = (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-[#4f5a54]">
                {closed && points.length >= 3 ? (
                    <span className="inline-flex items-center gap-1 font-medium text-[#107980]">
                        <Check className="h-3.5 w-3.5" />
                        Polygon closed ({points.length} vertices){useGoogleMaps ? ' — drag handles to adjust' : ''}
                    </span>
                ) : points.length >= 3 ? (
                    <span className="font-medium text-emerald-700">
                        {points.length} points plotted — click the green first dot on the map or “Close Shape” to complete.
                    </span>
                ) : (
                    <span>
                        {points.length} / 3 minimum points plotted. Click on the map with Shape Tool active.
                    </span>
                )}
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
                {!closed && points.length >= 3 && (
                    <button
                        type="button"
                        onClick={() => onPolygonChange(points, true)}
                        className="inline-flex items-center gap-1 rounded-[6px] bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700"
                    >
                        <Check className="h-3 w-3" />
                        Close Shape
                    </button>
                )}
                {!closed && points.length > 0 && (
                    <button
                        type="button"
                        onClick={() => onPolygonChange(points.slice(0, -1), false)}
                        className="inline-flex items-center gap-1 rounded-[6px] border border-[#dce3ea] bg-white px-2.5 py-1 text-[11px] font-medium text-[#334257] hover:bg-[#f7f9fb]"
                    >
                        <Undo2 className="h-3 w-3" />
                        Undo Point
                    </button>
                )}
                {points.length > 0 && (
                    <button
                        type="button"
                        onClick={() => {
                            onPolygonChange([], false);
                            setDrawingMode(true);
                        }}
                        className="inline-flex items-center gap-1 rounded-[6px] border border-[#dce3ea] bg-white px-2.5 py-1 text-[11px] font-medium text-rose-600 hover:bg-rose-50"
                    >
                        <RotateCcw className="h-3 w-3" />
                        Clear Map
                    </button>
                )}
            </div>
        </div>
    );

    if (useGoogleMaps) {
        return (
            <div>
                <div className="relative h-[320px] w-full overflow-hidden rounded-[10px] border border-[#dce3ea] bg-[#eef4f3]">
                    <div ref={gmapContainerRef} id="map-canvas" className="h-full w-full" />
                </div>
                {statusBar}
            </div>
        );
    }

    return (
        <div>
            <div className="relative h-[320px] w-full overflow-hidden rounded-[10px] border border-[#dce3ea] bg-[#eef4f3] select-none">
                <div
                    ref={osmContainerRef}
                    onClick={handleOsmClick}
                    className={`relative h-full w-full overflow-hidden ${drawingMode && !closed ? 'cursor-crosshair' : 'cursor-grab'}`}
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
                                    key={`${osmLayer}-${osmZoom}-${t.x}-${t.y}`}
                                    src={t.url}
                                    alt=""
                                    draggable={false}
                                    onError={() => setTileErrorCount((c) => c + 1)}
                                    style={{ left: leftExpr, top: topExpr, width: 256, height: 256 }}
                                    className="pointer-events-none absolute max-w-none"
                                />
                            );
                        })}

                    {/* SVG Polygon & Vertices Overlay centered at 50% 50% */}
                    <svg className="pointer-events-none absolute inset-0 h-full w-full overflow-visible">
                        <g transform="translate(0,0)" style={{ transform: 'translate(50%, 50%)' }}>
                            {existingZones.map((ez) => {
                                if (editingZoneId !== null && ez.id === editingZoneId) return null;
                                if (!ez.points || ez.points.length < 3) return null;
                                const pts = ez.points
                                    .map((p) => {
                                        const off = pointToOsmOffset(p);
                                        return `${off.x},${off.y}`;
                                    })
                                    .join(' ');
                                return (
                                    <polygon
                                        key={ez.id}
                                        points={pts}
                                        fill="rgba(239, 68, 68, 0.08)"
                                        stroke="rgba(239, 68, 68, 0.5)"
                                        strokeWidth="1.5"
                                    />
                                );
                            })}

                            {points.length >= 2 && !closed && (
                                <polyline
                                    points={points
                                        .map((p) => {
                                            const off = pointToOsmOffset(p);
                                            return `${off.x},${off.y}`;
                                        })
                                        .join(' ')}
                                    fill="none"
                                    stroke="#ef4444"
                                    strokeWidth="2.5"
                                />
                            )}

                            {points.length >= 3 && closed && (
                                <polygon
                                    points={points
                                        .map((p) => {
                                            const off = pointToOsmOffset(p);
                                            return `${off.x},${off.y}`;
                                        })
                                        .join(' ')}
                                    fill="rgba(16, 121, 128, 0.18)"
                                    stroke="#107980"
                                    strokeWidth="2.5"
                                />
                            )}
                        </g>
                    </svg>

                    {/* Vertex Dots */}
                    {!closed &&
                        points.map((pt, idx) => {
                            const off = pointToOsmOffset(pt);
                            const canClose = idx === 0 && points.length >= 3;
                            return (
                                <button
                                    key={`${idx}-${pt.lat}-${pt.lng}`}
                                    type="button"
                                    onClick={(ev) => {
                                        ev.stopPropagation();
                                        if (canClose) {
                                            onPolygonChange(points, true);
                                        }
                                    }}
                                    title={canClose ? 'Click to close polygon' : `Vertex ${idx + 1}`}
                                    style={{
                                        left: `calc(50% + ${off.x}px)`,
                                        top: `calc(50% + ${off.y}px)`,
                                    }}
                                    className={`absolute z-10 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow ${
                                        canClose
                                            ? 'h-4 w-4 cursor-pointer bg-emerald-500 ring-2 ring-emerald-200'
                                            : 'h-2.5 w-2.5 bg-red-500'
                                    }`}
                                />
                            );
                        })}
                </div>

                {/* Top Left: Map | Satellite + Search + Hand/Shape Toolbar */}
                <div className="absolute left-3 top-3 z-20 flex flex-col gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                        <div className="inline-flex overflow-hidden rounded-[6px] border border-[#dce3ea] bg-white shadow-sm">
                            <button
                                type="button"
                                onClick={() => setOsmLayer('map')}
                                className={`px-3 py-1.5 text-xs font-semibold ${
                                    osmLayer === 'map' ? 'bg-white text-[#1a2420]' : 'bg-[#f7f9fb] text-[#7a879b]'
                                }`}
                            >
                                Map
                            </button>
                            <button
                                type="button"
                                onClick={() => setOsmLayer('satellite')}
                                className={`border-l border-[#eaeeec] px-3 py-1.5 text-xs font-medium ${
                                    osmLayer === 'satellite' ? 'bg-white font-semibold text-[#1a2420]' : 'bg-[#f7f9fb] text-[#7a879b]'
                                }`}
                            >
                                Satellite
                            </button>
                        </div>

                        <div className="flex h-[32px] w-[195px] items-center gap-1.5 rounded-[6px] border border-[#dce3ea] bg-white px-2.5 shadow-sm">
                            <Search className="h-3.5 w-3.5 shrink-0 text-[#7a879b]" />
                            <input
                                type="text"
                                value={osmSearch}
                                onChange={(e) => setOsmSearch(e.target.value)}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                        e.preventDefault();
                                        void runOsmSearch();
                                    }
                                }}
                                placeholder="Search here.."
                                className="w-full border-0 bg-transparent p-0 text-xs text-[#334257] placeholder:text-[#7a879b] focus:outline-none"
                            />
                        </div>
                    </div>

                    <div className="inline-flex w-fit overflow-hidden rounded-[6px] border border-[#dce3ea] bg-white shadow-sm">
                        <button
                            type="button"
                            onClick={() => setDrawingMode(false)}
                            title="Hand Tool — pan map"
                            className={`grid h-8 w-8 place-items-center ${
                                !drawingMode ? 'bg-[#e3f1f2] text-[#107980]' : 'bg-white text-[#4f5a54]'
                            }`}
                        >
                            <Hand className="h-4 w-4" />
                        </button>
                        <button
                            type="button"
                            onClick={() => setDrawingMode(true)}
                            title="Shape Tool — click map to plot dots"
                            className={`grid h-8 w-8 place-items-center border-l border-[#eaeeec] ${
                                drawingMode ? 'bg-[#e3f1f2] text-[#107980]' : 'bg-white text-[#4f5a54]'
                            }`}
                        >
                            <Pentagon className="h-4 w-4" />
                        </button>
                    </div>
                </div>

                {/* Zoom +/- */}
                <div className="absolute bottom-3 right-3 z-20 flex flex-col overflow-hidden rounded-[6px] border border-[#dce3ea] bg-white shadow-sm">
                    <button
                        type="button"
                        onClick={() => setOsmZoom((z) => Math.min(18, z + 1))}
                        aria-label="Zoom in"
                        className="grid h-7 w-7 place-items-center text-[#4f5a54] hover:bg-[#f7f9fb]"
                    >
                        <Plus className="h-3.5 w-3.5" />
                    </button>
                    <button
                        type="button"
                        onClick={() => setOsmZoom((z) => Math.max(3, z - 1))}
                        aria-label="Zoom out"
                        className="grid h-7 w-7 place-items-center border-t border-[#eaeeec] text-[#4f5a54] hover:bg-[#f7f9fb]"
                    >
                        <Minus className="h-3.5 w-3.5" />
                    </button>
                </div>
            </div>
            {statusBar}
        </div>
    );
}
