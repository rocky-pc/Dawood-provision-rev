import { Head, Link, useForm } from '@inertiajs/react';
import { ArrowLeft, BadgePercent, Save, Truck } from 'lucide-react';
import type { FormEvent } from 'react';
import { FormField, FormSection } from '@/components/ui/FormSection';
import { useToast } from '@/components/ui/ToastProvider';
import { AdminShell } from '@/layouts/AdminShell';
import type { ModuleSummary } from '@/types';

interface BenefitSettingRecord {
    id?: number;
    benefit_type: 'discount' | 'delivery_fee' | 'coupon' | string;
    module_type: string | null;
    settings: Record<string, string | number | boolean | null>;
}

interface BenefitsProps {
    flags?: Record<string, string | number | boolean | null>;
    benefitSettings?: BenefitSettingRecord[];
    modules?: ModuleSummary[];
}

interface ModuleBenefitDraft {
    discount_type: string;
    discount_value: string;
    min_order_amount: string;
    max_discount: string;
    free_delivery: boolean;
    free_delivery_min_order: string;
}

const DEFAULT_MODULES = [
    { module_type: 'grocery', module_name: 'Grocery' },
    { module_type: 'food', module_name: 'Food' },
    { module_type: 'ecommerce', module_name: 'Shop / E-Commerce' },
    { module_type: 'pharmacy', module_name: 'Pharmacy' },
    { module_type: 'parcel', module_name: 'Parcel' },
];

