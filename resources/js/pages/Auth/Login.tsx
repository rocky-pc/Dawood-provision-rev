import { Head, Link, useForm } from '@inertiajs/react';
import axios from 'axios';
import { Lock, Mail, RefreshCw, ShieldCheck } from 'lucide-react';
import { useState, type FormEvent } from 'react';

interface LoginProps {
    role: 'admin' | 'admin_employee';
    tab: string;
    recaptcha: { googleActive: boolean; siteKey: string };
    captcha: { image: string; prefill: string | null } | null;
}

export default function Login({ role, recaptcha, captcha: initialCaptcha }: LoginProps) {
    const [captcha, setCaptcha] = useState(initialCaptcha);
    const [refreshing, setRefreshing] = useState(false);

    const { data, setData, post, processing, errors } = useForm({
        email: '',
        password: '',
        role,
        remember: false,
        custome_recaptcha: initialCaptcha?.prefill ?? '',
    });

    const reloadCaptcha = async () => {
        setRefreshing(true);
        try {
            const res = await axios.get<{ image: string; prefill: string | null }>('/reload-captcha');
            setCaptcha(res.data);
            setData('custome_recaptcha', res.data.prefill ?? '');
        } finally {
            setRefreshing(false);
        }
    };

    const submit = (e: FormEvent) => {
        e.preventDefault();
        post('/login_submit');
    };

    return (
        <>
            <Head title={role === 'admin' ? 'Admin Sign In' : 'Employee Sign In'} />
            <div className="min-h-screen bg-slate-900 flex items-center justify-center p-4">
                <div className="w-full max-w-md rounded-2xl bg-white p-8 shadow-2xl border border-slate-200">
                    <div className="flex items-center gap-3 mb-6">
                        <div className="h-10 w-10 rounded-xl bg-teal-700 text-white flex items-center justify-center font-bold">
                            DP
                        </div>
                        <div>
                            <h1 className="text-lg font-bold text-slate-900">Dawood Provision</h1>
                            <p className="text-xs text-slate-500">
                                {role === 'admin' ? 'Super Admin Control Plane' : 'Admin Employee Portal'}
                            </p>
                        </div>
                    </div>

                    <form onSubmit={submit} className="space-y-4">
                        <div>
                            <label htmlFor="email" className="block text-xs font-medium text-slate-700 mb-1">
                                Email Address
                            </label>
                            <div className="relative">
                                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                                <input
                                    id="email"
                                    type="email"
                                    required
                                    value={data.email}
                                    onChange={(e) => setData('email', e.target.value)}
                                    placeholder="admin@dawoodprovision.com"
                                    className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-2 text-sm focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                                />
                            </div>
                            {errors.email && <p className="mt-1 text-xs text-rose-600">{errors.email}</p>}
                        </div>

                        <div>
                            <label htmlFor="password" className="block text-xs font-medium text-slate-700 mb-1">
                                Password
                            </label>
                            <div className="relative">
                                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                                <input
                                    id="password"
                                    type="password"
                                    required
                                    autoComplete="current-password"
                                    value={data.password}
                                    onChange={(e) => setData('password', e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-2 text-sm focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                                />
                            </div>
                            {errors.password && <p className="mt-1 text-xs text-rose-600">{errors.password}</p>}
                        </div>

                        {!recaptcha.googleActive && captcha && (
                            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-2">
                                <div className="flex items-center justify-between gap-2">
                                    <img src={captcha.image} alt="Captcha" className="h-10 rounded border border-slate-200" />
                                    <button
                                        type="button"
                                        onClick={reloadCaptcha}
                                        disabled={refreshing}
                                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                                    >
                                        <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                                        Reload
                                    </button>
                                </div>
                                <input
                                    type="text"
                                    required
                                    value={data.custome_recaptcha}
                                    onChange={(e) => setData('custome_recaptcha', e.target.value)}
                                    placeholder="Enter captcha characters"
                                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm focus:border-teal-700 focus:outline-none"
                                />
                                {errors.custome_recaptcha && (
                                    <p className="text-xs text-rose-600">{errors.custome_recaptcha}</p>
                                )}
                            </div>
                        )}

                        <div className="flex items-center justify-between text-xs">
                            <label className="inline-flex items-center gap-2 text-slate-600">
                                <input
                                    type="checkbox"
                                    checked={data.remember}
                                    onChange={(e) => setData('remember', e.target.checked)}
                                    className="rounded border-slate-300 text-teal-700 focus:ring-teal-700"
                                />
                                Keep me signed in
                            </label>
                            {role === 'admin' && (
                                <Link href="/forgot-password" className="font-medium text-teal-700 hover:underline">
                                    Forgot password?
                                </Link>
                            )}
                        </div>

                        <button
                            type="submit"
                            disabled={processing}
                            className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                        >
                            <ShieldCheck className="h-4 w-4" />
                            {processing ? 'Signing in...' : 'Sign In'}
                        </button>
                    </form>
                </div>
            </div>
        </>
    );
}
