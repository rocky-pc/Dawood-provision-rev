import { Head, Link, useForm } from '@inertiajs/react';
import axios from 'axios';
import { Eye, EyeOff, RefreshCw } from 'lucide-react';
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
    const [showPassword, setShowPassword] = useState(false);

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
            <Head title={role === 'admin' ? 'Admin Login' : 'Employee Login'} />
            <div className="min-h-screen bg-white lg:grid lg:grid-cols-12">
                {/* Left Column — Bright Workspace Hero (matches Adminv4.3 auth-wrapper-left) */}
                <div className="relative hidden overflow-hidden bg-gradient-to-br from-[#eef7f6] via-[#f7faf8] to-[#dff0ee] lg:col-span-7 lg:flex lg:flex-col lg:items-center lg:justify-center lg:p-12">
                    <div
                        className="pointer-events-none absolute inset-0 opacity-35"
                        style={{
                            backgroundImage:
                                'radial-gradient(circle at 20% 25%, rgba(16, 121, 128, 0.14) 0, transparent 45%), radial-gradient(circle at 80% 75%, rgba(3, 157, 85, 0.12) 0, transparent 50%)',
                        }}
                    />
                    <div className="relative z-10 max-w-md text-left">
                        <img
                            src="/images/dawood-logo.webp"
                            alt="Dawood Provision"
                            className="mb-8 h-20 w-auto object-contain drop-shadow-xs"
                        />
                        <h2 className="text-[38px] font-light leading-[1.2] tracking-tight text-[#334257]">
                            Your <span className="block font-normal">All service</span>
                            <strong className="mt-1 block font-bold text-[#039d55]">in one field....</strong>
                        </h2>
                        <p className="mt-4 text-sm text-[#4f5a54]">
                            Dawood Provision Pte Ltd · Singapore Multi-Vendor Commerce &amp; Delivery Control Plane
                        </p>
                    </div>
                </div>

                {/* Right Column — Clean White Login Card (matches Adminv4.3 auth-wrapper-right) */}
                <div className="relative flex min-h-screen flex-col items-center justify-center bg-white px-6 py-12 sm:px-12 lg:col-span-5">
                    <span className="absolute right-6 top-6 rounded-full border border-[#9cd0d3] bg-[#e3f1f2]/60 px-3.5 py-1 text-xs font-medium text-[#107980]">
                        Software Version : Independent
                    </span>

                    <div className="w-full max-w-[400px]">
                        <div className="mb-6 lg:hidden">
                            <img src="/images/dawood-logo.webp" alt="Dawood Provision" className="h-12 w-auto object-contain" />
                        </div>

                        <div className="mb-8">
                            <h1 className="text-2xl font-bold text-[#334257]">
                                {role === 'admin' ? 'Admin Login' : 'Employee Login'}
                            </h1>
                            <p className="mt-1.5 text-sm text-[#7a879b]">Welcome back login to your panel.</p>
                        </div>

                        <form onSubmit={submit} className="space-y-5">
                            <div>
                                <label htmlFor="email" className="mb-1.5 block text-[13px] font-medium text-[#334257]">
                                    Your Email
                                </label>
                                <input
                                    id="email"
                                    type="email"
                                    required
                                    value={data.email}
                                    onChange={(e) => setData('email', e.target.value)}
                                    placeholder="email@address.com"
                                    className="h-[46px] w-full rounded-[10px] border border-[#dce3ea] bg-white px-3.5 text-sm text-[#334257] transition focus:border-[#107980] focus:outline-none focus:ring-2 focus:ring-[#107980]/15"
                                />
                                {errors.email && <p className="mt-1 text-xs text-[#e5484d]">{errors.email}</p>}
                            </div>

                            <div>
                                <label htmlFor="password" className="mb-1.5 block text-[13px] font-medium text-[#334257]">
                                    Password
                                </label>
                                <div className="relative">
                                    <input
                                        id="password"
                                        type={showPassword ? 'text' : 'password'}
                                        required
                                        autoComplete="current-password"
                                        placeholder="Minimum characters: 6+"
                                        value={data.password}
                                        onChange={(e) => setData('password', e.target.value)}
                                        className="h-[46px] w-full rounded-[10px] border border-[#dce3ea] bg-white pl-3.5 pr-11 text-sm text-[#334257] transition focus:border-[#107980] focus:outline-none focus:ring-2 focus:ring-[#107980]/15"
                                    />
                                    <button
                                        type="button"
                                        onClick={() => setShowPassword(!showPassword)}
                                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                                        className="absolute right-3 top-1/2 -translate-y-1/2 text-[#7a879b] hover:text-[#334257]"
                                    >
                                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                                    </button>
                                </div>
                                {errors.password && <p className="mt-1 text-xs text-[#e5484d]">{errors.password}</p>}
                            </div>

                            <div className="flex items-center justify-between text-xs">
                                <label className="inline-flex items-center gap-2 text-[#7a879b]">
                                    <input
                                        type="checkbox"
                                        checked={data.remember}
                                        onChange={(e) => setData('remember', e.target.checked)}
                                        className="rounded border-[#dce3ea] text-[#107980] focus:ring-[#107980]"
                                    />
                                    Remember me
                                </label>
                                {role === 'admin' && (
                                    <Link href="/forgot-password" className="font-medium text-[#107980] hover:underline">
                                        Forgot password?
                                    </Link>
                                )}
                            </div>

                            {!recaptcha.googleActive && captcha && (
                                <div className="space-y-1.5">
                                    <div className="flex items-center gap-2">
                                        <input
                                            type="text"
                                            required
                                            value={data.custome_recaptcha}
                                            onChange={(e) => setData('custome_recaptcha', e.target.value)}
                                            placeholder="Enter recaptcha value"
                                            className="h-[44px] flex-1 rounded-[10px] border border-[#dce3ea] bg-white px-3.5 text-sm text-[#334257] focus:border-[#107980] focus:outline-none focus:ring-2 focus:ring-[#107980]/15"
                                        />
                                        <img src={captcha.image} alt="Captcha" className="h-[44px] rounded-[8px] border border-[#e9ecf1]" />
                                        <button
                                            type="button"
                                            onClick={reloadCaptcha}
                                            disabled={refreshing}
                                            aria-label="Reload captcha"
                                            className="grid h-[44px] w-[44px] shrink-0 place-items-center rounded-[10px] border border-[#e9ecf1] bg-[#f7f9fb] text-[#4f5a54] hover:bg-[#e3f1f2] hover:text-[#107980]"
                                        >
                                            <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
                                        </button>
                                    </div>
                                    {errors.custome_recaptcha && (
                                        <p className="text-xs text-[#e5484d]">{errors.custome_recaptcha}</p>
                                    )}
                                </div>
                            )}

                            <button
                                type="submit"
                                disabled={processing}
                                className="h-[46px] w-full rounded-[10px] bg-[#107980] text-sm font-semibold text-white transition hover:bg-[#006161] disabled:opacity-50"
                            >
                                {processing ? 'Logging in...' : 'Login'}
                            </button>
                        </form>

                        <div className="mt-6 border-t border-[#eaeeec] pt-4 text-center text-xs text-[#7a879b]">
                            {role === 'admin' ? (
                                <Link href="/login/admin-employee" className="font-medium text-[#107980] hover:underline">
                                    Switch to Employee Login →
                                </Link>
                            ) : (
                                <Link href="/login/admin" className="font-medium text-[#107980] hover:underline">
                                    ← Switch to Master Admin Login
                                </Link>
                            )}
                        </div>
                    </div>
                </div>
            </div>
        </>
    );
}
