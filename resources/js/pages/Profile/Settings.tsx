import { Head, useForm } from '@inertiajs/react';
import { CheckCircle2, Circle } from 'lucide-react';
import type { FormEvent } from 'react';
import { FormField, FormSection } from '@/components/ui/FormSection';
import { AdminShell } from '@/layouts/AdminShell';

interface AdminProfile {
    id: number;
    f_name: string | null;
    l_name: string | null;
    email: string;
    phone: string | null;
}

export default function Settings({ admin }: { admin: AdminProfile }) {
    const profileForm = useForm({
        f_name: admin.f_name ?? '',
        l_name: admin.l_name ?? '',
        email: admin.email ?? '',
        phone: admin.phone ?? '',
    });

    const passwordForm = useForm({
        password: '',
        confirm_password: '',
    });

    const pw = passwordForm.data.password;
    const checks = [
        { label: 'At least 8 characters', ok: pw.length >= 8 },
        { label: 'Uppercase & lowercase letters', ok: /[A-Z]/.test(pw) && /[a-z]/.test(pw) },
        { label: 'At least one number', ok: /[0-9]/.test(pw) },
        { label: 'At least one symbol', ok: /[^A-Za-z0-9]/.test(pw) },
        { label: 'No whitespace', ok: pw.length > 0 && !/\s/.test(pw) },
    ];

    const submitProfile = (e: FormEvent) => {
        e.preventDefault();
        profileForm.post('/admin/settings');
    };

    const submitPassword = (e: FormEvent) => {
        e.preventDefault();
        passwordForm.post('/admin/settings-password', {
            onSuccess: () => passwordForm.reset(),
        });
    };

    return (
        <AdminShell title="Profile & Security" subtitle="Manage your administrator identity and password.">
            <Head title="Profile Settings" />

            <form onSubmit={submitProfile} className="space-y-4">
                <FormSection title="Personal Information">
                    <FormField name="f_name" label="First Name" required error={profileForm.errors.f_name}>
                        <input
                            id="f_name"
                            type="text"
                            value={profileForm.data.f_name}
                            onChange={(e) => profileForm.setData('f_name', e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                        />
                    </FormField>
                    <FormField name="l_name" label="Last Name" required error={profileForm.errors.l_name}>
                        <input
                            id="l_name"
                            type="text"
                            value={profileForm.data.l_name}
                            onChange={(e) => profileForm.setData('l_name', e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                        />
                    </FormField>
                    <FormField name="email" label="Email Address" required error={profileForm.errors.email}>
                        <input
                            id="email"
                            type="email"
                            value={profileForm.data.email}
                            onChange={(e) => profileForm.setData('email', e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                        />
                    </FormField>
                    <FormField name="phone" label="Phone Number" required error={profileForm.errors.phone}>
                        <input
                            id="phone"
                            type="text"
                            value={profileForm.data.phone}
                            onChange={(e) => profileForm.setData('phone', e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                        />
                    </FormField>
                </FormSection>

                <div className="flex justify-end">
                    <button
                        type="submit"
                        disabled={profileForm.processing}
                        className="rounded-lg bg-teal-700 px-5 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                    >
                        Save Profile
                    </button>
                </div>
            </form>

            <form onSubmit={submitPassword} className="space-y-4">
                <FormSection title="Change Password">
                    <FormField name="password" label="New Password" required error={passwordForm.errors.password}>
                        <input
                            id="password"
                            type="password"
                            value={passwordForm.data.password}
                            onChange={(e) => passwordForm.setData('password', e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                        />
                    </FormField>
                    <FormField
                        name="confirm_password"
                        label="Confirm New Password"
                        required
                        error={passwordForm.errors.confirm_password}
                    >
                        <input
                            id="confirm_password"
                            type="password"
                            value={passwordForm.data.confirm_password}
                            onChange={(e) => passwordForm.setData('confirm_password', e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                        />
                    </FormField>
                    <div className="md:col-span-2 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 pt-1">
                        {checks.map((c) => (
                            <div key={c.label} className="flex items-center gap-1.5 text-xs">
                                {c.ok ? (
                                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                                ) : (
                                    <Circle className="h-3.5 w-3.5 text-slate-300" />
                                )}
                                <span className={c.ok ? 'text-emerald-700 font-medium' : 'text-slate-500'}>{c.label}</span>
                            </div>
                        ))}
                    </div>
                </FormSection>

                <div className="flex justify-end">
                    <button
                        type="submit"
                        disabled={passwordForm.processing}
                        className="rounded-lg bg-slate-900 px-5 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                    >
                        Update Password
                    </button>
                </div>
            </form>
        </AdminShell>
    );
}
