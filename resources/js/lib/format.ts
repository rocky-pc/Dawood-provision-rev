export function formatCurrency(amount: number | string | null | undefined, symbol = 'S$'): string {
    const n = Number(amount ?? 0);
    const safe = Number.isFinite(n) ? n : 0;
    return `${symbol}${safe.toFixed(2)}`;
}

export function formatDateTime(value: string | null | undefined): string {
    if (!value) return '—';
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return value;
    return d.toLocaleString('en-SG', {
        year: 'numeric',
        month: 'short',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
    });
}
