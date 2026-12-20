import { Head } from '@inertiajs/react';

export default function Welcome({ appName }: { appName: string }) {
    return (
        <>
            <Head title="Bootstrap Ready" />
            <div className="min-h-screen flex items-center justify-center bg-slate-50 p-6">
                <div className="max-w-lg w-full rounded-xl bg-white p-8 shadow-sm border border-slate-200">
                    <h1 className="text-2xl font-bold text-teal-700">{appName}</h1>
                    <p className="mt-2 text-sm text-slate-600">
                        Independent Laravel 12 + Inertia + React 19 + TypeScript + Tailwind CSS workspace initialized.
                    </p>
                </div>
            </div>
        </>
    );
}
