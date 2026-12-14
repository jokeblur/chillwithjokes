<?php

namespace Tests\Feature;

use App\Models\Gallery;
use App\Models\Trip;
use App\Models\TripQuizQuestion;
use App\Models\User;
use App\Services\UserRank;
use Carbon\CarbonImmutable;
use Database\Seeders\PackingSeeder;
use Database\Seeders\TripSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class UserRankTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->travelTo(CarbonImmutable::parse('2026-12-14 10:00', 'Asia/Jakarta'));
        $this->seed([TripSeeder::class, PackingSeeder::class]);
    }

    public function test_user_defaults_to_si_paling_jalan_jalan_without_activity_or_other_qualifications(): void
    {
        $user = User::factory()->create();

        $this->actingAs($user)->get(route('dashboard'))->assertInertia(fn (Assert $page) => $page
            ->where('auth.user.rank.titles.0', 'Si Paling Jalan Jalan')
            ->where('auth.user.rank.stars', 1)->etc());
        $this->assertDatabaseCount('user_activity_days', 1);

        $this->travelTo(CarbonImmutable::parse('2026-12-15 10:00', 'Asia/Jakarta'));

        $this->assertSame(
            ['titles' => ['Si Paling Jalan Jalan'], 'stars' => 1],
            app(UserRank::class)->for($user),
        );
    }

    public function test_user_can_show_both_three_star_titles_when_packing_and_gallery_conditions_are_met(): void
    {
        $trip = Trip::firstOrFail();
        $user = User::factory()->create();
        $this->checkPackingItems($user, $trip, 16);
        $this->actingAs($user)->get(route('dashboard'))->assertInertia(fn (Assert $page) => $page
            ->where('auth.user.rank.titles.0', 'Si Paling Jalan Jalan')->etc());
        $this->assertDatabaseMissing('user_trip_rank_progress', ['user_id' => $user->id]);

        DB::table('personal_packing_checks')->where('user_id', $user->id)->delete();
        $this->checkPackingItems($user, $trip, 17);
        $this->addPhotos($user, $trip, 4);
        $this->get(route('packing.personal'))->assertOk();

        $this->get(route('dashboard'))->assertInertia(fn (Assert $page) => $page
            ->where('auth.user.rank.titles', ['Si Paling Aktif', 'Si Paling Eksis'])
            ->where('auth.user.rank.stars', 3)->etc());

        $this->assertDatabaseHas('user_trip_rank_progress', [
            'user_id' => $user->id,
            'trip_id' => $trip->id,
        ]);
    }

    public function test_top_rank_requires_six_active_days_packing_and_five_uploaded_photos_and_overrides_other_titles(): void
    {
        $trip = Trip::firstOrFail();
        $user = User::factory()->create();
        $this->checkPackingItems($user, $trip, 17);
        $this->addPhotos($user, $trip, 5);
        $this->actingAs($user)->get(route('packing.personal'))->assertOk();

        $this->get(route('dashboard'))->assertInertia(fn (Assert $page) => $page
            ->where('auth.user.rank.titles', ['Si Paling Aktif', 'Si Paling Eksis'])
            ->where('auth.user.rank.stars', 3)->etc());

        $this->travelTo(CarbonImmutable::parse('2027-01-01 10:00', 'Asia/Jakarta'));
        $this->addActiveDays($user, 4);
        $this->get(route('dashboard'))->assertOk();
        $this->addDailyQuiz($user, $trip, 6);
        $this->assertSame(
            ['titles' => ['Si Paling Jenius'], 'stars' => 4],
            app(UserRank::class)->for($user),
        );

        $this->addActiveDay($user, 5);
        $this->assertSame(
            ['titles' => ['Panglima Tempur'], 'stars' => 5],
            app(UserRank::class)->for($user),
        );

        $this->assertDatabaseCount('user_activity_days', 7);
    }

    public function test_si_paling_mengerti_requires_activity_before_and_during_the_trip(): void
    {
        $user = User::factory()->create();
        $this->actingAs($user)->get(route('dashboard'))->assertOk();
        $this->travelTo(CarbonImmutable::parse('2027-01-01 10:00', 'Asia/Jakarta'));

        $this->get(route('dashboard'))->assertInertia(fn (Assert $page) => $page
            ->where('auth.user.rank.titles.0', 'Si Paling Mengerti')
            ->where('auth.user.rank.stars', 2)->etc());
    }

    public function test_si_paling_jenius_requires_all_six_answers_today_and_is_removed_the_next_day(): void
    {
        $trip = Trip::firstOrFail();
        $user = User::factory()->create();
        $this->addPhotos($user, $trip, 4);
        $this->actingAs($user)->get(route('dashboard'))->assertInertia(fn (Assert $page) => $page
            ->where('auth.user.rank.titles', ['Si Paling Eksis'])
            ->where('auth.user.rank.stars', 3)->etc());
        $this->assertDatabaseHas('user_trip_rank_progress', [
            'user_id' => $user->id,
            'trip_id' => $trip->id,
        ]);
        DB::table('galleries')->where('user_id', $user->id)->delete();
        $questions = $this->addDailyQuiz($user, $trip, 5);

        $this->actingAs($user)->get(route('dashboard'))->assertInertia(fn (Assert $page) => $page
            ->where('auth.user.rank.titles.0', 'Si Paling Jalan Jalan')
            ->where('auth.user.rank.stars', 1)->etc());

        $this->recordQuizAnswer($user, $trip, $questions[5]);
        $this->get(route('dashboard'))->assertInertia(fn (Assert $page) => $page
            ->where('auth.user.rank.titles.0', 'Si Paling Jalan Jalan')
            ->where('auth.user.rank.stars', 1)->etc());

        $this->travelTo(CarbonImmutable::parse('2027-01-01 10:00', 'Asia/Jakarta'));
        $this->addDailyQuiz($user, $trip, 6);
        $this->get(route('dashboard'))->assertInertia(fn (Assert $page) => $page
            ->where('auth.user.rank.titles.0', 'Si Paling Jenius')
            ->where('auth.user.rank.stars', 4)->etc());

        $this->travelTo(CarbonImmutable::parse('2027-01-02 10:00', 'Asia/Jakarta'));
        $this->get(route('dashboard'))->assertInertia(fn (Assert $page) => $page
            ->where('auth.user.rank.titles.0', 'Si Paling Mengerti')
            ->where('auth.user.rank.stars', 2)->etc());
    }

    public function test_quiz_answers_without_previously_earning_active_or_exis_do_not_grant_jenius(): void
    {
        $trip = Trip::firstOrFail();
        $user = User::factory()->create();
        $this->travelTo(CarbonImmutable::parse('2027-01-01 10:00', 'Asia/Jakarta'));
        $this->addDailyQuiz($user, $trip, 6);

        $this->actingAs($user)->get(route('dashboard'))->assertInertia(fn (Assert $page) => $page
            ->where('auth.user.rank.titles', ['Si Paling Jalan Jalan'])
            ->where('auth.user.rank.stars', 1)->etc());
        $this->assertDatabaseMissing('user_trip_rank_progress', [
            'user_id' => $user->id,
            'trip_id' => $trip->id,
            'jenius_unlocked_at' => null,
        ]);
    }

    public function test_packing_rank_progress_achieved_before_trip_start_is_frozen_after_day_h(): void
    {
        $trip = Trip::firstOrFail();
        $user = User::factory()->create();
        $this->checkPackingItems($user, $trip, 17);
        $this->actingAs($user)->get(route('packing.personal'))->assertOk();

        $this->get(route('dashboard'))->assertInertia(fn (Assert $page) => $page
            ->where('auth.user.rank.titles.0', 'Si Paling Aktif')->etc());

        DB::table('personal_packing_checks')->where('user_id', $user->id)->delete();
        $this->travelTo(CarbonImmutable::parse('2027-01-01 10:00', 'Asia/Jakarta'));

        $this->get(route('dashboard'))->assertInertia(fn (Assert $page) => $page
            ->where('auth.user.rank.titles.0', 'Si Paling Aktif')
            ->where('auth.user.rank.stars', 3)->etc());
    }

    private function checkPackingItems(User $user, Trip $trip, int $count): void
    {
        $itemIds = $trip->packingCategories()
            ->with('items:id,packing_category_id')
            ->get()
            ->flatMap(fn ($category) => $category->items->pluck('id'))
            ->take($count);
        $now = now();

        DB::table('personal_packing_checks')->insert($itemIds->map(fn (int $itemId) => [
            'packing_item_id' => $itemId,
            'user_id' => $user->id,
            'is_checked' => true,
            'created_at' => $now,
            'updated_at' => $now,
        ])->all());
    }

    private function addPhotos(User $user, Trip $trip, int $count): void
    {
        $day = $trip->days()->firstOrFail();
        $gallery = Gallery::create([
            'trip_day_id' => $day->id,
            'user_id' => $user->id,
            'uploader_name' => $user->name,
            'path' => "rank-{$user->id}-1.jpg",
        ]);
        for ($index = 2; $index <= $count; $index++) {
            $gallery->images()->create([
                'path' => "rank-{$user->id}-{$index}.jpg",
                'position' => $index - 1,
            ]);
        }
    }

    /**
     * @return list<TripQuizQuestion>
     */
    private function addDailyQuiz(User $user, Trip $trip, int $answeredCount): array
    {
        $questions = [];
        $today = CarbonImmutable::now('Asia/Jakarta')->toDateString();
        for ($position = 1; $position <= 6; $position++) {
            $question = $trip->quizQuestions()->create([
                'question' => "Rank test question {$position}?",
                'answer_hash' => Hash::make('unused-answer'),
                'is_active' => true,
            ]);
            $questions[] = $question;
            DB::table('trip_quiz_user_daily_questions')->insert([
                'trip_id' => $trip->id,
                'user_id' => $user->id,
                'question_id' => $question->id,
                'quiz_date' => $today,
                'position' => $position,
                'created_at' => now(),
                'updated_at' => now(),
            ]);
            if ($position <= $answeredCount) {
                $this->recordQuizAnswer($user, $trip, $question);
            }
        }

        return $questions;
    }

    private function recordQuizAnswer(User $user, Trip $trip, TripQuizQuestion $question): void
    {
        DB::table('trip_quiz_attempts')->insert([
            'trip_id' => $trip->id,
            'question_id' => $question->id,
            'user_id' => $user->id,
            'quiz_date' => CarbonImmutable::now('Asia/Jakarta')->toDateString(),
            'is_correct' => false,
            'score' => 0,
            'created_at' => now(),
            'updated_at' => now(),
        ]);
    }

    private function addActiveDays(User $user, int $priorDays): void
    {
        $today = CarbonImmutable::now('Asia/Jakarta');
        for ($daysAgo = 1; $daysAgo <= $priorDays; $daysAgo++) {
            $this->addActiveDay($user, $daysAgo, $today);
        }
    }

    private function addActiveDay(User $user, int $daysAgo, ?CarbonImmutable $today = null): void
    {
        $date = ($today ?? CarbonImmutable::now('Asia/Jakarta'))->subDays($daysAgo);
        DB::table('user_activity_days')->insert([
            'user_id' => $user->id,
            'active_date' => $date->toDateString(),
            'last_activity_at' => $date->utc()->toDateTimeString(),
            'created_at' => $date->utc()->toDateTimeString(),
            'updated_at' => $date->utc()->toDateTimeString(),
        ]);
    }
}
