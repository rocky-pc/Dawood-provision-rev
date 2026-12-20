import { Head, Link, useForm } from '@inertiajs/react';
import { ArrowLeft, Save } from 'lucide-react';
import type { FormEvent } from 'react';
import { FormField, FormSection } from '@/components/ui/FormSection';
import { useToast } from '@/components/ui/ToastProvider';
import { AdminShell } from '@/layouts/AdminShell';

interface CustomerSettingsProps {
    settings?: Record<string, string | number | boolean | null>;
    data?: Record<string, string | number | boolean | null>;
}

function SettingsContent({ settings, data = {} }: CustomerSettingsProps) {
    const resolved = settings ?? data;
    const toast = useToast();

    const form = useForm({
        wallet_status: Boolean(Number(resolved.wallet_status ?? 1)),
        wallet_add_refund: Boolean(Number(resolved.wallet_add_refund ?? 1)),
        add_fund_status: Boolean(Number(resolved.add_fund_status ?? 1)),
        loyalty_point_status: Boolean(Number(resolved.loyalty_point_status ?? 1)),
        loyalty_point_exchange_rate: String(resolved.loyalty_point_exchange_rate ?? 100),
        loyalty_point_item_purchase_point: String(resolved.loyalty_point_item_purchase_point ?? 1),
        loyalty_point_minimum_point: String(resolved.loyalty_point_minimum_point ?? 100),
        ref_earning_status: Boolean(Number(resolved.ref_earning_status ?? 1)),
        ref_earning_exchange_rate: String(resolved.ref_earning_exchange_rate ?? 5),
        new_customer_discount_status: Boolean(Number(resolved.new_customer_discount_status ?? 0)),
        new_customer_discount_amount_type: String(resolved.new_customer_discount_amount_type ?? 'percentage'),
        new_customer_discount_amount: String(resolved.new_customer_discount_amount ?? 10),
        new_customer_discount_amount_validity: String(resolved.new_customer_discount_amount_validity ?? 30),
        new_customer_discount_validity_type: String(resolved.new_customer_discount_validity_type ?? 'day'),
        pro_member_status: Boolean(Number(resolved.pro_member_status ?? 1)),
        guest_checkout_status: Boolean(Number(resolved.guest_checkout_status ?? 1)),
        customer_personalization_status: Boolean(Number(resolved.customer_personalization_status ?? 1)),
    });

    const submit = (e: FormEvent) => {
        e.preventDefault();
        form.post('/admin/users/customer/settings', {
            preserveScroll: true,
            onSuccess: () => toast.success('Settings saved', 'Customer wallet, loyalty, and referral rules updated.'),
        });
    };

    return (
        <form onSubmit={submit} className="space-y-5">
            <FormSection title="Customer Wallet Configuration" columns={3}>
                <label className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 cursor-pointer">
                    <span className="text-sm font-medium text-slate-800">Enable Customer Wallet</span>
                    <input
                        type="checkbox"
                        checked={form.data.wallet_status}
                        onChange={(e) => form.setData('wallet_status', e.target.checked)}
                        className="h-4 w-4 rounded border-slate-300 text-teal-700"
                    />
                </label>
                <label className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 cursor-pointer">
                    <span className="text-sm font-medium text-slate-800">Refund to Wallet</span>
                    <input
                        type="checkbox"
                        checked={form.data.wallet_add_refund}
                        onChange={(e) => form.setData('wallet_add_refund', e.target.checked)}
                        className="h-4 w-4 rounded border-slate-300 text-teal-700"
                    />
                </label>
                <label className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 cursor-pointer">
                    <span className="text-sm font-medium text-slate-800">Allow Customer Top-Up</span>
                    <input
                        type="checkbox"
                        checked={form.data.add_fund_status}
                        onChange={(e) => form.setData('add_fund_status', e.target.checked)}
                        className="h-4 w-4 rounded border-slate-300 text-teal-700"
                    />
                </label>
            </FormSection>

            <FormSection title="Loyalty Points Rules" columns={3}>
                <div className="md:col-span-3">
                    <label className="inline-flex items-center gap-2.5 cursor-pointer">
                        <input
                            type="checkbox"
                            checked={form.data.loyalty_point_status}
                            onChange={(e) => form.setData('loyalty_point_status', e.target.checked)}
                            className="h-4 w-4 rounded border-slate-300 text-teal-700"
                        />
                        <span className="text-sm font-medium text-slate-800">Enable Customer Loyalty Points Program</span>
                    </label>
                </div>

                <FormField
                    name="loyalty_point_exchange_rate"
                    label="Points per S$1 Wallet Credit"
                    error={form.errors.loyalty_point_exchange_rate}
                >
                    <input
                        id="loyalty_point_exchange_rate"
                        type="number"
                        step="1"
                        min="1"
                        value={form.data.loyalty_point_exchange_rate}
                        onChange={(e) => form.setData('loyalty_point_exchange_rate', e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                </FormField>

                <FormField
                    name="loyalty_point_item_purchase_point"
                    label="Points Earned (%) per Order"
                    error={form.errors.loyalty_point_item_purchase_point}
                >
                    <input
                        id="loyalty_point_item_purchase_point"
                        type="number"
                        step="0.01"
                        min="0"
                        value={form.data.loyalty_point_item_purchase_point}
                        onChange={(e) => form.setData('loyalty_point_item_purchase_point', e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                </FormField>

                <FormField
                    name="loyalty_point_minimum_point"
                    label="Minimum Points Required to Convert"
                    error={form.errors.loyalty_point_minimum_point}
                >
                    <input
                        id="loyalty_point_minimum_point"
                        type="number"
                        min="1"
                        value={form.data.loyalty_point_minimum_point}
                        onChange={(e) => form.setData('loyalty_point_minimum_point', e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                </FormField>
            </FormSection>

            <FormSection title="Customer Referral & Onboarding Discount" columns={3}>
                <div className="md:col-span-3 flex flex-wrap gap-6">
                    <label className="inline-flex items-center gap-2.5 cursor-pointer">
                        <input
                            type="checkbox"
                            checked={form.data.ref_earning_status}
                            onChange={(e) => form.setData('ref_earning_status', e.target.checked)}
                            className="h-4 w-4 rounded border-slate-300 text-teal-700"
                        />
                        <span className="text-sm font-medium text-slate-800">Enable Customer Referral Earnings</span>
                    </label>
                    <label className="inline-flex items-center gap-2.5 cursor-pointer">
                        <input
                            type="checkbox"
                            checked={form.data.new_customer_discount_status}
                            onChange={(e) => form.setData('new_customer_discount_status', e.target.checked)}
                            className="h-4 w-4 rounded border-slate-300 text-teal-700"
                        />
                        <span className="text-sm font-medium text-slate-800">Enable New Customer Welcome Discount</span>
                    </label>
                    <label className="inline-flex items-center gap-2.5 cursor-pointer">
                        <input
                            type="checkbox"
                            checked={form.data.guest_checkout_status}
                            onChange={(e) => form.setData('guest_checkout_status', e.target.checked)}
                            className="h-4 w-4 rounded border-slate-300 text-teal-700"
                        />
                        <span className="text-sm font-medium text-slate-800">Allow Guest Checkout</span>
                    </label>
                </div>

                <FormField
                    name="ref_earning_exchange_rate"
                    label="Referral Reward per Sign-Up Order (S$)"
                    error={form.errors.ref_earning_exchange_rate}
                >
                    <input
                        id="ref_earning_exchange_rate"
                        type="number"
                        step="0.01"
                        min="0"
                        value={form.data.ref_earning_exchange_rate}
                        onChange={(e) => form.setData('ref_earning_exchange_rate', e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                </FormField>

                <FormField name="new_customer_discount_amount_type" label="Welcome Discount Type">
                    <select
                        id="new_customer_discount_amount_type"
                        value={form.data.new_customer_discount_amount_type}
                        onChange={(e) => form.setData('new_customer_discount_amount_type', e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    >
                        <option value="percentage">Percentage (%)</option>
                        <option value="amount">Fixed Amount (S$)</option>
                    </select>
                </FormField>

                <FormField name="new_customer_discount_amount" label="Welcome Discount Value">
                    <input
                        id="new_customer_discount_amount"
                        type="number"
                        step="0.01"
                        min="0"
                        value={form.data.new_customer_discount_amount}
                        onChange={(e) => form.setData('new_customer_discount_amount', e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                </FormField>
            </FormSection>

            <div className="flex items-center justify-end gap-2">
                <button
                    type="submit"
                    disabled={form.processing}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-5 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                >
                    <Save className="h-4 w-4" />
                    {form.processing ? 'Saving...' : 'Save Customer Settings'}
                </button>
            </div>
        </form>
    );
}

export default function Settings(props: CustomerSettingsProps) {
    return (
        <AdminShell
            title="Customer Wallet, Loyalty & Referral Settings"
            subtitle="Control customer wallet credits, loyalty exchange rates, referral payouts, and welcome discounts."
            actions={
                <Link
                    href="/admin/users/customer/list"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Back to Customers
                </Link>
            }
        >
            <Head title="Customer Settings" />
            <SettingsContent {...props} />
        </AdminShell>
    );
}
