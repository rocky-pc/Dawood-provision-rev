import { Head, Link, useForm } from '@inertiajs/react';
import axios from 'axios';
import { ArrowRight, Gift, PlusCircle, Wallet } from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { FormField, FormSection } from '@/components/ui/FormSection';
import { useToast } from '@/components/ui/ToastProvider';
import { AdminShell } from '@/layouts/AdminShell';
import { formatCurrency } from '@/lib/format';

interface CustomerOption {
    id: number;
    f_name?: string | null;
    l_name?: string | null;
    phone?: string | null;
    email?: string | null;
    wallet_balance?: number;
}

interface BonusRule {
    id: number;
    title: string;
    bonus_type: 'percentage' | 'amount' | string;
    bonus_amount: number;
    minimum_add_amount: number;
    maximum_bonus_amount: number;
    start_date?: string | null;
    end_date?: string | null;
    status: boolean;
}

interface WalletAddFundProps {
    walletEnabled?: boolean;
    customers?: CustomerOption[];
    activeBonuses?: BonusRule[];
    bonuses?: BonusRule[];
    selectedCustomerId?: number | string | null;
}

function extractAxiosError(err: unknown, fallback: string): string {
    if (axios.isAxiosError(err)) {
        const data = err.response?.data as { message?: string } | undefined;
        if (data?.message) return data.message;
    }
    return err instanceof Error ? err.message : fallback;
}

