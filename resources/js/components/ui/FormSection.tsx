import type { ReactNode } from 'react';

export interface FormSectionProps {
    title: string;
    description?: string;
    columns?: 1 | 2 | 3;
    children: ReactNode;
}

export function FormSection({ title, description, columns = 2, children }: FormSectionProps) {
    const gridCls =
        columns === 1
            ? 'grid-cols-1'
            : columns === 3
              ? 'grid-cols-1 md:grid-cols-3'
              : 'grid-cols-1 md:grid-cols-2';

    return (
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="mb-4 border-b border-slate-100 pb-3">
                <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
                {description && <p className="mt-0.5 text-xs text-slate-500">{description}</p>}
            </div>
            <div className={`grid gap-4 ${gridCls}`}>{children}</div>
        </section>
    );
}

export interface FormFieldProps {
    name: string;
    label: string;
    required?: boolean;
    error?: string | string[];
    hint?: string;
    className?: string;
    children: ReactNode;
}

export function FormField({ name, label, required, error, hint, className = '', children }: FormFieldProps) {
    const errText = Array.isArray(error) ? error[0] : error;

    return (
        <div className={className}>
            <label htmlFor={name} className="block text-xs font-medium text-slate-700 mb-1.5">
                {label}
                {required && <span className="ml-0.5 text-rose-600">*</span>}
            </label>
            {children}
            {hint && !errText && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
            {errText && (
                <p id={`${name}-error`} className="mt-1 text-xs font-medium text-rose-600">
                    {errText}
                </p>
            )}
        </div>
    );
}
