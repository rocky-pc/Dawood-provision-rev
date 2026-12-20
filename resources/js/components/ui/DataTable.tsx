import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, Search } from 'lucide-react';
import type { ReactNode } from 'react';

export interface ColumnDef<T> {
    id: string;
    header: string;
    accessor?: keyof T | ((row: T) => ReactNode);
    sortable?: boolean;
    align?: 'left' | 'center' | 'right';
    width?: string;
}

export interface DataTableProps<T extends { id: string | number }> {
    columns: ColumnDef<T>[];
    data: T[];
    pagination?: {
        currentPage: number;
        perPage: number;
        total: number;
        lastPage?: number;
        onPageChange: (page: number) => void;
    };
    sorting?: { key: string; direction: 'asc' | 'desc'; onSort: (key: string) => void };
    search?: { value: string; placeholder?: string; onChange: (q: string) => void };
    selection?: {
        selectedIds: Array<T['id']>;
        onSelectionChange: (ids: Array<T['id']>) => void;
        bulkActions?: Array<{ label: string; icon?: ReactNode; variant?: 'default' | 'danger'; onClick: (ids: Array<T['id']>) => void }>;
    };
    toolbarSlot?: ReactNode;
    loading?: boolean;
    emptyState?: { icon?: ReactNode; title: string; description?: string; action?: ReactNode };
}

