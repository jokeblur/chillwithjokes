<?php

namespace App\Http\Controllers;

use App\Services\TripMusicAccess;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

class TripMusicController extends Controller
{
    public function __invoke(Request $request, TripMusicAccess $access): BinaryFileResponse
    {
        abort_unless($access->canListen($request), 403);

        $path = resource_path('audio/trip-theme.mp3');
        abort_unless(is_file($path), 404);

        return response()->file($path, [
            'Cache-Control' => 'private, no-store',
            'Content-Type' => 'audio/mpeg',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }
}
