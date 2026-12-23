import { Head, router, usePage } from '@inertiajs/react';
import axios from 'axios';
import {
    AlertTriangle,
    Archive,
    CalendarClock,
    Check,
    Copy,
    Database,
    Download,
    File as FileIcon,
    Folder,
    FolderOpen,
    HardDrive,
    Loader2,
    RotateCcw,
    Save,
    ShieldAlert,
    Trash2,
    Upload,
    Wrench,
} from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { DataTable, type ColumnDef } from '@/components/ui/DataTable';
import { FormField, FormSection } from '@/components/ui/FormSection';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { StatusToggle } from '@/components/ui/StatusToggle';
import { useToast } from '@/components/ui/ToastProvider';
import { AdminShell } from '@/layouts/AdminShell';
import { formatDateTime } from '@/lib/format';
import type { Paginated, SharedPageProps } from '@/types';

type MaintenanceTab = 'files' | 'maintenance' | 'backup' | 'clean';

interface FileManagerItem {
    id?: string | number;
    name: string;
    path: string;
    db_path?: string;
    type: 'folder' | 'file' | string;
    is_image?: boolean;
    url?: string;
    size?: string;
    last_modified?: string;
}

interface CrumbItem {
    name: string;
    token: string;
}

interface BackupRow {
    id?: string | number;
    file?: string;
    name?: string;
    size_human?: string;
    size?: number;
    scope?: string;
    note?: string | null;
    created_at?: string;
    modified_at?: string;
}

interface CleanTableItem {
    table: string;
    label?: string;
    count: number;
}

interface FileManagerAndDbProps {
    activeTab?: MaintenanceTab | string;
    storage?: 'local' | 's3' | string;
    storageDisk?: 'local' | 's3' | 'public' | string;
    currentPath?: string;
    directories?: FileManagerItem[];
    files?: FileManagerItem[];
    folder_path?: string;
    parent_token?: string | null;
    crumbs?: CrumbItem[];
    folder_count?: number;
    file_count?: number;
    data?: Paginated<FileManagerItem> | FileManagerItem[];
    s3Enabled?: boolean;
    maintenanceMode?: {
        enabled?: boolean;
        data?: {
            surfaces?: string[];
            start_date?: string | null;
            end_date?: string | null;
            message?: string;
        };
    };
    maintenance?: {
        maintenance_mode?: boolean | number;
        maintenance_duration_type?: 'until_change' | 'customize' | string;
        start_date?: string;
        end_date?: string;
        maintenance_message_setup?: {
            maintenance_message?: string;
            message_body?: string;
            business_number?: boolean | number;
            business_email?: boolean | number;
        };
        maintenance_system_setup?: string[];
    };
    backups?: BackupRow[];
    stats?: {
        count?: number;
        total_size?: string;
        latest?: string | null;
        driver?: string;
    };
    tableCounts?: CleanTableItem[];
    tables?: CleanTableItem[] | Record<string, number>;
}

function unwrapFileItems(source?: Paginated<FileManagerItem> | FileManagerItem[]): {
    items: Array<FileManagerItem & { id: string | number }>;
    pagination?: { currentPage: number; perPage: number; total: number; lastPage: number };
} {
    if (!source) return { items: [] };
    const list = Array.isArray(source) ? source : source.data ?? [];
    const mapped = list.map((it, idx) => ({
        ...it,
        id: it.id ?? it.path ?? `${it.name}-${idx}`,
    }));
    if (Array.isArray(source)) return { items: mapped };
    return {
        items: mapped,
        pagination: {
            currentPage: source.current_page ?? 1,
            perPage: source.per_page ?? 30,
            total: source.total ?? mapped.length,
            lastPage: source.last_page ?? 1,
        },
    };
}

function extractAxiosError(err: unknown, fallback: string): string {
    if (axios.isAxiosError(err)) {
        const data = err.response?.data as { message?: string; errors?: Record<string, string[]> } | undefined;
        if (data?.errors) {
            const first = Object.keys(data.errors)[0];
            if (first && data.errors[first]?.[0]) return data.errors[first][0];
        }
        if (data?.message) return data.message;
    }
    return err instanceof Error ? err.message : fallback;
}

