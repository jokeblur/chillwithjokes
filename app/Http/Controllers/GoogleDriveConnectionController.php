<?php

namespace App\Http\Controllers;

use App\Services\GoogleDriveGallery;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use Throwable;

class GoogleDriveConnectionController extends Controller
{
    public function connect(Request $request, GoogleDriveGallery $drive): RedirectResponse
    {
        Gate::authorize('manage-trip');
        if (! $drive->configured()) {
            return to_route('gallery.index')->withErrors(['drive' => 'Konfigurasi Google Drive belum lengkap.']);
        }
        $state = Str::random(64);
        $verifier = Str::random(96);
        $nonce = Str::random(64);
        $request->session()->put('drive_oauth', ['state' => $state, 'verifier' => $verifier, 'nonce' => $nonce]);
        $client = $drive->client();
        $client->setState($state);
        $challenge = rtrim(strtr(base64_encode(hash('sha256', $verifier, true)), '+/', '-_'), '=');

        return redirect()->away($client->createAuthUrl(null, [
            'code_challenge' => $challenge,
            'code_challenge_method' => 'S256',
            'nonce' => $nonce,
        ]));
    }

    public function callback(Request $request, GoogleDriveGallery $drive): RedirectResponse
    {
        Gate::authorize('manage-trip');
        $oauth = $request->session()->pull('drive_oauth');
        $state = $request->query('state');
        abort_unless(is_array($oauth) && isset($oauth['state'], $oauth['verifier'], $oauth['nonce'])
            && is_string($oauth['state']) && is_string($oauth['verifier']) && is_string($oauth['nonce'])
            && is_string($state) && hash_equals($oauth['state'], $state), 403);
        $code = $request->query('code');
        if (! is_string($code) || $code === '') {
            return to_route('gallery.index')->withErrors(['drive' => 'Izin Google Drive tidak diberikan.']);
        }
        try {
            $drive->connect($code, $oauth['verifier'], $oauth['nonce']);
        } catch (Throwable $exception) {
            Log::warning('Koneksi Google Drive gagal.', ['exception_type' => $exception::class]);

            return to_route('gallery.index')->withErrors(['drive' => 'Koneksi Google Drive gagal. Pastikan akun dan pengaturan OAuth benar, lalu coba lagi.']);
        }

        return to_route('gallery.index');
    }
}
