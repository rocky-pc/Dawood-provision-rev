import { Head, useForm } from '@inertiajs/react';
import type { FormEvent } from 'react';

export default function ResetPassword({ token, email }: { token: string; email: string }) {
    const { data, setData, post, processing, errors } = useForm({
        token,
        password: '',
        confirm_password: '',
    });

    const submit = (e: FormEvent) => {
        e.preventDefault();
        post('/reset-password-submit');
    };

    return (
        <>
            <Head title="Set New Password" />
            <div className="min-h-screen bg-slate-900 flex items-center justify-center p-4">
                <div className="w-full max-w-md rounded-2xl bg-white p-8 shadow-xl border border-slate-200">
                    <h1 className="text-lg font-bold text-slate-900">Set New Password</h1>
                    <p className="mt-1 text-xs text-slate-500">Account: {email}</p>

                    <form onSubmit={submit} className="mt-5 space-y-4">
                        <div>
                            <label htmlFor="password" className="block text-xs font-medium text-slate-700 mb-1">
                                New Strong Password
                            </label>
                            <input
                                id="password"
                                type="password"
                                required
                                value={data.password}
                                onChange={(e) => setData('password', e.target.value)}
                                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                            />
                            {errors.password && <p className="mt-1 text-xs text-rose-600">{errors.password}</p>}
                        </div>

                        <div>
                            <label htmlFor="confirm_password" className="block text-xs font-medium text-slate-700 mb-1">
                                Confirm Password
                            </label>
                            <input
                                id="confirm_password"
                                type="password"
                                required
                                value={data.confirm_password}
                                onChange={(e) => setData('confirm_password', e.target.value)}
                                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                            />
                            {errors.confirm_password && <p className="mt-1 text-xs text-rose-600">{errors.confirm_password}</p>}
                        </div>

                        <button
                            type="submit"
                            disabled={processing}
                            className="w-full rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                        >
                            {processing ? 'Updating...' : 'Save New Password'}
                        </button>
                    </form>
                </div>
            </div>
        </>
    );
}