function BenefitsContent({ flags = {}, benefitSettings = [], modules = [] }: BenefitsProps) {
    const toast = useToast();
    const resolvedModules = modules.length > 0 ? modules : DEFAULT_MODULES;

    const initialByModule: Record<string, ModuleBenefitDraft> = {};
    for (const m of resolvedModules) {
        const disc = benefitSettings.find((b) => b.benefit_type === 'discount' && b.module_type === m.module_type);
        const deliv = benefitSettings.find((b) => b.benefit_type === 'delivery_fee' && b.module_type === m.module_type);
        initialByModule[m.module_type] = {
            discount_type: String(disc?.settings?.discount_type ?? 'percentage'),
            discount_value: String(disc?.settings?.discount_value ?? 5),
            min_order_amount: String(disc?.settings?.min_order_amount ?? 20),
            max_discount: String(disc?.settings?.max_discount ?? 10),
            free_delivery: Boolean(deliv?.settings?.free_delivery ?? m.module_type !== 'parcel'),
            free_delivery_min_order: String(deliv?.settings?.free_delivery_min_order ?? 30),
        };
    }

    const form = useForm({
        discount_status: Boolean(Number(flags.discount_status ?? 1)),
        delivery_fee_status: Boolean(Number(flags.delivery_fee_status ?? 1)),
        coupon_status: Boolean(Number(flags.coupon_status ?? 1)),
        discount_setup_mode: String(flags.discount_setup_mode ?? 'individual'),
        byModule: initialByModule,
    });

    const updateModule = (moduleType: string, patch: Partial<ModuleBenefitDraft>) => {
        form.setData('byModule', {
            ...form.data.byModule,
            [moduleType]: {
                ...form.data.byModule[moduleType],
                ...patch,
            },
        });
    };

    const submit = (e: FormEvent) => {
        e.preventDefault();
        form.transform((data) => {
            const benefits: Array<{ benefit_type: 'discount' | 'delivery_fee'; module_type: string; settings: Record<string, unknown> }> = [];
            for (const [moduleType, cfg] of Object.entries(data.byModule)) {
                benefits.push({
                    benefit_type: 'discount',
                    module_type: moduleType,
                    settings: {
                        discount_type: cfg.discount_type,
                        discount_value: Number(cfg.discount_value || 0),
                        min_order_amount: Number(cfg.min_order_amount || 0),
                        max_discount: Number(cfg.max_discount || 0),
                    },
                });
                if (moduleType !== 'parcel') {
                    benefits.push({
                        benefit_type: 'delivery_fee',
                        module_type: moduleType,
                        settings: {
                            free_delivery: cfg.free_delivery,
                            free_delivery_min_order: Number(cfg.free_delivery_min_order || 0),
                        },
                    });
                }
            }
            return {
                discount_status: data.discount_status,
                delivery_fee_status: data.delivery_fee_status,
                coupon_status: data.coupon_status,
                discount_setup_mode: data.discount_setup_mode,
                benefits,
            };
        });
        form.post('/admin/pro-customer/benefits', {
            preserveScroll: true,
            onSuccess: () => toast.success('Benefits saved', 'Per-module ProCustomer discount & delivery rules updated.'),
        });
    };

    return (
        <form onSubmit={submit} className="space-y-5">
            <FormSection title="Global ProCustomer Benefit Toggles" columns={3}>
                <label className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 cursor-pointer">
                    <span className="text-sm font-medium text-slate-800">Member Order Discounts</span>
                    <input
                        type="checkbox"
                        checked={form.data.discount_status}
                        onChange={(e) => form.setData('discount_status', e.target.checked)}
                        className="h-4 w-4 rounded border-slate-300 text-teal-700"
                    />
                </label>
                <label className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 cursor-pointer">
                    <span className="text-sm font-medium text-slate-800">Free Delivery Perks</span>
                    <input
                        type="checkbox"
                        checked={form.data.delivery_fee_status}
                        onChange={(e) => form.setData('delivery_fee_status', e.target.checked)}
                        className="h-4 w-4 rounded border-slate-300 text-teal-700"
                    />
                </label>
                <label className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 cursor-pointer">
                    <span className="text-sm font-medium text-slate-800">Exclusive Pro Coupons</span>
                    <input
                        type="checkbox"
                        checked={form.data.coupon_status}
                        onChange={(e) => form.setData('coupon_status', e.target.checked)}
                        className="h-4 w-4 rounded border-slate-300 text-teal-700"
                    />
                </label>
            </FormSection>

            {resolvedModules.map((mod) => {
                const cfg = form.data.byModule[mod.module_type];
                if (!cfg) return null;
                return (
                    <FormSection
                        key={mod.module_type}
                        title={`${mod.module_name} Module Benefits`}
                        description={`Configure ProCustomer discount and free delivery perks for ${mod.module_name}.`}
                        columns={3}
                    >
                        {mod.module_type !== 'parcel' && (
                            <div className="md:col-span-3 flex items-center gap-4 border-b border-slate-100 pb-3">
                                <label className="inline-flex items-center gap-2 cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={cfg.free_delivery}
                                        onChange={(e) => updateModule(mod.module_type, { free_delivery: e.target.checked })}
                                        className="h-4 w-4 rounded border-slate-300 text-teal-700"
                                    />
                                    <span className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-800">
                                        <Truck className="h-4 w-4 text-emerald-600" />
                                        Free Delivery Perk
                                    </span>
                                </label>
                                <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                                    <BadgePercent className="h-3.5 w-3.5 text-teal-700" />
                                    Discount & cap apply automatically when Pro Discount is enabled
                                </span>
                            </div>
                        )}

                        <FormField name={`${mod.module_type}_discount_type`} label="Discount Type">
                            <select
                                id={`${mod.module_type}_discount_type`}
                                value={cfg.discount_type}
                                onChange={(e) => updateModule(mod.module_type, { discount_type: e.target.value })}
                                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                            >
                                <option value="percentage">Percentage (%)</option>
                                <option value="amount">Fixed Amount (S$)</option>
                            </select>
                        </FormField>

                        <FormField
                            name={`${mod.module_type}_discount_value`}
                            label={cfg.discount_type === 'amount' ? 'Discount (S$)' : 'Discount (%)'}
                        >
                            <input
                                id={`${mod.module_type}_discount_value`}
                                type="number"
                                step="0.01"
                                min="0"
                                value={cfg.discount_value}
                                onChange={(e) => updateModule(mod.module_type, { discount_value: e.target.value })}
                                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                            />
                        </FormField>

                        <FormField name={`${mod.module_type}_min_order_amount`} label="Min Order Amount (S$)">
                            <input
                                id={`${mod.module_type}_min_order_amount`}
                                type="number"
                                step="0.01"
                                min="0"
                                value={cfg.min_order_amount}
                                onChange={(e) => updateModule(mod.module_type, { min_order_amount: e.target.value })}
                                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                            />
                        </FormField>

                        <FormField name={`${mod.module_type}_max_discount`} label="Max Discount Cap (S$)">
                            <input
                                id={`${mod.module_type}_max_discount`}
                                type="number"
                                step="0.01"
                                min="0"
                                value={cfg.max_discount}
                                onChange={(e) => updateModule(mod.module_type, { max_discount: e.target.value })}
                                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                            />
                        </FormField>

                        {mod.module_type !== 'parcel' && cfg.free_delivery && (
                            <FormField
                                name={`${mod.module_type}_free_delivery_min_order`}
                                label="Free Delivery Min Order (S$)"
                            >
                                <input
                                    id={`${mod.module_type}_free_delivery_min_order`}
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    value={cfg.free_delivery_min_order}
                                    onChange={(e) =>
                                        updateModule(mod.module_type, { free_delivery_min_order: e.target.value })
                                    }
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                />
                            </FormField>
                        )}
                    </FormSection>
                );
            })}

            <div className="flex justify-end">
                <button
                    type="submit"
                    disabled={form.processing}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-5 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                >
                    <Save className="h-4 w-4" />
                    {form.processing ? 'Saving...' : 'Save Module Benefits'}
                </button>
            </div>
        </form>
    );
}

export default function Benefits(props: BenefitsProps) {
    return (
        <AdminShell
            title="ProCustomer Module Benefits"
            subtitle="Customize per-module discount thresholds and free-delivery perks for Pro members."
            actions={
                <Link
                    href="/admin/pro-customer/plan"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Back to Plans
                </Link>
            }
        >
            <Head title="ProCustomer Benefits" />
            <BenefitsContent {...props} />
        </AdminShell>
    );
}
