<?php

namespace App\Http\Controllers;

use App\Models\Gallery;
use App\Models\GalleryImage;
use App\Models\GoogleDriveConnection;
use App\Models\Trip;
use App\Services\GalleryVisitor;
use App\Services\GoogleDriveGallery;
use App\Services\TripPeekAccess;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;
use RuntimeException;
use Symfony\Component\HttpFoundation\StreamedResponse;
use Throwable;

class GalleryController extends Controller
{
    public function index(Request $request, TripPeekAccess $peek, GalleryVisitor $visitor, GoogleDriveGallery $drive): Response
    {
        $trip = $this->trip();
        $filter = $request->validate([
            'day' => ['nullable', 'integer', Rule::exists('trip_days', 'id')->where('trip_id', $trip->id)],
        ]);
        $photos = Gallery::query()->whereHas('tripDay', fn (Builder $query) => $query->where('trip_id', $trip->id))
            ->when(! empty($filter['day']), fn (Builder $query) => $query->where('trip_day_id', $filter['day']))
            ->with(['tripDay', 'images'])->withCount(['likes', 'comments'])
            ->withExists(['likes as liked' => fn (Builder $query) => $visitor->scopeOwner($query, $request)])
            ->latest('id')->paginate(18)->withQueryString()
            ->through(fn (Gallery $photo) => [
                'id' => $photo->id,
                'url' => route('gallery.file', $photo),
                'images' => array_merge([route('gallery.file', $photo)], $photo->images->map(fn (GalleryImage $image) => route('gallery.image', ['gallery' => $photo, 'image' => $image]))->all()),
                'caption' => $photo->caption,
                'day' => $photo->tripDay->day_number,
                'dayLabel' => $photo->tripDay->day_number === 0 ? 'Hari Persiapan' : 'Hari '.$photo->tripDay->day_number,
                'uploader' => $photo->uploader_name,
                'uploadedAt' => $photo->created_at?->toIso8601String(),
                'likesCount' => $photo->likes_count,
                'commentsCount' => $photo->comments_count,
                'liked' => (bool) $photo->liked,
            ]);
        $user = $request->user();

        return Inertia::render('gallery', [
            'days' => $trip->days()->orderBy('day_number')->get()->map(fn ($day) => [
                'id' => $day->id,
                'number' => $day->day_number,
                'label' => $day->day_number === 0 ? 'Hari Persiapan' : 'Hari '.$day->day_number,
                'date' => $day->date->toDateString(),
            ]),
            'photos' => $photos,
            'selectedDay' => isset($filter['day']) ? (int) $filter['day'] : null,
            'canUpload' => $user !== null && $user->is_approved && ($user->hasRole('admin') || ($user->hasRole('peserta') && $peek->granted($request, $trip))),
            'isAdmin' => $user !== null && $user->can('manage-trip'),
            'drive' => $user !== null && $user->can('manage-trip') ? [
                'configured' => $drive->configured(),
                'connected' => GoogleDriveConnection::whereKey(1)->exists(),
            ] : null,
        ]);
    }

    public function file(Request $request, Gallery $gallery): StreamedResponse
    {
        $this->ensureCurrentTrip($gallery);

        return $this->respondFile($gallery->path, $request->boolean('download'), 'foto-galeri-'.$gallery->id);
    }

    public function image(Request $request, Gallery $gallery, GalleryImage $image): StreamedResponse
    {
        $this->ensureCurrentTrip($gallery);
        abort_unless($image->gallery_id === $gallery->id, 404);

        return $this->respondFile($image->path, $request->boolean('download'), 'foto-galeri-'.$gallery->id.'-'.$image->position);
    }

    private function respondFile(string $path, bool $download = false, string $downloadName = 'foto-galeri'): StreamedResponse
    {
        if (str_starts_with($path, 'drive:')) {
            try {
                $result = app(GoogleDriveGallery::class)->download($path);
            } catch (Throwable $exception) {
                Log::error('Foto Google Drive gagal dibaca.', ['exception_type' => $exception::class]);
                abort(503, 'Foto Google Drive belum dapat ditampilkan.');
            }
            $stream = $result->getBody();
            $contentType = $result->getHeaderLine('Content-Type');
            $headers = ['Content-Type' => $contentType, 'X-Content-Type-Options' => 'nosniff', 'Cache-Control' => 'public, max-age=3600'];
            if ($download) {
                $mimeType = strtolower(trim(explode(';', $contentType)[0]));
                $extension = match ($mimeType) {
                    'image/png' => 'png',
                    'image/webp' => 'webp',
                    default => 'jpg',
                };
                $headers['Content-Disposition'] = "attachment; filename=\"{$downloadName}.{$extension}\"";
            }

            return response()->stream(function () use ($stream) {
                while (! $stream->eof()) {
                    echo $stream->read(65536);
                }
            }, 200, $headers);
        }
        $disk = Storage::disk('local');
        abort_unless($disk->exists($path), 404);

        if ($download) {
            $extension = strtolower(pathinfo($path, PATHINFO_EXTENSION));
            if (! in_array($extension, ['jpg', 'jpeg', 'png', 'webp'], true)) {
                $extension = 'jpg';
            }

            return $disk->download($path, "{$downloadName}.{$extension}", [
                'X-Content-Type-Options' => 'nosniff',
                'Cache-Control' => 'public, max-age=3600',
            ]);
        }

        return $disk->response($path, null, ['X-Content-Type-Options' => 'nosniff', 'Cache-Control' => 'public, max-age=3600']);
    }

