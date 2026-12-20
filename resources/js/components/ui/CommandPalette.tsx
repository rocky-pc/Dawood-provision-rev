import { router } from '@inertiajs/react';
import axios from 'axios';
import { Command, CornerDownLeft, Search, X } from 'lucide-react';
import { useEffect, useState } from 'react';

export interface SearchHit {
    title: string;
    subtitle: string;
    url: string;
    category: string;
}

interface CommandPaletteProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
}

export function CommandPalette({ open, onOpenChange }: CommandPaletteProps) {
    const [query, setQuery] = useState('');
    const [results, setResults] = useState<SearchHit[]>([]);
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
                e.preventDefault();
                onOpenChange(!open);
            } else if (e.key === 'Escape' && open) {
                onOpenChange(false);
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [open, onOpenChange]);

    useEffect(() => {
        if (!open) return;
        const timer = window.setTimeout(async () => {
            setLoading(true);
            try {
                const { data } = await axios.post<{ results: SearchHit[] }>('/admin/search-routing', { query });
                setResults(data.results ?? []);
            } catch {
                setResults([]);
            } finally {
                setLoading(false);
            }
        }, 180);

        return () => window.clearTimeout(timer);
    }, [query, open]);

    if (!open) return null;

    const handleNavigate = (hit: SearchHit) => {
        onOpenChange(false);
        void axios.post('/admin/store-clicked-route', { title: hit.title, url: hit.url }).catch(() => {});
        router.visit(hit.url);
    };

    return (
        <div className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/50 pt-20 p-4">
            <div className="w-full max-w-xl rounded-xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
                <div className="flex items-center gap-3 border-b border-slate-200 px-4 py-3">
                    <Search className="h-4 w-4 text-slate-400 shrink-0" />
                    <input
                        autoFocus
                        type="text"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        placeholder="Search routes, orders, stores, items, customers..."
                        className="flex-1 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
                    />
                    <button
                        type="button"
                        onClick={() => onOpenChange(false)}
                        className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                    >
                        <X className="h-4 w-4" />
                    </button>
                </div>

                <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                    {loading ? (
                        <div className="p-6 text-center text-xs text-slate-500">Searching permitted routes and records...</div>
                    ) : results.length === 0 ? (
                        <div className="p-6 text-center text-xs text-slate-500">
                            <Command className="mx-auto mb-2 h-5 w-5 text-slate-300" />
                            No matching pages or records found.
                        </div>
                    ) : (
                        results.map((hit, idx) => (
                            <button
                                key={`${hit.url}-${idx}`}
                                type="button"
                                onClick={() => handleNavigate(hit)}
                                className="w-full flex items-center justify-between px-4 py-2.5 text-left hover:bg-teal-50/60 transition-colors"
                            >
                                <div>
                                    <p className="text-sm font-medium text-slate-900">{hit.title}</p>
                                    <p className="text-xs text-slate-500">
                                        {hit.category} · {hit.subtitle}
                                    </p>
                                </div>
                                <CornerDownLeft className="h-3.5 w-3.5 text-slate-400" />
                            </button>
                        ))
                    )}
                </div>
            </div>
        </div>
    );
}
