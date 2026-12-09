<?php

namespace App\Http\Middleware;

use App\Models\Trip;
use App\Services\TripPeekAccess;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsureTripViewer
{
    public function handle(Request $request, Closure $next): Response
    {
        if ($request->user()) {
            return app(EnsureTripApproved::class)->handle($request, $next);
        }

        $trip = Trip::where('slug', 'trip-awal-tahun-2027')->first();
        if ($trip && app(TripPeekAccess::class)->granted($request, $trip)) {
            return $next($request);
        }

        return redirect()->route('home');
    }
}
