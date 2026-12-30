<?php

namespace App\Http\Controllers;

use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class UsageHeartbeatController extends Controller
{
    private const MAX_ACTIVITY_GAP_SECONDS = 60;

    public function __invoke(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'is_visible' => ['required', 'boolean'],
            'is_playing_game' => ['required', 'boolean'],
        ]);
        $user = $request->user();
        abort_unless($user instanceof User && $user->hasRole('peserta'), 403);

        $now = CarbonImmutable::now('UTC');
        $nowString = $now->toDateTimeString();
        $isVisible = (bool) $validated['is_visible'];

        DB::transaction(function () use ($now, $nowString, $isVisible, $validated, $user): void {
            DB::table('users')
                ->where('id', $user->id)
                ->lockForUpdate()
                ->first();
            $usage = DB::table('user_usage_stats')
                ->where('user_id', $user->id)
                ->lockForUpdate()
                ->first();

            if ($usage === null) {
                DB::table('user_usage_stats')->insert([
                    'user_id' => $user->id,
                    'last_seen_at' => $nowString,
                    'is_active' => $isVisible,
                    'is_playing_game' => $isVisible && (bool) $validated['is_playing_game'],
                    'total_active_seconds' => 0,
                    'created_at' => $nowString,
                    'updated_at' => $nowString,
                ]);

                return;
            }

            $lastSeenAt = CarbonImmutable::parse($usage->last_seen_at, 'UTC');
            $elapsedSeconds = (int) $lastSeenAt->diffInSeconds($now, false);
            if (! $usage->is_active || $elapsedSeconds < 0 || $elapsedSeconds > self::MAX_ACTIVITY_GAP_SECONDS) {
                $elapsedSeconds = 0;
            }

            DB::table('user_usage_stats')
                ->where('id', $usage->id)
                ->update([
                    'last_seen_at' => $nowString,
                    'is_active' => $isVisible,
                    'is_playing_game' => $isVisible && (bool) $validated['is_playing_game'],
                    'total_active_seconds' => (int) $usage->total_active_seconds + $elapsedSeconds,
                    'updated_at' => $nowString,
                ]);
        });

        return response()->json(['tracked' => true])->header('Cache-Control', 'no-store');
    }
}