function WalletAddFundContent({
    walletEnabled = true,
    customers = [],
    activeBonuses,
    bonuses,
    selectedCustomerId,
}: WalletAddFundProps) {
    const bonusList = activeBonuses ?? bonuses ?? [];
    const toast = useToast();
    const [customerBalance, setCustomerBalance] = useState<number | null>(null);
    const [customerInfo, setCustomerInfo] = useState<{ name?: string; phone?: string; email?: string } | null>(null);
    const [submitting, setSubmitting] = useState(false);

    const form = useForm({
        customer_id: selectedCustomerId ? String(selectedCustomerId) : customers[0]?.id ? String(customers[0].id) : '',
        amount: '',
        reference: '',
    });

    useEffect(() => {
        if (!form.data.customer_id) {
            setCustomerBalance(null);
            setCustomerInfo(null);
            return;
        }
        const local = customers.find((c) => String(c.id) === form.data.customer_id);
        if (local) {
            setCustomerBalance(local.wallet_balance ?? 0);
            setCustomerInfo({
                name: `${local.f_name ?? ''} ${local.l_name ?? ''}`.trim(),
                phone: local.phone ?? '',
                email: local.email ?? '',
            });
        }
    }, [form.data.customer_id, customers]);

    const amountNum = Number(form.data.amount || 0);

    const matchedBonus = useMemo(() => {
        if (!Number.isFinite(amountNum) || amountNum <= 0) return { bonus: 0, rule: null as BonusRule | null };
        const eligible = bonusList
            .filter((b) => b.status && amountNum >= b.minimum_add_amount)
            .map((b) => {
                const raw = b.bonus_type === 'percentage' ? (amountNum * b.bonus_amount) / 100 : b.bonus_amount;
                const capped = b.maximum_bonus_amount > 0 ? Math.min(raw, b.maximum_bonus_amount) : raw;
                return { rule: b, bonus: Math.max(0, capped) };
            })
            .sort((a, b) => b.bonus - a.bonus);

        return eligible[0] ?? { bonus: 0, rule: null };
    }, [amountNum, bonusList]);

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        if (!form.data.customer_id || amountNum <= 0) {
            toast.error('Invalid input', 'Select a customer and enter a valid positive amount.');
            return;
        }
        setSubmitting(true);
        try {
            const { data } = await axios.post<{ message?: string }>('/admin/users/customer/wallet/add-fund', {
                customer_id: form.data.customer_id,
                amount: amountNum,
                reference: form.data.reference,
            });
            toast.success('Wallet credited', data?.message ?? 'Fund added successfully.');
            form.setData({ ...form.data, amount: '', reference: '' });
            const nextBal = (customerBalance ?? 0) + amountNum + matchedBonus.bonus;
            setCustomerBalance(nextBal);
        } catch (err) {
            toast.error('Add fund failed', extractAxiosError(err, 'Unable to credit customer wallet.'));
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <form onSubmit={submit} className="lg:col-span-2 space-y-4">
                <FormSection
                    title="Credit Customer Wallet"
                    description="Manually top up a customer's wallet balance. Active wallet bonus rules are applied automatically."
                    columns={2}
                >
                    <FormField name="customer_id" label="Select Customer" required className="md:col-span-2">
                        <select
                            id="customer_id"
                            required
                            value={form.data.customer_id}
                            onChange={(e) => form.setData('customer_id', e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                        >
                            <option value="">Choose a customer...</option>
                            {customers.map((c) => (
                                <option key={c.id} value={c.id}>
                                    {`${c.f_name ?? ''} ${c.l_name ?? ''}`.trim()} ({c.phone ?? c.email ?? `#${c.id}`})
                                </option>
                            ))}
                        </select>
                    </FormField>

                    <FormField name="amount" label="Amount (S$)" required>
                        <input
                            id="amount"
                            type="number"
                            step="0.01"
                            min="0.01"
                            required
                            value={form.data.amount}
                            onChange={(e) => form.setData('amount', e.target.value)}
                            placeholder="50.00"
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums focus:border-teal-700 focus:outline-none"
                        />
                    </FormField>

                    <FormField name="reference" label="Reference / Note (Optional)">
                        <input
                            id="reference"
                            type="text"
                            value={form.data.reference}
                            onChange={(e) => form.setData('reference', e.target.value)}
                            placeholder="e.g. Goodwill credit for order #1042"
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                        />
                    </FormField>

                    <div className="md:col-span-2 flex items-center justify-end gap-2 pt-2">
                        <Link
                            href="/admin/users/customer/wallet/report"
                            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                            View Wallet Ledger
                        </Link>
                        <button
                            type="submit"
                            disabled={submitting || !walletEnabled}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-5 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                        >
                            <PlusCircle className="h-4 w-4" />
                            {submitting ? 'Crediting...' : 'Add Fund to Wallet'}
                        </button>
                    </div>
                </FormSection>
            </form>

            {/* Live Bonus & Balance Preview */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
                <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
                    <Wallet className="h-4 w-4 text-teal-700" />
                    <h3 className="text-sm font-semibold text-slate-900">Credit & Bonus Preview</h3>
                </div>

                {customerInfo ? (
                    <div className="rounded-lg bg-slate-50 p-3 text-xs">
                        <p className="font-semibold text-slate-900">{customerInfo.name || 'Selected Customer'}</p>
                        <p className="text-slate-500">
                            {customerInfo.phone} · {customerInfo.email}
                        </p>
                        <p className="mt-2 text-slate-600">
                            Current Balance:{' '}
                            <strong className="text-slate-900 tabular-nums">{formatCurrency(customerBalance ?? 0)}</strong>
                        </p>
                    </div>
                ) : (
                    <p className="text-xs text-slate-500">Select a customer to inspect current balance.</p>
                )}

                <div className="space-y-2.5 text-xs border-t border-slate-100 pt-3">
                    <div className="flex justify-between">
                        <span className="text-slate-600">Principal Top-Up</span>
                        <span className="font-semibold tabular-nums">{formatCurrency(amountNum)}</span>
                    </div>
                    <div className="flex justify-between items-center">
                        <span className="inline-flex items-center gap-1 text-emerald-700">
                            <Gift className="h-3.5 w-3.5" />
                            Bonus ({matchedBonus.rule ? matchedBonus.rule.title : 'None matched'})
                        </span>
                        <span className="font-semibold text-emerald-700 tabular-nums">
                            +{formatCurrency(matchedBonus.bonus)}
                        </span>
                    </div>
                    <div className="flex justify-between border-t border-slate-200 pt-2.5 text-sm font-bold text-slate-900">
                        <span>Total Credit</span>
                        <span className="tabular-nums text-teal-700">
                            {formatCurrency(amountNum + matchedBonus.bonus)}
                        </span>
                    </div>
                    {customerBalance !== null && (
                        <div className="flex items-center justify-between rounded-lg bg-teal-50 px-3 py-2 text-xs text-teal-900">
                            <span>Projected Balance</span>
                            <span className="inline-flex items-center gap-1 font-bold tabular-nums">
                                <ArrowRight className="h-3 w-3" />
                                {formatCurrency(customerBalance + amountNum + matchedBonus.bonus)}
                            </span>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}

export default function WalletAddFund(props: WalletAddFundProps) {
    return (
        <AdminShell
            title="Customer Wallet — Add Fund"
            subtitle="Credit customer wallet balances with real-time promotional bonus preview."
        >
            <Head title="Add Wallet Fund" />
            <WalletAddFundContent {...props} />
        </AdminShell>
    );
}
