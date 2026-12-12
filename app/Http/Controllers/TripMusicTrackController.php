<?php

namespace App\Http\Controllers;

use App\Models\Trip;
use App\Models\TripMusicTrack;
use App\Services\TripMusicAccess;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;
use RuntimeException;
use Symfony\Component\HttpFoundation\BinaryFileResponse;
use Throwable;

class TripMusicTrackController extends Controller
{
    public function playlist(Request $request, TripMusicAccess $access): JsonResponse
    {
        abort_unless($access->canListen($request), 403);
        $trip = Trip::where('slug', 'trip-awal-tahun-2027')->firstOrFail();
        $tracks = $trip->musicTracks()->orderBy('id')->get();

        if ($tracks->isEmpty()) {
            return response()->json([[
                'id' => 'theme',
                'title' => 'Musik perjalanan',
                'artist' => null,
                'url' => route('trip.music'),
            ]])->header('Cache-Control', 'private, no-store');
        }

        return response()->json($tracks->map(fn (TripMusicTrack $track): array => [
            'id' => $track->id,
            'title' => $track->title,
            'artist' => $track->artist,
            'url' => route('trip.music.track', $track),
        ])->values())->header('Cache-Control', 'private, no-store');
    }

    public function show(Request $request, int $track, TripMusicAccess $access): BinaryFileResponse
    {
        abort_unless($access->canListen($request), 403);
        $trip = Trip::where('slug', 'trip-awal-tahun-2027')->firstOrFail();
        $record = $trip->musicTracks()->findOrFail($track);
        $path = Storage::disk('local')->path($record->path);
        abort_unless(is_file($path), 404);

        return response()->file($path, [
            'Cache-Control' => 'private, no-store',
            'Content-Type' => $record->mime_type,
            'Content-Disposition' => 'inline',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        Gate::authorize('manage-trip');
        $data = $request->validate([
            'title' => ['nullable', 'string', 'max:255'],
            'artist' => ['nullable', 'string', 'max:255'],
            'file' => [
                'required',
                'file',
                'max:20480',
                'extensions:mp3,m4a,ogg,wav',
                'mimetypes:audio/mpeg,audio/mp4,audio/x-m4a,audio/ogg,application/ogg,audio/wav,audio/x-wav,audio/vnd.wave',
            ],
        ]);

        $file = $data['file'];
        $extension = strtolower($file->getClientOriginalExtension());
        $mimeType = match ($extension) {
            'mp3' => 'audio/mpeg',
            'm4a' => 'audio/mp4',
            'ogg' => 'audio/ogg',
            'wav' => 'audio/wav',
            default => throw ValidationException::withMessages([
                'file' => 'Format lagu harus MP3, M4A, OGG, atau WAV.',
            ]),
        };
        $title = trim($data['title'] ?? pathinfo($file->getClientOriginalName(), PATHINFO_FILENAME));
        if ($title === '') {
            throw ValidationException::withMessages([
                'title' => 'Judul lagu tidak boleh kosong.',
            ]);
        }

        $path = $file->store('trip-music', 'local');
        if (! is_string($path)) {
            throw new RuntimeException('Lagu gagal disimpan. Periksa penyimpanan server.');
        }

        try {
            $trip = Trip::where('slug', 'trip-awal-tahun-2027')->firstOrFail();
            $trip->musicTracks()->create([
                'title' => $title,
                'artist' => isset($data['artist']) ? trim($data['artist']) ?: null : null,
                'path' => $path,
                'mime_type' => $mimeType,
            ]);
        } catch (Throwable $exception) {
            if (! Storage::disk('local')->delete($path)) {
                Log::error('Gagal membersihkan file lagu setelah penyimpanan database gagal.');
            }
            throw $exception;
        }

        return to_route('dashboard')->with('music_message', 'Lagu berhasil diunggah.');
    }

    public function destroy(int $track): RedirectResponse
    {
        Gate::authorize('manage-trip');
        $trip = Trip::where('slug', 'trip-awal-tahun-2027')->firstOrFail();
        $record = $trip->musicTracks()->findOrFail($track);
        if (! Storage::disk('local')->delete($record->path)) {
            throw new RuntimeException('File lagu gagal dihapus. Periksa penyimpanan server.');
        }
        $record->delete();

        return to_route('dashboard')->with('music_message', 'Lagu berhasil dihapus.');
    }
}
