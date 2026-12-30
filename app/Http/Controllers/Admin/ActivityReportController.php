<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;
use Inertia\Response;

class ActivityReportController extends Controller
{
    private const ONLINE_WINDOW_SECONDS = 90;

    public function index(): Response
    {
        return Inertia::render('admin/activity-report', [
            'report' => $this->report(),
        ]);
    }

    public function data(): JsonResponse
    {
        return response()->json($this->report())->header('Cache-Control', 'no-store');
    }

    /** @return array<string, mixed> */
    private function report(): array
    {
        $now = CarbonImmutable::now('UTC');
        $cutoff = $now->subSeconds(self::ONLINE_WINDOW_SECONDS)->toDateTimeString();
        $eligibleUsers = DB::table('user_usage_stats as usage')
            ->join('users', 'users.id', '=', 'usage.user_id')
            ->where('users.role', 'peserta')
            ->where('users.is_approved', true)
            ->where('users.is_active', true)
            ->whereNull('users.deleted_at');
        $onlineCount = (clone $eligibleUsers)
            ->where('usage.last_seen_at', '>=', $cutoff)
            ->distinct()
            ->count('usage.user_id');
        $playingCount = (clone $eligibleUsers)
            ->where('usage.last_seen_at', '>=', $cutoff)
            ->where('usage.is_playing_game', true)
            ->distinct()
            ->count('usage.user_id');
        $longestUsers = DB::table('user_usage_stats as usage')
            ->join('users', 'users.id', '=', 'usage.user_id')
            ->where('users.role', 'peserta')
            ->whereNull('users.deleted_at')
            ->select('users.id', 'users.name')
            ->selectRaw('SUM(usage.total_active_seconds) as total_active_seconds')
            ->groupBy('users.id', 'users.name')
            ->orderByDesc('total_active_seconds')
            ->limit(10)
            ->get()
            ->map(fn (object $user): array => [
                'id' => (int) $user->id,
                'name' => (string) $user->name,
                'totalActiveSeconds' => (int) $user->total_active_seconds,
            ])
            ->all();

        return [
            'onlineCount' => $onlineCount,
            'playingCount' => $playingCount,
            'onlineWindowSeconds' => self::ONLINE_WINDOW_SECONDS,
            'longestUsers' => $longestUsers,
            'updatedAt' => $now->toIso8601String(),
        ];
    }
}
