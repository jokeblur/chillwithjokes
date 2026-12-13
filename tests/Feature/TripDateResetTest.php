<?php

namespace Tests\Feature;

use App\Models\Trip;
use App\Models\User;
use App\Services\TripAwards;
use Carbon\CarbonImmutable;
use Database\Seeders\PackingSeeder;
use Database\Seeders\TripSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class TripDateResetTest extends TestCase
{
    use RefreshDatabase;

    public function test_changing_trip_dates_resets_awards_quiz_and_participant_scoring_then_allows_republishing(): void
    {
        $this->seed([TripSeeder::class, PackingSeeder::class]);
        $trip = Trip::firstOrFail();
        $user = User::factory()->create(['name' => 'Ayu']);
        $trip->participants()->create(['name' => $user->name, 'user_id' => $user->id]);
        $item = $trip->packingCategories()->firstOrFail()->items()->firstOrFail();
        $questionId = DB::table('trip_quiz_questions')->insertGetId([
            'trip_id' => $trip->id,
            'question' => 'Pertanyaan lama?',
            'answer_hash' => 'hash',
            'is_active' => true,
            'type' => 'essay',
            'created_at' => now(),
            'updated_at' => now(),
        ]);
        DB::table('trip_award_announcements')->insert([
            'trip_id' => $trip->id,
            'trip_name' => $trip->name,
            'start_date' => $trip->start_date->toDateString(),
            'end_date' => $trip->end_date->toDateString(),
            'announced_at' => now(),
            'created_at' => now(),
            'updated_at' => now(),
        ]);
        $announcementId = DB::table('trip_award_announcements')->where('trip_id', $trip->id)->value('id');
        DB::table('trip_award_certificates')->insert([
            'announcement_id' => $announcementId,
            'participant_name' => $user->name,
            'awards' => '[]',
            'active_score' => 10,
            'packing_score' => 1,
            'gallery_score' => 1,
            'created_at' => now(),
            'updated_at' => now(),
        ]);
        DB::table('trip_active_days')->insert([
            'trip_id' => $trip->id,
            'user_id' => $user->id,
            'active_date' => '2027-01-01',
            'created_at' => now(),
            'updated_at' => now(),
        ]);
        DB::table('personal_packing_checks')->insert([
            'packing_item_id' => $item->id,
            'user_id' => $user->id,
            'is_checked' => true,
            'created_at' => now(),
            'updated_at' => now(),
        ]);
        DB::table('trip_quiz_attempts')->insert([
            'trip_id' => $trip->id,
            'question_id' => $questionId,
            'user_id' => $user->id,
            'quiz_date' => '2027-01-01',
            'is_correct' => true,
            'score' => 10,
            'created_at' => now(),
            'updated_at' => now(),
        ]);
        DB::table('trip_quiz_daily_questions')->insert([
            'trip_id' => $trip->id,
            'question_id' => $questionId,
            'quiz_date' => '2027-01-01',
            'created_at' => now(),
            'updated_at' => now(),
        ]);
        DB::table('trip_quiz_user_daily_questions')->insert([
            'trip_id' => $trip->id,
            'question_id' => $questionId,
            'user_id' => $user->id,
            'quiz_date' => '2027-01-01',
            'position' => 1,
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        $this->actingAs(User::factory()->create(['role' => 'admin']))
            ->patch(route('admin.trip-dates.update'), [
                'start_date' => '2027-02-01',
                'end_date' => '2027-02-04',
            ])->assertRedirect();

        $this->assertDatabaseCount('trip_award_announcements', 0);
        $this->assertDatabaseCount('trip_award_certificates', 0);
        $this->assertDatabaseCount('trip_active_days', 0);
        $this->assertDatabaseCount('personal_packing_checks', 0);
        $this->assertDatabaseCount('trip_quiz_attempts', 0);
        $this->assertDatabaseCount('trip_quiz_daily_questions', 0);
        $this->assertDatabaseCount('trip_quiz_user_daily_questions', 0);
        $this->assertDatabaseHas('trip_quiz_questions', ['id' => $questionId]);

        DB::table('trip_quiz_attempts')->insert([
            'trip_id' => $trip->id,
            'question_id' => $questionId,
            'user_id' => $user->id,
            'quiz_date' => '2027-02-01',
            'is_correct' => true,
            'score' => 10,
            'created_at' => now(),
            'updated_at' => now(),
        ]);
        $this->patch(route('admin.trip-dates.update'), [
            'start_date' => '2027-02-01',
            'end_date' => '2027-02-04',
        ])->assertRedirect();
        $this->assertDatabaseCount('trip_quiz_attempts', 1);

        $trip->days()->where('day_number', 4)->firstOrFail()->activities()
            ->where('name', 'Berangkat pulang')->update(['start_time' => '09:00']);
        $this->travelTo(CarbonImmutable::parse('2027-02-04 09:00', 'Asia/Jakarta'));
        app(TripAwards::class)->publishIfDue($trip->fresh());
        $this->assertDatabaseCount('trip_award_announcements', 1);
        $this->assertDatabaseCount('trip_award_certificates', 1);
    }
}