    public function store(Request $request, TripPeekAccess $peek): RedirectResponse
    {
        $trip = $this->trip();
        $user = $request->user();
        abort_unless($user && ($user->hasRole('admin') || ($user->hasRole('peserta') && $peek->granted($request, $trip))), 403);
        $imageRules = ['required', 'image', 'mimes:jpg,jpeg,png,webp', 'max:5120', 'dimensions:min_width=1,min_height=1,max_width=12000,max_height=12000'];
        $multiple = $request->has('photos');
        $data = $request->validate([
            ...($multiple ? ['photos' => ['required', 'array', 'min:1', 'max:10'], 'photos.*' => $imageRules] : ['photo' => $imageRules]),
            'trip_day_id' => ['required', 'integer', Rule::exists('trip_days', 'id')->where('trip_id', $trip->id)],
            'caption' => ['nullable', 'string', 'max:500'],
        ]);
        $files = $multiple ? $data['photos'] : [$data['photo']];
        $useDrive = GoogleDriveConnection::whereKey(1)->exists();
        $drive = app(GoogleDriveGallery::class);
        $paths = [];
        try {
            foreach ($files as $file) {
                if ($useDrive) {
                    try {
                        $path = $drive->upload($file);
                    } catch (Throwable $exception) {
                        Log::error('Unggahan Google Drive gagal.', ['exception_type' => $exception::class]);
                        throw ValidationException::withMessages(['photos' => 'Unggahan ke Google Drive gagal. Hubungi admin untuk memeriksa koneksi dan kuota.']);
                    }
                } else {
                    $path = $file->store('gallery', 'local');
                }
                if ($path === false) {
                    throw new RuntimeException('Foto gagal disimpan. Periksa penyimpanan server.');
                }
                $paths[] = $path;
            }
            DB::transaction(function () use ($data, $user, $paths) {
                $gallery = Gallery::create([
                    'trip_day_id' => $data['trip_day_id'],
                    'user_id' => $user->id,
                    'uploader_name' => $user->name,
                    'path' => $paths[0],
                    'caption' => $data['caption'] ?? null,
                ]);
                foreach (array_slice($paths, 1) as $position => $path) {
                    $gallery->images()->create(['path' => $path, 'position' => $position + 1]);
                }
            });
        } catch (Throwable $exception) {
            foreach ($paths as $path) {
                try {
                    if (str_starts_with($path, 'drive:')) {
                        $drive->removeFailedUpload($path);
                    } elseif (! Storage::disk('local')->delete($path)) {
                        throw new RuntimeException('Gagal membersihkan foto setelah penyimpanan database gagal.');
                    }
                } catch (Throwable $cleanup) {
                    Log::error('Gagal membersihkan foto setelah unggahan gagal.', ['exception_type' => $cleanup::class]);
                }
            }
            throw $exception;
        }

        return to_route('gallery.index');
    }

    public function destroy(Gallery $gallery): RedirectResponse
    {
        Gate::authorize('manage-trip');
        $this->ensureCurrentTrip($gallery);
        DB::transaction(function () use ($gallery) {
            $photo = Gallery::whereKey($gallery->id)->lockForUpdate()->firstOrFail();
            $disk = Storage::disk('local');
            foreach ([$photo->path, ...$photo->images()->pluck('path')->all()] as $path) {
                if (str_starts_with($path, 'drive:')) {
                    continue;
                }
                if ($disk->exists($path) && ! $disk->delete($path)) {
                    throw new RuntimeException('Foto gagal dihapus dari penyimpanan.');
                }
            }
            $photo->delete();
        });

        return to_route('gallery.index');
    }

    private function trip(): Trip
    {
        return Trip::where('slug', 'trip-awal-tahun-2027')->firstOrFail();
    }

    public function ensureCurrentTrip(Gallery $gallery): void
    {
        abort_unless($gallery->tripDay()->where('trip_id', $this->trip()->id)->exists(), 404);
    }
}
