<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class RememberTripLogin
{
    public function handle(Request $request, Closure $next): Response
    {
        if ($request->isMethod('POST') && $request->routeIs('login.store', 'register.store', 'passkey.login')) {
            $request->merge(['remember' => true]);
        }

        return $next($request);
    }
}