export function DataTable<T extends { id: string | number }>({
    columns,
    data,
    pagination,
    sorting,
    search,
    selection,
    toolbarSlot,
    loading = false,
    emptyState,
}: DataTableProps<T>) {
    const allSelected = data.length > 0 && selection ? data.every((r) => selection.selectedIds.includes(r.id)) : false;

    const toggleAll = () => {
        if (!selection) return;
        if (allSelected) {
            selection.onSelectionChange([]);
        } else {
            selection.onSelectionChange(data.map((r) => r.id));
        }
    };

    const toggleOne = (id: T['id']) => {
        if (!selection) return;
        if (selection.selectedIds.includes(id)) {
            selection.onSelectionChange(selection.selectedIds.filter((x) => x !== id));
        } else {
            selection.onSelectionChange([...selection.selectedIds, id]);
        }
    };

    const totalPages = pagination
        ? pagination.lastPage ?? Math.max(1, Math.ceil(pagination.total / Math.max(1, pagination.perPage)))
        : 1;

    return (
        <div className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
            {(search || toolbarSlot || (selection && selection.selectedIds.length > 0)) && (
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 bg-slate-50/50">
                    <div className="flex items-center gap-3 flex-1 min-w-[220px]">
                        {search && (
                            <div className="relative w-full max-w-xs">
                                <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                                <input
                                    type="search"
                                    value={search.value}
                                    onChange={(e) => search.onChange(e.target.value)}
                                    placeholder={search.placeholder ?? 'Search...'}
                                    className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-1.5 text-sm focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                                />
                            </div>
                        )}
                        {selection && selection.selectedIds.length > 0 && selection.bulkActions && (
                            <div className="flex items-center gap-2">
                                <span className="text-xs font-medium text-teal-800 bg-teal-50 px-2.5 py-1 rounded-md">
                                    {selection.selectedIds.length} selected
                                </span>
                                {selection.bulkActions.map((act, idx) => (
                                    <button
                                        key={idx}
                                        type="button"
                                        onClick={() => act.onClick(selection.selectedIds)}
                                        className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium ${
                                            act.variant === 'danger'
                                                ? 'bg-rose-600 text-white hover:bg-rose-700'
                                                : 'bg-slate-900 text-white hover:bg-slate-800'
                                        }`}
                                    >
                                        {act.icon}
                                        {act.label}
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>
                    {toolbarSlot && <div className="flex items-center gap-2">{toolbarSlot}</div>}
                </div>
            )}

            <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200 text-sm">
                    <thead className="bg-slate-50">
                        <tr>
                            {selection && (
                                <th className="w-10 px-4 py-3 text-left">
                                    <input
                                        type="checkbox"
                                        checked={allSelected}
                                        onChange={toggleAll}
                                        aria-label="Select all rows"
                                        className="h-4 w-4 rounded border-slate-300 text-teal-700 focus:ring-teal-700"
                                    />
                                </th>
                            )}
                            {columns.map((col) => {
                                const alignCls =
                                    col.align === 'right'
                                        ? 'text-right'
                                        : col.align === 'center'
                                          ? 'text-center'
                                          : 'text-left';
                                return (
                                    <th
                                        key={col.id}
                                        style={col.width ? { width: col.width } : undefined}
                                        className={`px-4 py-3 text-xs font-semibold uppercase tracking-wider text-slate-500 ${alignCls}`}
                                    >
                                        {col.sortable && sorting ? (
                                            <button
                                                type="button"
                                                onClick={() => sorting.onSort(col.id)}
                                                className="inline-flex items-center gap-1 hover:text-slate-900"
                                            >
                                                {col.header}
                                                {sorting.key === col.id ? (
                                                    sorting.direction === 'asc' ? (
                                                        <ArrowUp className="h-3.5 w-3.5 text-teal-700" />
                                                    ) : (
                                                        <ArrowDown className="h-3.5 w-3.5 text-teal-700" />
                                                    )
                                                ) : (
                                                    <ArrowUpDown className="h-3.5 w-3.5 text-slate-400" />
                                                )}
                                            </button>
                                        ) : (
                                            col.header
                                        )}
                                    </th>
                                );
                            })}
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 bg-white">
                        {loading ? (
                            Array.from({ length: 5 }).map((_, i) => (
                                <tr key={i}>
                                    {selection && <td className="px-4 py-3"><div className="h-4 w-4 rounded bg-slate-200 animate-pulse" /></td>}
                                    {columns.map((col) => (
                                        <td key={col.id} className="px-4 py-3">
                                            <div className="h-4 w-3/4 rounded bg-slate-200 animate-pulse" />
                                        </td>
                                    ))}
                                </tr>
                            ))
                        ) : data.length === 0 ? (
                            <tr>
                                <td colSpan={columns.length + (selection ? 1 : 0)} className="px-6 py-12 text-center">
                                    <div className="mx-auto max-w-sm">
                                        {emptyState?.icon && <div className="mx-auto mb-2 flex justify-center text-slate-400">{emptyState.icon}</div>}
                                        <p className="text-sm font-semibold text-slate-800">{emptyState?.title ?? 'No records found'}</p>
                                        {emptyState?.description && <p className="mt-1 text-xs text-slate-500">{emptyState.description}</p>}
                                        {emptyState?.action && <div className="mt-4">{emptyState.action}</div>}
                                    </div>
                                </td>
                            </tr>
                        ) : (
                            data.map((row) => (
                                <tr key={row.id} className="hover:bg-slate-50/80 transition-colors">
                                    {selection && (
                                        <td className="px-4 py-3">
                                            <input
                                                type="checkbox"
                                                checked={selection.selectedIds.includes(row.id)}
                                                onChange={() => toggleOne(row.id)}
                                                aria-label={`Select row ${row.id}`}
                                                className="h-4 w-4 rounded border-slate-300 text-teal-700 focus:ring-teal-700"
                                            />
                                        </td>
                                    )}
                                    {columns.map((col) => {
                                        const alignCls =
                                            col.align === 'right'
                                                ? 'text-right'
                                                : col.align === 'center'
                                                  ? 'text-center'
                                                  : 'text-left';
                                        const content =
                                            typeof col.accessor === 'function'
                                                ? col.accessor(row)
                                                : col.accessor
                                                  ? (row[col.accessor] as ReactNode)
                                                  : null;
                                        return (
                                            <td key={col.id} className={`px-4 py-3 text-slate-700 align-middle ${alignCls}`}>
                                                {content}
                                            </td>
                                        );
                                    })}
                                </tr>
                            ))
                        )}
                    </tbody>
                </table>
            </div>

            {pagination && pagination.total > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-4 py-3 bg-white text-xs text-slate-600">
                    <span className="tabular-nums">
                        Page <strong>{pagination.currentPage}</strong> of <strong>{totalPages}</strong> ({pagination.total} total)
                    </span>
                    <div className="flex items-center gap-1.5">
                        <button
                            type="button"
                            disabled={pagination.currentPage <= 1}
                            onClick={() => pagination.onPageChange(pagination.currentPage - 1)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1.5 font-medium hover:bg-slate-50 disabled:opacity-40"
                        >
                            <ChevronLeft className="h-3.5 w-3.5" />
                            Prev
                        </button>
                        <button
                            type="button"
                            disabled={pagination.currentPage >= totalPages}
                            onClick={() => pagination.onPageChange(pagination.currentPage + 1)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1.5 font-medium hover:bg-slate-50 disabled:opacity-40"
                        >
                            Next
                            <ChevronRight className="h-3.5 w-3.5" />
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
}
