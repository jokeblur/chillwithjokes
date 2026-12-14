<?php

namespace App\Http\Middleware;

use App\Models\User;
use Carbon\CarbonImmutable;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

class TrackUserActivity
{
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();
        if ($user instanceof User && $user->is_active) {
            $now = CarbonImmutable::now('Asia/Jakarta');
            DB::table('user_activity_days')->upsert([[
                'user_id' => $user->id,
                'active_date' => $now->toDateString(),
                'last_activity_at' => $now->utc()->toDateTimeString(),
                'created_at' => now(),
                'updated_at' => now(),
            ]], ['user_id', 'active_date'], ['last_activity_at', 'updated_at']);
        }

        return $next($request);
    }
}
