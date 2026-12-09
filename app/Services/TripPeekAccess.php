<?php

namespace App\Services;

use App\Models\Trip;
use Illuminate\Http\Request;

class TripPeekAccess
{
    public function granted(Request $request, Trip $trip): bool
    {
        $grant = $request->session()->get('trip_peek_grant');

        return is_string($grant) && hash_equals($this->signature($trip), $grant);
    }

    public function signature(Trip $trip): string
    {
        return hash_hmac('sha256', $trip->id.':'.$trip->peek_version, (string) config('app.key'));
    }
}
