<?php

namespace Tests\Feature;

use App\Models\Activity;
use App\Models\ActivityChecklist;
use App\Models\Trip;
use App\Models\User;
use Database\Seeders\TripSeeder;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class TripSeederTest extends TestCase
{
    use RefreshDatabase;

    public function test_it_seeds_the_rundown_without_inventing_times(): void
    {
        $this->seed(TripSeeder::class);

        $trip = Trip::where('slug', 'trip-awal-tahun-2027')->firstOrFail();
        $this->assertSame('2027-01-01', $trip->start_date->toDateString());
        $this->assertSame('2027-01-04', $trip->end_date->toDateString());
        $this->assertSame([15, 13, 14, 9], $trip->days()->where('day_number', '>', 0)->orderBy('day_number')->withCount('activities')->pluck('activities_count')->all());
        $preparationDay = $trip->days()->where('day_number', 0)->firstOrFail();
        $this->assertSame('2026-12-31', $preparationDay->date->toDateString());
        $this->assertSame('Persiapan', $preparationDay->location);
        $this->assertSame(51, Activity::count());
        $this->assertSame(49, Activity::whereNull('start_time')->count());
        $this->assertSame(50, Activity::whereNull('end_time')->count());
        $this->assertDatabaseHas('activities', ['name' => 'Berkumpul di rumah Bapak Iwan', 'start_time' => '06:00:00']);
        $this->assertDatabaseHas('activities', ['name' => 'Kegiatan off-road', 'start_time' => '08:00:00', 'end_time' => '12:00:00']);
        $this->assertSame(0, User::count());
    }

    public function test_seeding_again_does_not_duplicate_or_overwrite_edits(): void
    {
        $this->seed(TripSeeder::class);
        $activity = Activity::where('name', 'Sarapan pagi')->firstOrFail();
        $activity->update(['name' => 'Sarapan bersama keluarga', 'start_time' => '07:30:00']);

        $this->seed(TripSeeder::class);

        $this->assertSame(1, Trip::count());
        $this->assertSame(51, Activity::count());
        $this->assertDatabaseHas('activities', ['id' => $activity->id, 'name' => 'Sarapan bersama keluarga', 'start_time' => '07:30:00']);
    }

    public function test_activity_can_have_only_one_shared_checklist(): void
    {
        $this->seed(TripSeeder::class);
        $activity = Activity::firstOrFail();
        $user = User::factory()->create();

        $checklist = $activity->checklist()->create(['is_checked' => true, 'changed_by' => $user->id, 'changed_at' => now()]);
        $this->assertTrue($checklist->is_checked);
        $this->assertTrue($checklist->changedBy->is($user));

        $this->expectException(QueryException::class);
        ActivityChecklist::create(['activity_id' => $activity->id]);
    }
}
