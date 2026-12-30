<?php

namespace Tests\Feature;

use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class ActivityReportTest extends TestCase
{
    use RefreshDatabase;

    private function participant(array $attributes = []): User
    {
        return User::factory()->create(['role' => 'peserta', ...$attributes]);
    }

    private function recordUsage(
        User $user,
        CarbonImmutable $lastSeenAt,
        int $totalSeconds,
        bool $playing = false,
    ): void {
        $timestamp = $lastSeenAt->toDateTimeString();
        DB::table('user_usage_stats')->insert([
            'user_id' => $user->id,
            'last_seen_at' => $timestamp,
            'is_active' => true,
            'is_playing_game' => $playing,
            'total_active_seconds' => $totalSeconds,
            'created_at' => $timestamp,
            'updated_at' => $timestamp,
        ]);
    }

    public function test_participant_heartbeat_records_visible_usage_and_game_state(): void
    {
        $this->travelTo(CarbonImmutable::parse('2026-12-30 10:00:00 UTC'));
        $participant = $this->participant();

        $this->actingAs($participant)
            ->postJson(route('usage.heartbeat'), [
                'is_visible' => true,
                'is_playing_game' => true,
            ])
            ->assertOk();

        $this->travel(30)->seconds();
        $this->postJson(route('usage.heartbeat'), [
            'is_visible' => true,
            'is_playing_game' => false,
        ])->assertOk();

        $usage = DB::table('user_usage_stats')
            ->where('user_id', $participant->id)
            ->first();

        $this->assertNotNull($usage);
        $this->assertSame(30, (int) $usage->total_active_seconds);
        $this->assertFalse((bool) $usage->is_playing_game);

        $this->travel(30)->seconds();
        $this->postJson(route('usage.heartbeat'), [
            'is_visible' => false,
            'is_playing_game' => false,
        ])->assertOk();
        $this->travel(120)->seconds();
        $this->postJson(route('usage.heartbeat'), [
            'is_visible' => true,
            'is_playing_game' => false,
        ])->assertOk();

        $this->assertSame(
            60,
            (int) DB::table('user_usage_stats')
                ->where('user_id', $participant->id)
                ->value('total_active_seconds'),
        );
    }

    public function test_admin_report_counts_unique_recent_players_and_ranks_total_usage(): void
    {
        $this->travelTo(CarbonImmutable::parse('2026-12-30 10:00:00 UTC'));
        $first = $this->participant(['name' => 'Pemain Pertama']);
        $second = $this->participant(['name' => 'Pemain Kedua']);
        $stale = $this->participant(['name' => 'Pemain Lama']);
        $inactive = $this->participant([
            'name' => 'Peserta Nonaktif',
            'is_active' => false,
        ]);
        $now = CarbonImmutable::now('UTC');

        $this->recordUsage($first, $now->subSeconds(10), 150, true);
        $this->recordUsage($second, $now->subSeconds(15), 80);
        $this->recordUsage($stale, $now->subSeconds(120), 500);
        $this->recordUsage($inactive, $now->subSeconds(10), 900, true);

        $this->actingAs(User::factory()->create(['role' => 'admin']))
            ->getJson(route('admin.activity-report.data'))
            ->assertOk()
            ->assertJsonPath('onlineCount', 2)
            ->assertJsonPath('playingCount', 1)
            ->assertJsonPath('longestUsers.0.name', 'Peserta Nonaktif')
            ->assertJsonPath('longestUsers.0.totalActiveSeconds', 900)
            ->assertJsonPath('longestUsers.1.name', 'Pemain Lama')
            ->assertJsonPath('longestUsers.1.totalActiveSeconds', 500);
    }

    public function test_activity_report_page_is_admin_only(): void
    {
        $participant = $this->participant();
        $this->actingAs($participant)
            ->get(route('admin.activity-report.index'))
            ->assertForbidden();

        $this->actingAs(User::factory()->create(['role' => 'admin']))
            ->get(route('admin.activity-report.index'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('admin/activity-report')
                ->where('report.onlineCount', 0)
                ->where('report.playingCount', 0)
                ->etc());
    }

    public function test_only_participants_can_send_usage_heartbeats(): void
    {
        $this->actingAs(User::factory()->create(['role' => 'admin']))
            ->postJson(route('usage.heartbeat'), [
                'is_visible' => true,
                'is_playing_game' => false,
            ])
            ->assertForbidden();
    }
}
