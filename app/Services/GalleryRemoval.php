<?php

namespace App\Services;

use App\Models\Gallery;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use RuntimeException;

class GalleryRemoval
{
    public function delete(Gallery $gallery, bool $deleteDriveFiles = false): void
    {
        DB::transaction(function () use ($gallery, $deleteDriveFiles) {
            $photo = Gallery::query()->whereKey($gallery->id)->lockForUpdate()->firstOrFail();
            $paths = [$photo->path, ...$photo->images()->pluck('path')->all()];
            $disk = Storage::disk('local');

            foreach ($paths as $path) {
                if (str_starts_with($path, 'drive:')) {
                    if ($deleteDriveFiles) {
                        app(GoogleDriveGallery::class)->delete($path);
                    }
                } elseif ($disk->exists($path) && ! $disk->delete($path)) {
                    throw new RuntimeException('Foto gagal dihapus dari penyimpanan.');
                }
            }

            $photo->delete();
        });
    }
}
