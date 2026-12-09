<?php

namespace App\Http\Middleware;

use App\Models\Trip;
use App\Services\TripAwards;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class TrackTripAwards
{
    public function __construct(private TripAwards $awards) {}

    public function handle(Request $request, Closure $next): Response
    {
        if ($request->isMethod('GET') && ! $request->is(
            'dashboard', 'rundown', 'packing', 'info-trip', 'galeri',
            'penghargaan', 'penghargaan/sertifikat/*', 'packing-pribadi',
        )) {
            return $next($request);
        }
        $trip = Trip::where('slug', 'trip-awal-tahun-2027')->first();
        if ($trip) {
            $this->awards->publishIfDue($trip);
            if ($request->isMethod('GET') && $request->user()
                && ! $request->header('X-Inertia-Partial-Data')
                && $request->is('dashboard', 'rundown', 'packing', 'info-trip', 'galeri', 'penghargaan', 'packing-pribadi')) {
                $this->awards->recordActiveDay($trip, $request->user());
            }
        }

        return $next($request);
    }
}
