<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Support\FileStorage;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Inertia\Inertia;
use Inertia\Response;

class FileManagerController extends Controller
{
    public function index(Request $request): Response
    {
        $folder = $this->sanitizeRelativePath((string) $request->query('path', ''));
        $diskName = FileStorage::disk();
        $disk = Storage::disk($diskName);

        $directories = collect($disk->directories($folder))
            ->map(fn (string $dir) => [
                'name' => basename($dir),
                'path' => ltrim($dir, '/'),
                'type' => 'folder',
            ])
            ->values();

        $files = collect($disk->files($folder))
            ->map(fn (string $file) => [
                'name' => basename($file),
                'path' => ltrim($file, '/'),
                'size' => $disk->size($file),
                'last_modified' => date('Y-m-d H:i:s', $disk->lastModified($file)),
                'url' => $disk->url($file),
                'type' => 'file',
            ])
            ->values();

        return Inertia::render('Settings/FileManagerAndDb', [
            'activeTab' => 'file_manager',
            'storageDisk' => $diskName,
            'currentPath' => $folder,
            'directories' => $directories,
            'files' => $files,
        ]);
    }

    public function upload(Request $request): RedirectResponse|JsonResponse
    {
        $data = $request->validate([
            'path' => ['nullable', 'string', 'max:255'],
            'file' => ['nullable', 'file', 'max:2048'],
            'images' => ['nullable', 'array'],
            'images.*' => ['file', 'max:2048'],
        ]);

        if (! $request->hasFile('file') && ! $request->hasFile('images')) {
            return response()->json(['ok' => false, 'message' => 'No file provided.'], 422);
        }

        $folder = $this->sanitizeRelativePath((string) ($data['path'] ?? 'uploads'));
        $folder = $folder !== '' ? $folder : 'uploads';
        $uploaded = [];

        if ($request->hasFile('file')) {
            $file = $request->file('file');
            FileStorage::validateFile($file, array_merge(FileStorage::IMAGE_EXTENSIONS, FileStorage::DOC_EXTENSIONS), FileStorage::MAX_DEFAULT_BYTES);
            $ext = strtolower($file->getClientOriginalExtension());
            $filename = in_array($ext, FileStorage::IMAGE_EXTENSIONS, true)
                ? FileStorage::uploadImage($folder, $file)
                : FileStorage::uploadDocument($folder, $file);
            $uploaded[] = "{$folder}/{$filename}";
        }

        if ($request->hasFile('images')) {
            foreach ((array) $request->file('images') as $image) {
                $filename = FileStorage::uploadImage($folder, $image);
                $uploaded[] = "{$folder}/{$filename}";
            }
        }

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'ok' => true,
                'message' => 'Files uploaded successfully.',
                'uploaded' => $uploaded,
            ], 201);
        }

        return back()->with('success', 'Files uploaded successfully.');
    }

    public function destroy(Request $request): RedirectResponse|JsonResponse
    {
        $data = $request->validate([
            'path' => ['required', 'string', 'max:500'],
        ]);

        $target = $this->sanitizeRelativePath($data['path']);
        if ($target === '') {
            return response()->json(['ok' => false, 'message' => 'Invalid file path.'], 422);
        }

        $disk = Storage::disk(FileStorage::disk());
        if (! $disk->exists($target)) {
            if ($this->wantsRawJson($request)) {
                return response()->json(['ok' => false, 'message' => 'File not found.'], 404);
            }

            return back()->with('error', 'File not found.');
        }

        $disk->delete($target);

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'ok' => true,
                'message' => 'File deleted successfully.',
            ]);
        }

        return back()->with('success', 'File deleted successfully.');
    }

    private function sanitizeRelativePath(string $raw): string
    {
        $clean = str_replace(['\\', "\0"], ['/', ''], trim($raw));
        if (str_contains($clean, '..')) {
            abort(404, 'Invalid storage path.');
        }

        $clean = trim($clean, '/');
        if ($clean === '' || $clean === '.') {
            return '';
        }

        return $clean;
    }

    private function wantsRawJson(Request $request): bool
    {
        return $request->expectsJson() && ! $request->header('X-Inertia');
    }
}
