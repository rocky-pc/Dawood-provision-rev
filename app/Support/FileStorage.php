<?php

namespace App\Support;

use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Intervention\Image\Drivers\Gd\Driver as GdDriver;
use Intervention\Image\ImageManager;

class FileStorage
{
    public const MAX_DEFAULT_BYTES = 2 * 1024 * 1024;
    public const MAX_MEDIA_BYTES = 20 * 1024 * 1024;

    public const IMAGE_EXTENSIONS = ['jpeg', 'jpg', 'png', 'gif', 'webp', 'ico'];
    public const VIDEO_EXTENSIONS = ['mp4', 'webm', 'ogg', 'mov', '3gp', 'mkv'];
    public const DOC_EXTENSIONS = ['pdf', 'doc', 'docx', 'xlsx', 'csv'];

    public static function validateFile(UploadedFile $file, array $allowedExtensions = self::IMAGE_EXTENSIONS, int $maxBytes = self::MAX_DEFAULT_BYTES): void
    {
        $ext = strtolower($file->getClientOriginalExtension());
        if (! in_array($ext, $allowedExtensions, true)) {
            throw ValidationException::withMessages([
                'file' => ["Unsupported file extension .{$ext}."],
            ]);
        }

        if ($file->getSize() > $maxBytes) {
            $mb = round($maxBytes / (1024 * 1024), 1);
            throw ValidationException::withMessages([
                'file' => ["File exceeds maximum allowed size of {$mb} MB."],
            ]);
        }
    }

    public static function uploadImage(string $directory, UploadedFile $file, ?string $oldPath = null): string
    {
        self::validateFile($file, self::IMAGE_EXTENSIONS, self::MAX_DEFAULT_BYTES);

        $disk = self::disk();
        if ($oldPath) {
            Storage::disk($disk)->delete(trim($directory, '/').'/'.ltrim($oldPath, '/'));
        }

        $ext = strtolower($file->getClientOriginalExtension());
        $directory = trim($directory, '/');

        if (in_array($ext, ['jpg', 'jpeg', 'png'], true) && extension_loaded('gd')) {
            $filename = Str::uuid()->toString().'.webp';
            $manager = new ImageManager(new GdDriver());
            $encoded = $manager->read($file->getRealPath())->toWebp(80);
            Storage::disk($disk)->put("{$directory}/{$filename}", (string) $encoded);
            return $filename;
        }

        $filename = Str::uuid()->toString().'.'.$ext;
        Storage::disk($disk)->putFileAs($directory, $file, $filename);
        return $filename;
    }

    public static function uploadDocument(string $directory, UploadedFile $file, ?string $oldPath = null): string
    {
        self::validateFile($file, array_merge(self::IMAGE_EXTENSIONS, self::DOC_EXTENSIONS), self::MAX_DEFAULT_BYTES);

        $disk = self::disk();
        if ($oldPath) {
            Storage::disk($disk)->delete(trim($directory, '/').'/'.ltrim($oldPath, '/'));
        }

        $filename = Str::uuid()->toString().'.'.strtolower($file->getClientOriginalExtension());
        Storage::disk($disk)->putFileAs(trim($directory, '/'), $file, $filename);
        return $filename;
    }

    public static function disk(): string
    {
        return config('filesystems.default', 'public') === 's3' ? 's3' : 'public';
    }

    public static function url(string $directory, ?string $filename, ?string $fallback = null): ?string
    {
        $filename = trim((string) $filename);
        if ($filename === '') {
            return $fallback;
        }

        if (str_starts_with($filename, 'http://') || str_starts_with($filename, 'https://') || str_starts_with($filename, '/')) {
            return $filename;
        }

        $dir = trim($directory, '/');
        $cleanName = ltrim($filename, '/');
        $path = $dir !== '' && ! str_starts_with($cleanName, $dir.'/')
            ? "{$dir}/{$cleanName}"
            : $cleanName;

        $disk = self::disk();
        if ($disk === 'public') {
            return '/storage/'.$path;
        }

        return Storage::disk($disk)->url($path);
    }
}
