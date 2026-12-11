<?php

namespace App\Services;

use App\Models\Trip;
use Illuminate\Http\Request;

class TripMusicAccess
{
    public function canListen(Request $request): bool
    {
        if ($user = $request->user()) {
            return $user->is_approved === true;
        }

        $trip = Trip::where('slug', 'trip-awal-tahun-2027')->first();

        return $trip !== null && app(TripPeekAccess::class)->granted($request, $trip);
    }
}
