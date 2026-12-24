export interface GoogleMapsLatLng {
    lat: () => number;
    lng: () => number;
}

export interface GoogleMapsMvcArray<T = GoogleMapsLatLng> {
    getArray: () => T[];
    getLength: () => number;
    push: (item: T) => number;
    pop: () => T | undefined;
    clear: () => void;
    addListener?: (event: string, cb: () => void) => { remove: () => void };
}

export interface GoogleMapsGeocoderResult {
    formatted_address?: string;
    geometry?: {
        location?: GoogleMapsLatLng;
    };
}

export interface GoogleMapsPlaceResult {
    name?: string;
    formatted_address?: string;
    geometry?: {
        location?: GoogleMapsLatLng;
        viewport?: unknown;
    };
}

export interface GoogleMapsMapInstance {
    panTo: (pos: { lat: number; lng: number } | GoogleMapsLatLng) => void;
    fitBounds: (bounds: unknown) => void;
    setCenter: (pos: { lat: number; lng: number } | GoogleMapsLatLng) => void;
    setZoom: (zoom: number) => void;
    setOptions: (opts: Record<string, unknown>) => void;
    getBounds: () => unknown;
    addListener: (event: string, cb: (...args: unknown[]) => void) => { remove: () => void };
    controls: Record<number, { push: (el: HTMLElement) => void }>;
}

export interface GoogleMapsMarkerInstance {
    setPosition: (pos: { lat: number; lng: number } | GoogleMapsLatLng) => void;
    setMap: (map: GoogleMapsMapInstance | null) => void;
    getPosition: () => GoogleMapsLatLng | null;
    addListener: (event: string, cb: () => void) => { remove: () => void };
}

export interface GoogleMapsPolylineInstance {
    setMap: (map: GoogleMapsMapInstance | null) => void;
    getPath: () => GoogleMapsMvcArray<GoogleMapsLatLng>;
    setPath: (path: Array<{ lat: number; lng: number }> | GoogleMapsLatLng[]) => void;
}

export interface GoogleMapsPolygonInstance {
    setMap: (map: GoogleMapsMapInstance | null) => void;
    getPath: () => GoogleMapsMvcArray<GoogleMapsLatLng>;
    setPaths: (paths: Array<{ lat: number; lng: number }> | GoogleMapsLatLng[]) => void;
}

export interface GoogleMapsSearchBoxInstance {
    setBounds: (bounds: unknown) => void;
    getPlaces: () => GoogleMapsPlaceResult[] | undefined;
    addListener: (event: string, cb: () => void) => { remove: () => void };
}

export interface GoogleMapsApi {
    maps: {
        Map: new (el: HTMLElement, opts: Record<string, unknown>) => GoogleMapsMapInstance;
        LatLng: new (lat: number, lng: number) => GoogleMapsLatLng;
        LatLngBounds: new () => {
            extend: (pos: { lat: number; lng: number } | GoogleMapsLatLng) => void;
            isEmpty: () => boolean;
        };
        Marker: new (opts: Record<string, unknown>) => GoogleMapsMarkerInstance;
        Polyline: new (opts: Record<string, unknown>) => GoogleMapsPolylineInstance;
        Polygon: new (opts: Record<string, unknown>) => GoogleMapsPolygonInstance;
        SymbolPath?: {
            CIRCLE: number;
        };
        event: {
            addListener: (target: unknown, event: string, cb: (...args: unknown[]) => void) => { remove: () => void };
        };
        Geocoder: new () => {
            geocode: (
                req: { location?: { lat: number; lng: number }; address?: string },
                cb: (results: GoogleMapsGeocoderResult[] | null, status: string) => void,
            ) => void;
        };
        ControlPosition: {
            TOP_LEFT: number;
            TOP_CENTER: number;
            LEFT_TOP: number;
            RIGHT_TOP: number;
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

export function loadGoogleMapsScript(apiKey: string): Promise<GoogleMapsApi> {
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
