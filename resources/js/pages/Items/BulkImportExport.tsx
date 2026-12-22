import { Head, Link, useForm } from '@inertiajs/react';
import { ArrowLeft, Download, FileSpreadsheet, Upload } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { FormField, FormSection } from '@/components/ui/FormSection';
import { useToast } from '@/components/ui/ToastProvider';
import { AdminShell } from '@/layouts/AdminShell';

interface BulkImportExportProps {
    moduleId?: number;
    moduleType?: string;
    totalItems?: number;
    summary?: {
        min_id?: number;
        max_id?: number;
        total?: number;
    };
}

function BulkImportExportContent({ totalItems, summary }: BulkImportExportProps) {
    const toast = useToast();
    const [exportFormat, setExportFormat] = useState<'xlsx' | 'csv'>('xlsx');
    const [importMode, setImportMode] = useState<'import' | 'update'>('import');

    const importForm = useForm({
        file: null as File | null,
        button: 'import',
    });

    const handleImport = (e: FormEvent) => {
        e.preventDefault();
        if (!importForm.data.file) {
            toast.warning('File required', 'Please select a CSV or XLSX file before uploading.');
            return;
        }
        importForm.transform((data) => ({ ...data, button: importMode }));
        importForm.post('/admin/item/bulk-import', {
            forceFormData: true,
            onSuccess: () => {
                importForm.reset('file');
                toast.success('Bulk item upload completed', 'Catalog items processed successfully.');
            },
        });
    };

    return (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Bulk Import */}
            <form onSubmit={handleImport} className="space-y-4">
                <FormSection
                    title="Bulk Import / Update Items (CSV / XLSX)"
                    description="Upload a formatted spreadsheet containing Name, CategoryId, StoreId, UnitId, Price, and Variations."
                    columns={1}
                >
                    <div className="flex items-center gap-4 text-xs font-medium text-slate-700">
                        <label className="inline-flex items-center gap-1.5 cursor-pointer">
                            <input
                                type="radio"
                                name="import_mode"
                                checked={importMode === 'import'}
                                onChange={() => setImportMode('import')}
                            />
                            Import New Items
                        </label>
                        <label className="inline-flex items-center gap-1.5 cursor-pointer">
                            <input
                                type="radio"
                                name="import_mode"
                                checked={importMode === 'update'}
                                onChange={() => setImportMode('update')}
                            />
                            Update Existing Items (by Id)
                        </label>
                    </div>

                    <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-6 text-center">
                        <FileSpreadsheet className="mx-auto h-8 w-8 text-teal-700 mb-2" />
                        <p className="text-xs font-medium text-slate-700 mb-2">
                            Accepted formats: <span className="font-mono">.xlsx, .xls, .csv</span>
                        </p>
                        <input
                            id="file"
                            type="file"
                            accept=".csv,.xlsx,.xls"
                            onChange={(e) => importForm.setData('file', e.target.files?.[0] ?? null)}
                            className="mx-auto block text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-teal-700 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white hover:file:bg-teal-800"
                        />
                        {importForm.errors.file && (
                            <p className="mt-2 text-xs font-medium text-rose-600">{importForm.errors.file}</p>
                        )}
                    </div>

                    <div className="flex items-center justify-end pt-2">
                        <button
                            type="submit"
                            disabled={importForm.processing}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                        >
                            <Upload className="h-3.5 w-3.5" />
                            {importForm.processing ? 'Uploading...' : importMode === 'update' ? 'Upload Updates' : 'Import Items'}
                        </button>
                    </div>
                </FormSection>
            </form>

            {/* Bulk Export */}
            <div className="space-y-4">
                <FormSection
                    title="Bulk Export Items"
                    description={`Download the module item catalog (${totalItems ?? summary?.total ?? 0} approved items) in Excel or CSV format.`}
                    columns={2}
                >
                    <FormField name="export_format" label="File Format" className="md:col-span-2">
                        <select
                            id="export_format"
                            value={exportFormat}
                            onChange={(e) => setExportFormat(e.target.value as 'xlsx' | 'csv')}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        >
                            <option value="xlsx">Excel (.xlsx)</option>
                            <option value="csv">CSV (.csv)</option>
                        </select>
                    </FormField>

                    <div className="md:col-span-2 flex items-center justify-end gap-2 pt-2">
                        <a
                            href={`/admin/item/export/${exportFormat}`}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                        >
                            <Download className="h-3.5 w-3.5" />
                            Download {exportFormat.toUpperCase()} Export
                        </a>
                    </div>
                </FormSection>
            </div>
        </div>
    );
}

export default function BulkImportExport(props: BulkImportExportProps) {
    return (
        <AdminShell
            title="Item Bulk Import & Export"
            subtitle="Batch upload or export catalog items using CSV/XLSX spreadsheets."
            actions={
                <Link
                    href="/admin/item/list"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Back to Items
                </Link>
            }
        >
            <Head title="Item Bulk Import" />
            <BulkImportExportContent {...props} />
        </AdminShell>
    );
}
