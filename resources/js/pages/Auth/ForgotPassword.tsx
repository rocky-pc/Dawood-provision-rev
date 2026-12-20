import { Head, Link, useForm } from '@inertiajs/react';
import type { FormEvent } from 'react';

export default function ForgotPassword({ loginUrl }: { loginUrl: string }) {
    const { data, setData, post, processing, errors } = useForm({ email: '' });

    const submit = (e: FormEvent) => {
        e.preventDefault();
        post('/reset-password');
    };

    return (
        <>
            <Head title="Reset Super Admin Password" />
            <div className="min-h-screen bg-slate-900 flex items-center justify-center p-4">
                <div className="w-full max-w-md rounded-2xl bg-white p-8 shadow-xl border border-slate-200">
                    <h1 className="text-lg font-bold text-slate-900">Super Admin Password Reset</h1>
                    <p className="mt-1 text-xs text-slate-500">Enter your Super Admin email to initiate a reset token.</p>

                    <form onSubmit={submit} className="mt-5 space-y-4">
                        <div>
                            <label htmlFor="email" className="block text-xs font-medium text-slate-700 mb-1">
                                Email Address
                            </label>
                            <input
                                id="email"
                                type="email"
                                required
                                value={data.email}
                                onChange={(e) => setData('email', e.target.value)}
                                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                            />
                            {errors.email && <p className="mt-1 text-xs text-rose-600">{errors.email}</p>}
                        </div>

                        <button
                            type="submit"
                            disabled={processing}
                            className="w-full rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                        >
                            {processing ? 'Sending...' : 'Continue Reset'}
                        </button>
                        <div className="text-center">
                            <Link href={loginUrl} className="text-xs font-medium text-slate-600 hover:text-slate-900">
                                Back to sign in
                            </Link>
                        </div>
                    </form>
                </div>
            </div>
        </>
    );
}
