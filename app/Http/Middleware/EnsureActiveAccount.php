<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Symfony\Component\HttpFoundation\Response;

class EnsureActiveAccount
{
    public function handle(Request $request, Closure $next): Response
    {
        if ($request->user() && ! $request->user()->is_active) {
            return $this->reject($request);
        }

        $response = $next($request);

        if ($request->user() && ! $request->user()->is_active) {
            return $this->reject($request);
        }

        return $response;
    }

    private function reject(Request $request): Response
    {
        Auth::guard('web')->logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        if ($request->expectsJson()) {
            return response()->json(['message' => 'Akun ini dinonaktifkan oleh admin.'], 403);
        }

        return redirect()->route('login')->withErrors([
            'email' => 'Akun ini dinonaktifkan oleh admin. Hubungi admin perjalanan.',
        ]);
    }
}
