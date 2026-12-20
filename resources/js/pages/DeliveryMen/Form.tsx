import { Head, Link, useForm } from '@inertiajs/react';
import { ArrowLeft, Save } from 'lucide-react';
import type { FormEvent } from 'react';
import { FormField, FormSection } from '@/components/ui/FormSection';
import { AdminShell } from '@/layouts/AdminShell';

interface DeliveryManRecord {
    id: number;
    f_name: string;
    l_name?: string | null;
    email: string;
    phone: string;
    zone_id: number | null;
    vehicle_id: number | null;
    identity_type?: string | null;
    identity_number?: string | null;
    earning?: boolean;
}

interface DeliveryManFormProps {
    deliveryMan?: DeliveryManRecord | null;
    zones: Array<{ id: number; name: string }>;
    vehicles: Array<{ id: number; type: string }>;
}

export default function Form({ deliveryMan = null, zones, vehicles }: DeliveryManFormProps) {
    const isEdit = Boolean(deliveryMan?.id);

    const form = useForm({
        f_name: deliveryMan?.f_name ?? '',
        l_name: deliveryMan?.l_name ?? '',
        email: deliveryMan?.email ?? '',
        phone: deliveryMan?.phone ?? '',
        zone_id: deliveryMan?.zone_id ? String(deliveryMan.zone_id) : zones[0]?.id ? String(zones[0].id) : '',
        vehicle_id: deliveryMan?.vehicle_id
            ? String(deliveryMan.vehicle_id)
            : vehicles[0]?.id
              ? String(vehicles[0].id)
              : '',
        earning: deliveryMan?.earning !== undefined ? (deliveryMan.earning ? '1' : '0') : '1',
        identity_type: deliveryMan?.identity_type ?? 'passport',
        identity_number: deliveryMan?.identity_number ?? '',
        password: '',
        confirm_password: '',
    });

    const submit = (e: FormEvent) => {
        e.preventDefault();
        if (isEdit && deliveryMan) {
            form.post(`/admin/users/delivery-man/edit/${deliveryMan.id}`);
        } else {
            form.post('/admin/users/delivery-man/add');
        }
    };

    return (
        <AdminShell
            title={isEdit ? `Edit Deliveryman: ${deliveryMan?.f_name} ${deliveryMan?.l_name ?? ''}` : 'Add Deliveryman'}
            subtitle="Panel-managed rider registration for Singapore zones and vehicles."
            actions={
                <Link
                    href="/admin/users/delivery-man/list"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Back to Fleet List
                </Link>
            }
        >
            <Head title={isEdit ? 'Edit Deliveryman' : 'Add Deliveryman'} />

            <form onSubmit={submit} className="space-y-5">
                <FormSection title="Rider Profile & Contact" columns={2}>
                    <FormField name="f_name" label="First Name" required error={form.errors.f_name}>
                        <input
                            id="f_name"
                            type="text"
                            value={form.data.f_name}
                            onChange={(e) => form.setData('f_name', e.target.value)}
                            placeholder="First name"
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                        />
                    </FormField>

                    <FormField name="l_name" label="Last Name" error={form.errors.l_name}>
                        <input
                            id="l_name"
                            type="text"
                            value={form.data.l_name}
                            onChange={(e) => form.setData('l_name', e.target.value)}
                            placeholder="Last name"
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                        />
                    </FormField>

                    <FormField name="email" label="Email Address" required error={form.errors.email}>
                        <input
                            id="email"
                            type="email"
                            value={form.data.email}
                            onChange={(e) => form.setData('email', e.target.value)}
                            placeholder="rider@dawoodprovision.sg"
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                        />
                    </FormField>

                    <FormField
                        name="phone"
                        label="Phone Number"
                        required
                        error={form.errors.phone}
                        hint="Include country code, e.g. +6591234567"
                    >
                        <input
                            id="phone"
                            type="text"
                            value={form.data.phone}
                            onChange={(e) => form.setData('phone', e.target.value)}
                            placeholder="+6591234567"
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                        />
                    </FormField>
                </FormSection>

                <FormSection title="Zone, Vehicle & Identity Verification" columns={3}>
                    <FormField name="zone_id" label="Assigned Singapore Zone" required error={form.errors.zone_id}>
                        <select
                            id="zone_id"
                            value={form.data.zone_id}
                            onChange={(e) => form.setData('zone_id', e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                        >
                            <option value="">Select Zone</option>
                            {zones.map((z) => (
                                <option key={z.id} value={z.id}>
                                    {z.name}
                                </option>
                            ))}
                        </select>
                    </FormField>

                    <FormField name="vehicle_id" label="Vehicle Category" required error={form.errors.vehicle_id}>
                        <select
                            id="vehicle_id"
                            value={form.data.vehicle_id}
                            onChange={(e) => form.setData('vehicle_id', e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                        >
                            <option value="">Select Vehicle</option>
                            {vehicles.map((v) => (
                                <option key={v.id} value={v.id}>
                                    {v.type}
                                </option>
                            ))}
                        </select>
                    </FormField>

                    <FormField name="earning" label="Compensation Type" required error={form.errors.earning}>
                        <select
                            id="earning"
                            value={form.data.earning}
                            onChange={(e) => form.setData('earning', e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                        >
                            <option value="1">Freelancer / Commission</option>
                            <option value="0">Salary Based</option>
                        </select>
                    </FormField>

                    <FormField name="identity_type" label="Identity Document Type" required error={form.errors.identity_type}>
                        <select
                            id="identity_type"
                            value={form.data.identity_type}
                            onChange={(e) => form.setData('identity_type', e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                        >
                            <option value="passport">Passport</option>
                            <option value="driving_license">Driving License</option>
                            <option value="nid">NRIC / FIN / National ID</option>
                        </select>
                    </FormField>

                    <FormField
                        name="identity_number"
                        label="Identity Number"
                        required
                        error={form.errors.identity_number}
                        className="md:col-span-2"
                    >
                        <input
                            id="identity_number"
                            type="text"
                            value={form.data.identity_number}
                            onChange={(e) => form.setData('identity_number', e.target.value)}
                            placeholder="NRIC / FIN / License / Passport No."
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                        />
                    </FormField>
                </FormSection>

                <FormSection
                    title="Credentials"
                    description={isEdit ? 'Leave password blank to keep current credentials.' : 'Set an initial rider account password.'}
                    columns={2}
                >
                    <FormField
                        name="password"
                        label={isEdit ? 'New Password (Optional)' : 'Password'}
                        required={!isEdit}
                        error={form.errors.password}
                    >
                        <input
                            id="password"
                            type="password"
                            value={form.data.password}
                            onChange={(e) => form.setData('password', e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                        />
                    </FormField>

                    <FormField
                        name="confirm_password"
                        label={isEdit ? 'Confirm New Password' : 'Confirm Password'}
                        required={!isEdit}
                        error={form.errors.confirm_password}
                    >
                        <input
                            id="confirm_password"
                            type="password"
                            value={form.data.confirm_password}
                            onChange={(e) => form.setData('confirm_password', e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                        />
                    </FormField>
                </FormSection>

                <div className="flex items-center justify-end gap-2">
                    <Link
                        href="/admin/users/delivery-man/list"
                        className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                    >
                        Cancel
                    </Link>
                    <button
                        type="submit"
                        disabled={form.processing}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-5 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                    >
                        <Save className="h-4 w-4" />
                        {form.processing ? 'Saving...' : isEdit ? 'Update Deliveryman' : 'Create Deliveryman'}
                    </button>
                </div>
            </form>
        </AdminShell>
    );
}
