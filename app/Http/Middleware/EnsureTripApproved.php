<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsureTripApproved
{
    public function handle(Request $request, Closure $next): Response
    {
        if (! $request->user()?->is_approved) {
            if ($request->expectsJson()) {
                abort(403, 'Akun belum disetujui admin.');
            }

            return redirect()->route('approval.pending');
        }

        return $next($request);
    }
}
