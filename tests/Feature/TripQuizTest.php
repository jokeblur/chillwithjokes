<?php

namespace Tests\Feature;

use App\Models\Trip;
use App\Models\TripQuizQuestion;
use App\Models\User;
use Carbon\CarbonImmutable;
use Database\Seeders\TripSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class TripQuizTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->travelTo(CarbonImmutable::parse('2026-12-11 12:00', 'Asia/Jakarta'));
        $this->seed(TripSeeder::class);
    }

    public function test_logged_in_users_can_see_the_daily_question_but_not_its_answer(): void
    {
        $trip = Trip::firstOrFail();
        $question = $this->addQuizQuestion($trip);
        $firstUser = User::factory()->create(['is_approved' => false]);
        $secondUser = User::factory()->create();

        $firstState = $this->actingAs($firstUser)->getJson(route('quiz.state'))
            ->assertOk()
            ->assertJsonPath('question.id', $question->id)
            ->assertJsonPath('question.question', 'Apa warna langit?')
            ->assertJsonMissingPath('question.answer_hash')
            ->json();

        $secondState = $this->actingAs($secondUser)->getJson(route('quiz.state'))
            ->assertOk()
            ->json();

        $this->assertSame($firstState['question']['id'], $secondState['question']['id']);
    }

    public function test_a_correct_answer_scores_ten_points_and_cannot_be_retried_that_day(): void
    {
        $trip = Trip::firstOrFail();
        $this->addQuizQuestion($trip);
        $player = User::factory()->create();

        $this->actingAs($player)->postJson(route('quiz.answer'), ['answer' => ' BIRU '])
            ->assertOk()
            ->assertJsonPath('result.isCorrect', true)
            ->assertJsonPath('result.score', 10)
            ->assertJsonPath('result.alreadyAnswered', false)
            ->assertJsonPath('quiz.myScore', 10)
            ->assertJsonPath('quiz.myRank', 1);

        $this->postJson(route('quiz.answer'), ['answer' => 'salah'])
            ->assertOk()
            ->assertJsonPath('result.isCorrect', true)
            ->assertJsonPath('result.score', 10)
            ->assertJsonPath('result.alreadyAnswered', true);

        $this->assertDatabaseCount('trip_quiz_attempts', 1);
    }

    public function test_a_wrong_answer_uses_the_daily_attempt_and_scores_zero(): void
    {
        $this->addQuizQuestion(Trip::firstOrFail());
        $player = User::factory()->create();

        $this->actingAs($player)->postJson(route('quiz.answer'), ['answer' => 'merah'])
            ->assertOk()
            ->assertJsonPath('result.isCorrect', false)
            ->assertJsonPath('result.score', 0)
            ->assertJsonPath('quiz.attempt.isCorrect', false);

        $this->postJson(route('quiz.answer'), ['answer' => 'biru'])
            ->assertOk()
            ->assertJsonPath('result.alreadyAnswered', true)
            ->assertJsonPath('result.isCorrect', false);

        $this->assertDatabaseCount('trip_quiz_attempts', 1);
    }

    public function test_users_get_a_new_attempt_each_day_and_leaderboard_orders_total_scores(): void
    {
        $this->addQuizQuestion(Trip::firstOrFail());
        $leader = User::factory()->create(['name' => 'Ayu']);
        $other = User::factory()->create(['name' => 'Budi']);

        $this->actingAs($leader)->postJson(route('quiz.answer'), ['answer' => 'biru'])->assertOk();
        $this->travelTo(CarbonImmutable::parse('2026-12-12 08:00', 'Asia/Jakarta'));
        $this->postJson(route('quiz.answer'), ['answer' => 'biru'])
            ->assertOk()
            ->assertJsonPath('quiz.myScore', 20)
            ->assertJsonPath('quiz.myRank', 1);

        $this->actingAs($other)->postJson(route('quiz.answer'), ['answer' => 'salah'])
            ->assertOk()
            ->assertJsonPath('quiz.leaderboard.0.name', 'Ayu')
            ->assertJsonPath('quiz.leaderboard.0.score', 20)
            ->assertJsonPath('quiz.leaderboard.1.name', 'Budi')
            ->assertJsonPath('quiz.leaderboard.1.score', 0);
    }

    public function test_dashboard_displays_the_live_leaderboard_above_trip_progress(): void
    {
        $this->addQuizQuestion(Trip::firstOrFail());
        $leader = User::factory()->create(['name' => 'Ayu']);
        $this->actingAs($leader)
            ->postJson(route('quiz.answer'), ['answer' => 'biru'])
            ->assertOk();

        $this->get(route('dashboard'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('quizLeaderboard.0.name', 'Ayu')
                ->where('quizLeaderboard.0.score', 10)
                ->etc());

        $this->getJson(route('quiz.leaderboard'))
            ->assertOk()
            ->assertJsonPath('0.name', 'Ayu')
            ->assertJsonPath('0.score', 10);
    }

    public function test_only_admins_can_manage_quiz_questions_and_answers_are_hashed(): void
    {
        $participant = User::factory()->create(['role' => 'peserta']);
        $this->actingAs($participant)->post(route('admin.quiz-questions.store'), [
            'question' => 'Pertanyaan?',
            'answer' => 'jawaban',
        ])->assertForbidden();

        $admin = User::factory()->create(['role' => 'admin']);
        $response = $this->actingAs($admin)->post(route('admin.quiz-questions.store'), [
            'question' => 'Pertanyaan baru?',
            'answer' => '  JaWaBan  ',
        ])->assertRedirect(route('dashboard'));

        $question = TripQuizQuestion::query()->where('question', 'Pertanyaan baru?')->firstOrFail();
        $this->assertTrue(Hash::check(hash('sha256', 'jawaban'), $question->answer_hash));
        $this->get(route('dashboard'))->assertInertia(fn (Assert $page) => $page
            ->where('quizQuestions.0.question', 'Pertanyaan baru?')
            ->missing('quizQuestions.0.answer_hash')
            ->etc());

        $this->put(route('admin.quiz-questions.update', $question), [
            'question' => 'Pertanyaan diperbarui?',
            'is_active' => false,
        ])->assertRedirect(route('dashboard'));
        $this->assertFalse($question->fresh()->is_active);
    }

    public function test_quiz_requires_login_and_returns_no_question_when_admin_has_not_added_one(): void
    {
        $this->get(route('quiz.index'))->assertRedirect(route('login'));
        $this->getJson(route('quiz.state'))->assertUnauthorized();

        $user = User::factory()->create();
        $this->actingAs($user)
            ->get(route('quiz.index'))
            ->assertRedirect(route('dashboard'));

        $this->actingAs($user)
            ->getJson(route('quiz.state'))
            ->assertOk()
            ->assertJsonPath('question', null)
            ->assertJsonPath('leaderboard', []);
    }

    private function addQuizQuestion(Trip $trip, string $answer = 'biru'): TripQuizQuestion
    {
        return $trip->quizQuestions()->create([
            'question' => 'Apa warna langit?',
            'answer_hash' => Hash::make(hash('sha256', mb_strtolower(trim($answer)))),
            'is_active' => true,
        ]);
    }
}
