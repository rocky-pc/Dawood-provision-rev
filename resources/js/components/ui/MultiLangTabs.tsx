import type { ReactNode } from 'react';
import type { LanguageOption } from '@/types';

export interface MultiLangTabsProps {
    locales: LanguageOption[];
    activeLocale: string;
    onLocaleChange: (code: string) => void;
    errorLocales?: string[];
    children: (locale: LanguageOption) => ReactNode;
}

export function MultiLangTabs({
    locales,
    activeLocale,
    onLocaleChange,
    errorLocales = [],
    children,
}: MultiLangTabsProps) {
    const current = locales.find((l) => l.code === activeLocale) ?? locales[0];

    return (
        <div>
            <div className="flex flex-wrap items-center gap-1 border-b border-slate-200 mb-4">
                {locales.map((locale) => {
                    const isActive = locale.code === current?.code;
                    const hasError = errorLocales.includes(locale.code);
                    return (
                        <button
                            key={locale.code}
                            type="button"
                            onClick={() => onLocaleChange(locale.code)}
                            className={`relative px-3.5 py-2 text-xs font-medium border-b-2 transition-colors ${
                                isActive
                                    ? 'border-teal-700 text-teal-800 font-semibold'
                                    : 'border-transparent text-slate-500 hover:text-slate-800'
                            }`}
                        >
                            {locale.label}
                            {hasError && (
                                <span
                                    aria-label="Validation error"
                                    className="ml-1.5 inline-block h-1.5 w-1.5 rounded-full bg-rose-600"
                                />
                            )}
                        </button>
                    );
                })}
            </div>
            {current && <div dir={current.direction ?? 'ltr'}>{children(current)}</div>}
        </div>
    );
}