export default function FileManagerAndDb({
    activeTab,
    storage = 'local',
    storageDisk,
    currentPath = '',
    directories = [],
    files = [],
    folder_path = 'cHVibGlj',
    parent_token = null,
    crumbs = [],
    folder_count,
    file_count,
    data,
    s3Enabled = false,
    maintenanceMode,
    maintenance = {},
    backups = [],
    stats = {},
    tableCounts,
    tables,
}: FileManagerAndDbProps) {
    const page = usePage<SharedPageProps>();
    const toast = useToast();

    const activeStorage = storageDisk === 's3' ? 's3' : storage === 's3' ? 's3' : 'local';
    const resolvedFolderCount = folder_count ?? directories.length;
    const resolvedFileCount = file_count ?? files.length;

    const initialTab: MaintenanceTab = useMemo(() => {
        if (activeTab === 'maintenance' || page.url.includes('maintenance')) return 'maintenance';
        if (
            activeTab === 'backup' ||
            activeTab === 'database' ||
            page.url.includes('database/backup') ||
            page.url.includes('database/restore')
        ) {
            return 'backup';
        }
        if (activeTab === 'clean' || page.url.includes('db-index')) return 'clean';
        return 'files';
    }, [activeTab, page.url]);

    const [tab, setTab] = useState<MaintenanceTab>(initialTab);

    // 1. File Manager
    const combinedListing = useMemo(() => {
        if (data) return unwrapFileItems(data);
        return unwrapFileItems([...directories, ...files]);
    }, [data, directories, files]);
    const { items: fileItems, pagination: filePagination } = combinedListing;
    const [fileSearch, setFileSearch] = useState('');
    const [uploadImages, setUploadImages] = useState<FileList | null>(null);
    const [uploadZip, setUploadZip] = useState<File | null>(null);
    const [uploading, setUploading] = useState(false);
    const [copiedPath, setCopiedPath] = useState<string | null>(null);
    const [deleteFileTarget, setDeleteFileTarget] = useState<FileManagerItem | null>(null);

    // 2. Maintenance Mode Scheduler
    const [maintActive, setMaintActive] = useState(
        Boolean(maintenanceMode?.enabled ?? Number(maintenance.maintenance_mode ?? 0)),
    );
    const [maintDuration, setMaintDuration] = useState(
        maintenanceMode?.data?.start_date || maintenanceMode?.data?.end_date
            ? 'customize'
            : maintenance.maintenance_duration_type ?? 'until_change',
    );
    const [maintStart, setMaintStart] = useState(maintenanceMode?.data?.start_date ?? maintenance.start_date ?? '');
    const [maintEnd, setMaintEnd] = useState(maintenanceMode?.data?.end_date ?? maintenance.end_date ?? '');
    const [maintSystems, setMaintSystems] = useState<string[]>(
        maintenanceMode?.data?.surfaces ?? maintenance.maintenance_system_setup ?? ['user_mobile_app', 'react_website'],
    );
    const [maintHeadline, setMaintHeadline] = useState(
        maintenanceMode?.data?.message ??
            maintenance.maintenance_message_setup?.maintenance_message ??
            'Dawood Provision is undergoing scheduled maintenance.',
    );
    const [maintBody, setMaintBody] = useState(
        maintenance.maintenance_message_setup?.message_body ??
            'We are upgrading our systems to serve Singapore better. We will be back shortly.',
    );
    const [showSupportEmail, setShowSupportEmail] = useState(
        Boolean(Number(maintenance.maintenance_message_setup?.business_email ?? 1)),
    );
    const [showSupportPhone, setShowSupportPhone] = useState(
        Boolean(Number(maintenance.maintenance_message_setup?.business_number ?? 1)),
    );
    const [savingMaint, setSavingMaint] = useState(false);

    // 3. Database Backup & Restore
    const normalizedBackups = useMemo(
        () =>
            backups.map((b, i) => ({
                ...b,
                id: b.id ?? b.file ?? b.name ?? i,
                file: b.file ?? b.name ?? `backup_${i}.sql`,
                created_at: b.created_at ?? b.modified_at,
            })),
        [backups],
    );
    const [backupScope, setBackupScope] = useState<'full' | 'structure'>('full');
    const [backupCompress, setBackupCompress] = useState(true);
    const [backupNote, setBackupNote] = useState('');
    const [creatingBackup, setCreatingBackup] = useState(false);
    const [deleteBackupFile, setDeleteBackupFile] = useState<string | null>(null);
    const [restoreFileUpload, setRestoreFileUpload] = useState<File | null>(null);
    const [selectedRestoreFile, setSelectedRestoreFile] = useState(normalizedBackups[0]?.file ?? '');
    const [restoreConfirmText, setRestoreConfirmText] = useState('');
    const [restorePassword, setRestorePassword] = useState('');
    const [restoring, setRestoring] = useState(false);

    // 4. Clean DB Utility
    const cleanTableList: CleanTableItem[] = useMemo(() => {
        const source = tableCounts ?? tables;
        if (!source) {
            return [
                { table: 'orders', label: 'Orders', count: 0 },
                { table: 'order_details', label: 'Order Line Items', count: 0 },
                { table: 'order_transactions', label: 'Order Transactions', count: 0 },
                { table: 'items', label: 'Catalog Items', count: 0 },
                { table: 'stores', label: 'Stores / Vendors', count: 0 },
                { table: 'user_notifications', label: 'User Notifications', count: 0 },
                { table: 'conversations', label: 'Support Conversations', count: 0 },
            ];
        }
        if (Array.isArray(source)) {
            return source.map((t) => ({
                ...t,
                label: t.label ?? t.table.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
            }));
        }
        return Object.entries(source).map(([table, count]) => ({
            table,
            label: table.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
            count: Number(count ?? 0),
        }));
    }, [tableCounts, tables]);
    const [selectedCleanTables, setSelectedCleanTables] = useState<string[]>([]);
    const [confirmCleanOpen, setConfirmCleanOpen] = useState(false);

    // Handlers: File Manager
    const browseFolder = (pathOrToken: string) => {
        router.get(
            '/admin/business-settings/file-manager',
            { path: pathOrToken },
            { preserveState: false },
        );
    };

    const handleUploadFiles = async (e: FormEvent) => {
        e.preventDefault();
        if ((!uploadImages || uploadImages.length === 0) && !uploadZip) {
            toast.error('Select files', 'Choose one or more files to upload.');
            return;
        }
        setUploading(true);
        try {
            const fd = new FormData();
            fd.append('path', currentPath || 'uploads');
            if (uploadImages) {
                Array.from(uploadImages).forEach((f) => fd.append('images[]', f));
            }
            if (uploadZip) fd.append('file', uploadZip);

            await axios.post('/admin/business-settings/file-manager/upload', fd, {
                headers: { 'Content-Type': 'multipart/form-data' },
            });
            toast.success('Files uploaded successfully');
            setUploadImages(null);
            setUploadZip(null);
            router.reload();
        } catch (err) {
            toast.error('Upload failed', extractAxiosError(err, 'Unable to upload files.'));
        } finally {
            setUploading(false);
        }
    };

    const handleDeleteFile = async () => {
        if (!deleteFileTarget) return;
        await axios.delete('/admin/business-settings/file-manager/delete', {
            data: { path: deleteFileTarget.path },
        });
        toast.success('File deleted');
        setDeleteFileTarget(null);
        router.reload();
    };

    const copyPublicUrl = async (item: FileManagerItem) => {
        const text = item.url ?? item.db_path ?? item.path;
        await navigator.clipboard.writeText(text);
        setCopiedPath(item.path);
        toast.success('Copied URL', text);
        window.setTimeout(() => setCopiedPath(null), 1800);
    };

    // Handlers: Maintenance Mode
    const toggleMaintSystem = (sysKey: string) => {
        setMaintSystems((prev) =>
            prev.includes(sysKey) ? prev.filter((s) => s !== sysKey) : [...prev, sysKey],
        );
    };

    const saveMaintenance = async (e: FormEvent) => {
        e.preventDefault();
        setSavingMaint(true);
        try {
            await axios.post('/admin/business-settings/maintenance-mode', {
                enabled: maintActive,
                surfaces: maintSystems,
                start_date: maintDuration === 'customize' ? maintStart : null,
                end_date: maintDuration === 'customize' ? maintEnd : null,
                message: maintHeadline || maintBody,
            });
            toast.success('Maintenance schedule saved', maintActive ? 'Maintenance Mode is ON.' : 'Platform is Live.');
            router.reload();
        } catch (err) {
            toast.error('Save failed', extractAxiosError(err, 'Unable to update maintenance schedule.'));
        } finally {
            setSavingMaint(false);
        }
    };

    // Handlers: DB Backup & Restore
    const createBackup = async (e: FormEvent) => {
        e.preventDefault();
        setCreatingBackup(true);
        try {
            await axios.post('/admin/business-settings/database/backup/create', {
                scope: backupScope,
                note: backupNote.trim() || null,
            });
            toast.success('Database backup created');
            setBackupNote('');
            router.reload();
        } catch (err) {
            toast.error('Backup failed', extractAxiosError(err, 'Unable to generate database backup.'));
        } finally {
            setCreatingBackup(false);
        }
    };

    const confirmDeleteBackup = async () => {
        if (!deleteBackupFile) return;
        await axios.delete(`/admin/business-settings/database/backup/${encodeURIComponent(deleteBackupFile)}`);
        toast.success('Backup file deleted');
        setDeleteBackupFile(null);
        router.reload();
    };

    const handleUploadRestoreDump = async () => {
        if (!restoreFileUpload) return;
        const fd = new FormData();
        fd.append('backup_file', restoreFileUpload);
        setRestoring(true);
        try {
            await axios.post('/admin/business-settings/database/restore/upload', fd, {
                headers: { 'Content-Type': 'multipart/form-data' },
            });
            toast.success('SQL dump uploaded', 'Select it below to run restore.');
            setRestoreFileUpload(null);
            router.reload();
        } catch (err) {
            toast.error('Upload failed', extractAxiosError(err, 'Unable to upload backup file.'));
        } finally {
            setRestoring(false);
        }
    };

    const handleRunRestore = async (e: FormEvent) => {
        e.preventDefault();
        if (restoreConfirmText.trim() !== 'RESTORE' || !restorePassword || !selectedRestoreFile) {
            toast.error('Confirmation required', 'Select a backup, type RESTORE, and enter your admin password.');
            return;
        }
        setRestoring(true);
        try {
            await axios.post('/admin/business-settings/database/restore/run', {
                file: selectedRestoreFile,
                confirm_token: restoreConfirmText.trim(),
                password: restorePassword,
            });
            toast.success('Database restored successfully');
            setRestoreConfirmText('');
            setRestorePassword('');
            router.reload();
        } catch (err) {
            toast.error('Restore failed', extractAxiosError(err, 'Unable to restore database.'));
        } finally {
            setRestoring(false);
        }
    };

    // Handlers: Clean DB
    const runCleanDb = async () => {
        await axios.post('/admin/business-settings/db-clean', {
            tables: selectedCleanTables,
        });
        toast.success('Selected tables cleaned');
        setSelectedCleanTables([]);
        setConfirmCleanOpen(false);
        router.reload();
    };

    const backupRowsWithId = normalizedBackups;

    const backupColumns: ColumnDef<(typeof normalizedBackups)[number]>[] = [
        {
            id: 'file',
            header: 'Backup File',
            accessor: (row) => (
                <div>
                    <p className="font-mono text-xs font-semibold text-slate-900">{row.file}</p>
                    {row.note && <p className="text-xs text-slate-500">{row.note}</p>}
                </div>
            ),
        },
        {
            id: 'scope',
            header: 'Scope',
            accessor: (row) => (
                <StatusBadge status="info" label={(row.scope ?? 'full').toUpperCase()} />
            ),
        },
        {
            id: 'size',
            header: 'Size',
            align: 'right',
            accessor: (row) => (
                <span className="tabular-nums text-xs font-medium text-slate-700">
                    {row.size_human ?? (row.size ? `${(row.size / 1024).toFixed(1)} KB` : '—')}
                </span>
            ),
        },
        {
            id: 'created_at',
            header: 'Created',
            accessor: (row) => <span className="text-xs text-slate-600">{formatDateTime(row.created_at)}</span>,
        },
        {
            id: 'actions',
            header: 'Actions',
            align: 'right',
            accessor: (row) => (
                <div className="inline-flex items-center gap-1.5">
                    <a
                        href={`/admin/business-settings/database/backup/download/${encodeURIComponent(row.file)}`}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                        <Download className="h-3.5 w-3.5" />
                        Download
                    </a>
                    <button
                        type="button"
                        onClick={() => setDeleteBackupFile(row.file)}
                        className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                        title="Delete Backup"
                    >
                        <Trash2 className="h-3.5 w-3.5" />
                    </button>
                </div>
            ),
        },
    ];

    const filteredFiles = fileItems.filter(
        (it) => !fileSearch.trim() || it.name.toLowerCase().includes(fileSearch.trim().toLowerCase()),
    );

    const tabs: Array<{ key: MaintenanceTab; label: string; icon: typeof FolderOpen }> = [
        { key: 'files', label: 'File Manager (Local / S3)', icon: FolderOpen },
        { key: 'maintenance', label: 'Maintenance Scheduler', icon: CalendarClock },
        { key: 'backup', label: 'DB Backup & Restore', icon: Database },
        { key: 'clean', label: 'Clean DB Utility', icon: Wrench },
    ];

    return (
        <AdminShell
            title="File Manager & Database Maintenance"
            subtitle="Browse Local/S3 media assets, schedule platform maintenance windows, manage SQL backups, and purge test tables."
        >
            <Head title="File Manager & DB Maintenance" />

            <div className="space-y-5">
                <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
                    {tabs.map((t) => {
                        const Icon = t.icon;
                        const active = tab === t.key;
                        return (
                            <button
                                key={t.key}
                                type="button"
                                onClick={() => setTab(t.key)}
                                className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
                                    active
                                        ? 'bg-teal-700 text-white'
                                        : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                                }`}
                            >
                                <Icon className="h-4 w-4" />
                                {t.label}
                            </button>
                        );
                    })}
                </div>

                {/* 1. File Manager */}
                {tab === 'files' && (
                    <div className="space-y-5">
                        {/* Disk Switcher & Upload Panel */}
                        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
                                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Storage Disk</p>
                                <div className="flex gap-2">
                                    <button
                                        type="button"
                                        onClick={() => browseFolder('')}
                                        className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold ${
                                            activeStorage !== 's3'
                                                ? 'border-teal-700 bg-teal-50 text-teal-800'
                                                : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                                        }`}
                                    >
                                        <HardDrive className="h-4 w-4" />
                                        Local Public
                                    </button>
                                    <button
                                        type="button"
                                        disabled={!s3Enabled && activeStorage !== 's3'}
                                        onClick={() => browseFolder('')}
                                        className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold disabled:opacity-50 ${
                                            activeStorage === 's3'
                                                ? 'border-teal-700 bg-teal-50 text-teal-800'
                                                : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                                        }`}
                                    >
                                        <Archive className="h-4 w-4" />
                                        Amazon S3
                                    </button>
                                </div>
                                <div className="flex items-center justify-between text-xs text-slate-500 pt-1">
                                    <span>Folders: {resolvedFolderCount}</span>
                                    <span>Files: {resolvedFileCount}</span>
                                </div>
                            </div>

                            <form
                                onSubmit={handleUploadFiles}
                                className="lg:col-span-2 rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-3"
                            >
                                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                                    Upload to Current Folder ({storage.toUpperCase()})
                                </p>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <FormField name="fm_images" label="Upload Images (Multi-select)">
                                        <input
                                            id="fm_images"
                                            type="file"
                                            multiple
                                            accept="image/*"
                                            onChange={(e) => setUploadImages(e.target.files)}
                                            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs file:mr-2 file:rounded file:border-0 file:bg-teal-50 file:px-2.5 file:py-1 file:text-xs file:font-semibold file:text-teal-800"
                                        />
                                    </FormField>
                                    <FormField name="fm_zip" label="Or Extract ZIP Archive">
                                        <input
                                            id="fm_zip"
                                            type="file"
                                            accept=".zip"
                                            onChange={(e) => setUploadZip(e.target.files?.[0] ?? null)}
                                            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs file:mr-2 file:rounded file:border-0 file:bg-slate-100 file:px-2.5 file:py-1 file:text-xs file:font-semibold file:text-slate-700"
                                        />
                                    </FormField>
                                </div>
                                <div className="flex justify-end">
                                    <button
                                        type="submit"
                                        disabled={uploading}
                                        className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                                    >
                                        {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
                                        Upload Media
                                    </button>
                                </div>
                            </form>
                        </div>

                        {/* Breadcrumbs + Search */}
                        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-4">
                            <div className="flex flex-wrap items-center justify-between gap-3">
                                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                                    {parent_token && (
                                        <button
                                            type="button"
                                            onClick={() => browseFolder(parent_token)}
                                            className="rounded-md border border-slate-200 px-2 py-1 font-medium text-slate-700 hover:bg-slate-50"
                                        >
                                            ← Up
                                        </button>
                                    )}
                                    {crumbs.length > 0 ? (
                                        crumbs.map((c, idx) => (
                                            <button
                                                key={c.token}
                                                type="button"
                                                onClick={() => browseFolder(c.token)}
                                                className={`rounded-md px-2 py-1 font-medium ${
                                                    idx === crumbs.length - 1
                                                        ? 'bg-teal-50 text-teal-800 font-semibold'
                                                        : 'text-slate-600 hover:bg-slate-100'
                                                }`}
                                            >
                                                {c.name}
                                            </button>
                                        ))
                                    ) : (
                                        <span className="font-semibold text-slate-700">/ public</span>
                                    )}
                                </div>

                                <input
                                    type="search"
                                    value={fileSearch}
                                    onChange={(e) => setFileSearch(e.target.value)}
                                    placeholder="Filter files in folder..."
                                    className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:border-teal-700 focus:outline-none"
                                />
                            </div>

                            {filteredFiles.length === 0 ? (
                                <div className="py-12 text-center text-xs text-slate-500">
                                    <FolderOpen className="h-8 w-8 mx-auto mb-2 text-slate-400" />
                                    No files or folders in this directory.
                                </div>
                            ) : (
                                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
                                    {filteredFiles.map((item) => (
                                        <div
                                            key={item.id}
                                            className="group rounded-xl border border-slate-200 bg-slate-50/40 p-2.5 flex flex-col justify-between hover:border-teal-300 transition-colors"
                                        >
                                            {item.type === 'folder' ? (
                                                <button
                                                    type="button"
                                                    onClick={() => browseFolder(item.path)}
                                                    className="flex flex-col items-center justify-center py-4 text-center"
                                                >
                                                    <Folder className="h-10 w-10 text-amber-500 mb-2" />
                                                    <span className="text-xs font-semibold text-slate-800 truncate w-full">
                                                        {item.name}
                                                    </span>
                                                </button>
                                            ) : (
                                                <>
                                                    <div className="aspect-square rounded-lg bg-white border border-slate-200 overflow-hidden flex items-center justify-center mb-2">
                                                        {item.is_image && item.url ? (
                                                            <img
                                                                src={item.url}
                                                                alt={item.name}
                                                                className="h-full w-full object-cover"
                                                            />
                                                        ) : (
                                                            <FileIcon className="h-8 w-8 text-slate-400" />
                                                        )}
                                                    </div>
                                                    <div>
                                                        <p className="text-xs font-medium text-slate-800 truncate" title={item.name}>
                                                            {item.name}
                                                        </p>
                                                        {item.size && (
                                                            <p className="text-[11px] text-slate-400">{item.size}</p>
                                                        )}
                                                    </div>
                                                    <div className="mt-2 flex items-center justify-between gap-1 border-t border-slate-200 pt-2">
                                                        <button
                                                            type="button"
                                                            onClick={() => copyPublicUrl(item)}
                                                            className="rounded p-1 text-slate-600 hover:bg-slate-200"
                                                            title="Copy URL"
                                                        >
                                                            {copiedPath === item.path ? (
                                                                <Check className="h-3.5 w-3.5 text-emerald-600" />
                                                            ) : (
                                                                <Copy className="h-3.5 w-3.5" />
                                                            )}
                                                        </button>
                                                        <a
                                                            href={`/admin/business-settings/file-manager/download/${encodeURIComponent(
                                                                btoa(item.path),
                                                            )}/${storage === 's3' ? 's3' : 'public'}`}
                                                            className="rounded p-1 text-slate-600 hover:bg-slate-200"
                                                            title="Download"
                                                        >
                                                            <Download className="h-3.5 w-3.5" />
                                                        </a>
                                                        <button
                                                            type="button"
                                                            onClick={() => setDeleteFileTarget(item)}
                                                            className="rounded p-1 text-rose-600 hover:bg-rose-100"
                                                            title="Delete"
                                                        >
                                                            <Trash2 className="h-3.5 w-3.5" />
                                                        </button>
                                                    </div>
                                                </>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            )}

                            {filePagination && filePagination.lastPage > 1 && (
                                <div className="flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-600">
                                    <span>
                                        Page {filePagination.currentPage} of {filePagination.lastPage}
                                    </span>
                                    <div className="flex gap-1.5">
                                        <button
                                            type="button"
                                            disabled={filePagination.currentPage <= 1}
                                            onClick={() =>
                                                router.get(
                                                    `/admin/business-settings/file-manager/index/${folder_path}/${storage}`,
                                                    { page: filePagination.currentPage - 1 },
                                                )
                                            }
                                            className="rounded-lg border border-slate-300 px-3 py-1 disabled:opacity-40"
                                        >
                                            Prev
                                        </button>
                                        <button
                                            type="button"
                                            disabled={filePagination.currentPage >= filePagination.lastPage}
                                            onClick={() =>
                                                router.get(
                                                    `/admin/business-settings/file-manager/index/${folder_path}/${storage}`,
                                                    { page: filePagination.currentPage + 1 },
                                                )
                                            }
                                            className="rounded-lg border border-slate-300 px-3 py-1 disabled:opacity-40"
                                        >
                                            Next
                                        </button>
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                )}

                {/* 2. Maintenance Mode Scheduler */}
                {tab === 'maintenance' && (
                    <form onSubmit={saveMaintenance} className="space-y-5">
                        <FormSection
                            title="Platform Maintenance Mode & Window Scheduler"
                            description="Temporarily pause storefront, customer app, or vendor app access during scheduled upgrades."
                            columns={2}
                        >
                            <div className="md:col-span-2 flex items-center justify-between rounded-lg border border-amber-200 bg-amber-50/60 px-4 py-3">
                                <div>
                                    <p className="text-sm font-semibold text-slate-900">Enable Maintenance Mode</p>
                                    <p className="text-xs text-slate-600">
                                        Selected customer &amp; vendor apps will display the maintenance notice below.
                                    </p>
                                </div>
                                <StatusToggle
                                    checked={maintActive}
                                    label="Toggle Maintenance Mode"
                                    onToggle={async (next) => setMaintActive(next)}
                                />
                            </div>

                            <FormField name="maint_duration" label="Duration Schedule">
                                <select
                                    id="maint_duration"
                                    value={maintDuration}
                                    onChange={(e) => setMaintDuration(e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                                >
                                    <option value="until_change">Until I Change It Manually</option>
                                    <option value="customize">Scheduled Date &amp; Time Window</option>
                                </select>
                            </FormField>

                            <FormField name="maint_systems" label="Affected Surfaces">
                                <div className="flex flex-wrap gap-2 pt-1">
                                    {[
                                        { key: 'user_mobile_app', label: 'Customer App' },
                                        { key: 'react_website', label: 'Customer Web' },
                                        { key: 'vendor_panel', label: 'Vendor Panel' },
                                        { key: 'admin_employee_panel', label: 'Admin Employee Panel' },
                                    ].map((sys) => (
                                        <label
                                            key={sys.key}
                                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 cursor-pointer"
                                        >
                                            <input
                                                type="checkbox"
                                                checked={maintSystems.includes(sys.key)}
                                                onChange={() => toggleMaintSystem(sys.key)}
                                                className="h-3.5 w-3.5 rounded border-slate-300 text-teal-700"
                                            />
                                            {sys.label}
                                        </label>
                                    ))}
                                </div>
                            </FormField>

                            {maintDuration === 'customize' && (
                                <>
                                    <FormField name="maint_start" label="Window Start (SGT)">
                                        <input
                                            id="maint_start"
                                            type="datetime-local"
                                            value={maintStart}
                                            onChange={(e) => setMaintStart(e.target.value)}
                                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                        />
                                    </FormField>
                                    <FormField name="maint_end" label="Window End (SGT)">
                                        <input
                                            id="maint_end"
                                            type="datetime-local"
                                            value={maintEnd}
                                            onChange={(e) => setMaintEnd(e.target.value)}
                                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                        />
                                    </FormField>
                                </>
                            )}

                            <FormField name="maint_headline" label="Maintenance Headline" className="md:col-span-2">
                                <input
                                    id="maint_headline"
                                    type="text"
                                    value={maintHeadline}
                                    onChange={(e) => setMaintHeadline(e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                />
                            </FormField>

                            <FormField name="maint_body" label="Customer-Facing Message" className="md:col-span-2">
                                <textarea
                                    id="maint_body"
                                    rows={3}
                                    value={maintBody}
                                    onChange={(e) => setMaintBody(e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                />
                            </FormField>

                            <div className="flex items-center justify-between rounded-lg border border-slate-200 px-4 py-3">
                                <span className="text-sm text-slate-800">Display Support Email</span>
                                <StatusToggle
                                    checked={showSupportEmail}
                                    label="Show Support Email"
                                    onToggle={async (next) => setShowSupportEmail(next)}
                                />
                            </div>
                            <div className="flex items-center justify-between rounded-lg border border-slate-200 px-4 py-3">
                                <span className="text-sm text-slate-800">Display Support Phone</span>
                                <StatusToggle
                                    checked={showSupportPhone}
                                    label="Show Support Phone"
                                    onToggle={async (next) => setShowSupportPhone(next)}
                                />
                            </div>

                            <div className="md:col-span-2 flex justify-end pt-2">
                                <button
                                    type="submit"
                                    disabled={savingMaint}
                                    className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                                >
                                    {savingMaint ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                                    Save Maintenance Schedule
                                </button>
                            </div>
                        </FormSection>
                    </form>
                )}

                {/* 3. DB Backup & Restore */}
                {tab === 'backup' && (
                    <div className="space-y-5">
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                                <p className="text-xs text-slate-500">Stored Backups</p>
                                <p className="mt-1 text-2xl font-bold tabular-nums text-slate-900">
                                    {stats.count ?? backups.length}
                                </p>
                            </div>
                            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                                <p className="text-xs text-slate-500">Total Archive Size</p>
                                <p className="mt-1 text-2xl font-bold tabular-nums text-teal-700">
                                    {stats.total_size ?? '0 B'}
                                </p>
                            </div>
                            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                                <p className="text-xs text-slate-500">Latest Backup</p>
                                <p className="mt-1 text-sm font-semibold text-slate-900 truncate">
                                    {stats.latest ?? 'None yet'}
                                </p>
                            </div>
                            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                                <p className="text-xs text-slate-500">Database Engine</p>
                                <p className="mt-1 text-sm font-semibold text-slate-900 uppercase">
                                    {stats.driver ?? 'MySQL (new_sample)'}
                                </p>
                            </div>
                        </div>

                        <form onSubmit={createBackup}>
                            <FormSection
                                title="Generate New Database Backup"
                                description="Creates a consistent MySQL snapshot on local protected storage."
                                columns={3}
                            >
                                <FormField name="backup_scope" label="Backup Scope">
                                    <select
                                        id="backup_scope"
                                        value={backupScope}
                                        onChange={(e) => setBackupScope(e.target.value as 'full' | 'structure')}
                                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                                    >
                                        <option value="full">Full Database (Schema + Data)</option>
                                        <option value="structure">Structure Only (DDL)</option>
                                    </select>
                                </FormField>
                                <FormField name="backup_note" label="Backup Note (Optional)">
                                    <input
                                        id="backup_note"
                                        type="text"
                                        value={backupNote}
                                        onChange={(e) => setBackupNote(e.target.value)}
                                        placeholder="e.g. Pre-release snapshot"
                                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                    />
                                </FormField>
                                <div className="flex items-end justify-between gap-3">
                                    <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 pb-2">
                                        <input
                                            type="checkbox"
                                            checked={backupCompress}
                                            onChange={(e) => setBackupCompress(e.target.checked)}
                                            className="h-4 w-4 rounded border-slate-300 text-teal-700"
                                        />
                                        Gzip (.sql.gz)
                                    </label>
                                    <button
                                        type="submit"
                                        disabled={creatingBackup}
                                        className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                                    >
                                        {creatingBackup ? (
                                            <Loader2 className="h-4 w-4 animate-spin" />
                                        ) : (
                                            <Database className="h-4 w-4" />
                                        )}
                                        Create Backup
                                    </button>
                                </div>
                            </FormSection>
                        </form>

                        <DataTable
                            columns={backupColumns}
                            data={backupRowsWithId}
                            emptyState={{
                                icon: <Database className="h-8 w-8" />,
                                title: 'No database backups found',
                                description: 'Generate your first backup snapshot above.',
                            }}
                        />

                        {/* Guarded Restore Section */}
                        <form onSubmit={handleRunRestore}>
                            <FormSection
                                title="Restore Database Snapshot (Destructive)"
                                description="Protected by admin password, explicit RESTORE confirmation token, and automatic pre-restore snapshot."
                                columns={2}
                            >
                                <div className="md:col-span-2 flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-900">
                                    <ShieldAlert className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
                                    <span>
                                        Restoring replaces live tables in <code>new_sample</code>. Only proceed during a maintenance window.
                                    </span>
                                </div>

                                <FormField name="upload_sql" label="Upload External .sql / .sql.gz">
                                    <div className="flex gap-2">
                                        <input
                                            id="upload_sql"
                                            type="file"
                                            accept=".sql,.gz"
                                            onChange={(e) => setRestoreFileUpload(e.target.files?.[0] ?? null)}
                                            className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                                        />
                                        <button
                                            type="button"
                                            disabled={!restoreFileUpload || restoring}
                                            onClick={handleUploadRestoreDump}
                                            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                                        >
                                            Upload
                                        </button>
                                    </div>
                                </FormField>

                                <FormField name="restore_file" label="Select Snapshot to Restore" required>
                                    <select
                                        id="restore_file"
                                        value={selectedRestoreFile}
                                        onChange={(e) => setSelectedRestoreFile(e.target.value)}
                                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                                    >
                                        <option value="">-- Choose backup file --</option>
                                        {normalizedBackups.map((b) => (
                                            <option key={b.file} value={b.file}>
                                                {b.file} ({b.size_human ?? 'SQL'})
                                            </option>
                                        ))}
                                    </select>
                                </FormField>

                                <FormField name="restore_token" label='Type "RESTORE" to Arm' required>
                                    <input
                                        id="restore_token"
                                        type="text"
                                        value={restoreConfirmText}
                                        onChange={(e) => setRestoreConfirmText(e.target.value)}
                                        placeholder="RESTORE"
                                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                                    />
                                </FormField>

                                <FormField name="restore_password" label="Admin Password Verification" required>
                                    <input
                                        id="restore_password"
                                        type="password"
                                        value={restorePassword}
                                        onChange={(e) => setRestorePassword(e.target.value)}
                                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                    />
                                </FormField>

                                <div className="md:col-span-2 flex justify-end">
                                    <button
                                        type="submit"
                                        disabled={
                                            restoring ||
                                            restoreConfirmText.trim() !== 'RESTORE' ||
                                            !restorePassword ||
                                            !selectedRestoreFile
                                        }
                                        className="inline-flex items-center gap-2 rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
                                    >
                                        {restoring ? <Loader2 className="h-4 w-4 animate-spin" /> : <RotateCcw className="h-4 w-4" />}
                                        Execute Database Restore
                                    </button>
                                </div>
                            </FormSection>
                        </form>
                    </div>
                )}

                {/* 4. Clean DB Utility */}
                {tab === 'clean' && (
                    <div className="space-y-5">
                        <div className="flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3.5 text-xs text-rose-900">
                            <AlertTriangle className="h-5 w-5 text-rose-600 shrink-0 mt-0.5" />
                            <div>
                                <p className="font-semibold text-sm">Clean Database Utility — Irreversible Truncation</p>
                                <p className="mt-0.5">
                                    Only truncate staging/test tables after taking a full backup. Core business settings, admin roles,
                                    and Singapore coverage zones are protected by the backend service.
                                </p>
                            </div>
                        </div>

                        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
                            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                                <span className="text-sm font-semibold text-slate-900">
                                    Select Tables to Truncate ({selectedCleanTables.length} selected)
                                </span>
                                <div className="flex gap-2">
                                    <button
                                        type="button"
                                        onClick={() => setSelectedCleanTables(cleanTableList.map((t) => t.table))}
                                        className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                                    >
                                        Select All
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setSelectedCleanTables([])}
                                        className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                                    >
                                        Clear Selection
                                    </button>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                                {cleanTableList.map((item) => {
                                    const checked = selectedCleanTables.includes(item.table);
                                    return (
                                        <label
                                            key={item.table}
                                            className={`flex items-center justify-between rounded-xl border p-3.5 cursor-pointer transition-colors ${
                                                checked
                                                    ? 'border-rose-400 bg-rose-50/50'
                                                    : 'border-slate-200 hover:bg-slate-50'
                                            }`}
                                        >
                                            <div className="flex items-center gap-2.5">
                                                <input
                                                    type="checkbox"
                                                    checked={checked}
                                                    onChange={() =>
                                                        setSelectedCleanTables((prev) =>
                                                            prev.includes(item.table)
                                                                ? prev.filter((x) => x !== item.table)
                                                                : [...prev, item.table],
                                                        )
                                                    }
                                                    className="h-4 w-4 rounded border-slate-300 text-rose-600 focus:ring-rose-600"
                                                />
                                                <div>
                                                    <p className="text-xs font-semibold text-slate-900">
                                                        {item.label ?? item.table}
                                                    </p>
                                                    <p className="text-[11px] font-mono text-slate-500">{item.table}</p>
                                                </div>
                                            </div>
                                            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold tabular-nums text-slate-700">
                                                {item.count.toLocaleString()}
                                            </span>
                                        </label>
                                    );
                                })}
                            </div>

                            <div className="flex justify-end pt-2 border-t border-slate-100">
                                <button
                                    type="button"
                                    disabled={selectedCleanTables.length === 0}
                                    onClick={() => setConfirmCleanOpen(true)}
                                    className="inline-flex items-center gap-2 rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
                                >
                                    <Trash2 className="h-4 w-4" />
                                    Clean Selected Tables ({selectedCleanTables.length})
                                </button>
                            </div>
                        </div>
                    </div>
                )}
            </div>

            <ConfirmModal
                open={deleteFileTarget !== null}
                onOpenChange={(open) => !open && setDeleteFileTarget(null)}
                title="Delete Media File"
                description={`Permanently delete "${deleteFileTarget?.name}" from ${storage.toUpperCase()} storage?`}
                confirmLabel="Delete File"
                tone="danger"
                onConfirm={handleDeleteFile}
            />

            <ConfirmModal
                open={deleteBackupFile !== null}
                onOpenChange={(open) => !open && setDeleteBackupFile(null)}
                title="Delete Database Backup"
                description={`Delete backup archive "${deleteBackupFile}"?`}
                confirmLabel="Delete Backup"
                tone="danger"
                onConfirm={confirmDeleteBackup}
            />

            <ConfirmModal
                open={confirmCleanOpen}
                onOpenChange={setConfirmCleanOpen}
                title="Confirm Database Table Truncation"
                description={`You are about to permanently delete all rows from ${selectedCleanTables.length} table(s): ${selectedCleanTables.join(', ')}.`}
                confirmLabel="Truncate Selected Tables"
                tone="danger"
                onConfirm={runCleanDb}
            />
        </AdminShell>
    );
}
