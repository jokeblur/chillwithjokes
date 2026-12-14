<?php

namespace Tests\Feature;

use App\Models\Trip;
use App\Models\TripQuizQuestion;
use App\Models\User;
use Carbon\CarbonImmutable;
use Database\Seeders\TripSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Inertia\Testing\AssertableInertia as Assert;
use PhpOffice\PhpSpreadsheet\IOFactory;
use PhpOffice\PhpSpreadsheet\Spreadsheet;
use PhpOffice\PhpSpreadsheet\Writer\Xlsx;
use Tests\TestCase;

class TripQuizTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->travelTo(CarbonImmutable::parse('2027-01-01 12:00', 'Asia/Jakarta'));
        $this->seed(TripSeeder::class);
    }

    public function test_daily_quiz_is_unavailable_until_the_first_trip_day(): void
    {
        $this->travelTo(CarbonImmutable::parse('2026-12-31 23:59', 'Asia/Jakarta'));
        $trip = Trip::firstOrFail();
        $questions = $this->addQuestionPool($trip);
        $player = User::factory()->create();

        $this->actingAs($player)->getJson(route('quiz.state'))
            ->assertOk()
            ->assertJsonPath('ready', false)
            ->assertJsonPath('question', null)
            ->assertJsonPath('completed', false)
            ->assertJsonPath('leaderboard', []);
        $this->getJson(route('quiz.leaderboard'))->assertOk()->assertExactJson([]);
        $this->postJson(route('quiz.answer'), [
            'question_id' => $questions[0]->id,
            'answer' => 'biru',
        ])->assertStatus(409);

        $this->assertDatabaseCount('trip_quiz_user_daily_questions', 0);
        $this->assertDatabaseCount('trip_quiz_attempts', 0);
    }

    public function test_each_user_gets_six_stable_daily_questions_without_exposing_answers(): void
    {
        $trip = Trip::firstOrFail();
        $question = $this->addQuizQuestion($trip);
        $pool = $this->addQuestionPool($trip, $question);
        $firstUser = User::factory()->create(['is_approved' => false]);
        $secondUser = User::factory()->create();

        $firstState = $this->actingAs($firstUser)->getJson(route('quiz.state'))
            ->assertOk()
            ->assertJsonMissingPath('question.answer_hash')
            ->assertJsonMissingPath('question.correct_answer')
            ->json();
        $secondState = $this->actingAs($secondUser)->getJson(route('quiz.state'))
            ->assertOk()
            ->json();
        $firstRepeat = $this->actingAs($firstUser)->getJson(route('quiz.state'))
            ->assertOk()
            ->json();

        $this->assertTrue($firstState['ready']);
        $this->assertSame(1, $firstState['questionNumber']);
        $this->assertSame(6, $firstState['totalQuestions']);
        $this->assertContains($firstState['question']['id'], array_column($pool, 'id'));
        $this->assertSame($firstState['question']['id'], $firstRepeat['question']['id']);
        $this->assertContains($secondState['question']['id'], array_column($pool, 'id'));
        $this->assertSame(6, DB::table('trip_quiz_user_daily_questions')
            ->where('trip_id', $trip->id)->where('user_id', $firstUser->id)->count());
        $this->assertSame(6, DB::table('trip_quiz_user_daily_questions')
            ->where('trip_id', $trip->id)->where('user_id', $secondUser->id)->count());
    }

    public function test_a_correct_answer_scores_ten_points_and_cannot_be_retried_that_day(): void
    {
        $trip = Trip::firstOrFail();
        $this->addQuestionPool($trip);
        $player = User::factory()->create();
        $questionId = $this->actingAs($player)->getJson(route('quiz.state'))->json('question.id');

        $this->postJson(route('quiz.answer'), [
            'question_id' => $questionId,
            'answer' => ' B i R u ',
        ])
            ->assertOk()
            ->assertJsonPath('result.isCorrect', true)
            ->assertJsonPath('result.score', 10)
            ->assertJsonPath('result.alreadyAnswered', false)
            ->assertJsonPath('result.correctAnswer', null)
            ->assertJsonPath('quiz.myScore', 10)
            ->assertJsonPath('quiz.myRank', 1);

        $this->postJson(route('quiz.answer'), [
            'question_id' => $questionId,
            'answer' => 'salah',
        ])
            ->assertOk()
            ->assertJsonPath('result.isCorrect', true)
            ->assertJsonPath('result.score', 10)
            ->assertJsonPath('result.alreadyAnswered', true);

        $this->assertDatabaseCount('trip_quiz_attempts', 1);
    }

    public function test_a_wrong_answer_uses_the_daily_attempt_and_scores_zero(): void
    {
        $this->addQuestionPool(Trip::firstOrFail());
        $player = User::factory()->create();
        $questionId = $this->actingAs($player)->getJson(route('quiz.state'))->json('question.id');

        $this->postJson(route('quiz.answer'), [
            'question_id' => $questionId,
            'answer' => 'merah',
        ])
            ->assertOk()
            ->assertJsonPath('result.isCorrect', false)
            ->assertJsonPath('result.score', 0)
            ->assertJsonPath('result.correctAnswer', 'biru')
            ->assertJsonPath('quiz.attempt.isCorrect', false);

        $this->postJson(route('quiz.answer'), [
            'question_id' => $questionId,
            'answer' => 'biru',
        ])
            ->assertOk()
            ->assertJsonPath('result.alreadyAnswered', true)
            ->assertJsonPath('result.isCorrect', false);

        $this->assertDatabaseCount('trip_quiz_attempts', 1);
    }

    public function test_users_get_a_new_attempt_each_day_and_leaderboard_orders_total_scores(): void
    {
        $this->addQuestionPool(Trip::firstOrFail());
        $leader = User::factory()->create(['name' => 'Ayu']);
        $other = User::factory()->create(['name' => 'Budi']);
        $firstQuestionId = $this->actingAs($leader)->getJson(route('quiz.state'))->json('question.id');

        $this->postJson(route('quiz.answer'), [
            'question_id' => $firstQuestionId,
            'answer' => 'biru',
        ])->assertOk();
        $this->travelTo(CarbonImmutable::parse('2027-01-02 08:00', 'Asia/Jakarta'));
        $secondQuestionId = $this->getJson(route('quiz.state'))->json('question.id');
        $this->postJson(route('quiz.answer'), [
            'question_id' => $secondQuestionId,
            'answer' => 'biru',
        ])
            ->assertOk()
            ->assertJsonPath('quiz.myScore', 20)
            ->assertJsonPath('quiz.myRank', 1);

        $otherQuestionId = $this->actingAs($other)->getJson(route('quiz.state'))->json('question.id');
        $this->postJson(route('quiz.answer'), [
            'question_id' => $otherQuestionId,
            'answer' => 'salah',
        ])
            ->assertOk()
            ->assertJsonPath('quiz.leaderboard.0.name', 'Ayu')
            ->assertJsonPath('quiz.leaderboard.0.score', 20)
            ->assertJsonPath('quiz.leaderboard.1.name', 'Budi')
            ->assertJsonPath('quiz.leaderboard.1.score', 0);
    }

    public function test_dashboard_displays_the_live_leaderboard_above_trip_progress(): void
    {
        $this->addQuestionPool(Trip::firstOrFail());
        $leader = User::factory()->create(['name' => 'Ayu']);
        $questionId = $this->actingAs($leader)->getJson(route('quiz.state'))->json('question.id');
        $this->actingAs($leader)
            ->postJson(route('quiz.answer'), [
                'question_id' => $questionId,
                'answer' => 'biru',
            ])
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
        $this->assertSame('JaWaBan', $question->correct_answer);
        $this->assertNotSame(
            'JaWaBan',
            DB::table('trip_quiz_questions')->where('id', $question->id)->value('correct_answer'),
        );
        $this->get(route('dashboard'))->assertInertia(fn (Assert $page) => $page
            ->where('quizQuestions.0.question', 'Pertanyaan baru?')
            ->where('quizQuestions.0.hasCorrectAnswer', true)
            ->missing('quizQuestions.0.correct_answer')
            ->missing('quizQuestions.0.answer_hash')
            ->etc());

        $this->put(route('admin.quiz-questions.update', $question), [
            'question' => 'Pertanyaan diperbarui?',
            'is_active' => false,
        ])->assertRedirect(route('dashboard'));
        $this->assertFalse($question->fresh()->is_active);
    }

    public function test_admins_can_delete_unused_questions_but_used_questions_keep_their_history(): void
    {
        $admin = User::factory()->create(['role' => 'admin']);
        $trip = Trip::firstOrFail();
        $unused = $this->addQuizQuestion($trip);

        $this->actingAs($admin)
            ->delete(route('admin.quiz-questions.destroy', $unused))
            ->assertRedirect(route('dashboard'));
        $this->assertModelMissing($unused);

        $used = $this->addQuizQuestion($trip);
        $pool = $this->addQuestionPool($trip, $used);
        $player = User::factory()->create();
        $this->assignDailyQuestions($trip, $player, $pool);
        $this->actingAs($player)->getJson(route('quiz.state'))->assertOk();
        $this->actingAs($player)
            ->postJson(route('quiz.answer'), [
                'question_id' => $used->id,
                'answer' => 'biru',
            ])
            ->assertOk();

        $this->actingAs($admin)
            ->delete(route('admin.quiz-questions.destroy', $used))
            ->assertRedirect(route('dashboard'))
            ->assertSessionHasErrors('question');
        $this->assertModelExists($used->fresh());
        $this->assertDatabaseHas('trip_quiz_attempts', [
            'question_id' => $used->id,
            'user_id' => $player->id,
        ]);
    }

    public function test_admins_can_create_essay_questions_with_empty_choice_fields(): void
    {
        $admin = User::factory()->create(['role' => 'admin']);

        $this->actingAs($admin)
            ->post(route('admin.quiz-questions.store'), [
                'question' => 'Sebutkan warna langit?',
                'answer' => 'Biru',
                'type' => 'essay',
                'options' => ['A' => '', 'B' => '', 'C' => ''],
                'is_active' => true,
            ])
            ->assertRedirect(route('dashboard'));

        $question = TripQuizQuestion::query()
            ->where('question', 'Sebutkan warna langit?')
            ->firstOrFail();
        $this->assertSame('essay', $question->type);
        $this->assertNull($question->options);

        $this->put(route('admin.quiz-questions.update', $question), [
            'question' => 'Apa warna langit cerah?',
            'answer' => '',
            'type' => 'essay',
            'options' => ['A' => '', 'B' => '', 'C' => ''],
            'is_active' => true,
        ])->assertRedirect(route('dashboard'));
        $this->assertSame('Apa warna langit cerah?', $question->fresh()->question);
    }

    public function test_daily_quiz_advances_after_each_answer_and_finishes_after_six_questions(): void
    {
        $this->addQuestionPool(Trip::firstOrFail());
        $player = User::factory()->create();

        for ($number = 1; $number <= 6; $number++) {
            $state = $this->actingAs($player)->getJson(route('quiz.state'))
                ->assertOk()
                ->json();
            $this->assertSame($number, $state['questionNumber']);

            $response = $this->postJson(route('quiz.answer'), [
                'question_id' => $state['question']['id'],
                'answer' => $number === 1 ? 'salah' : 'biru',
            ])->assertOk()
                ->assertJsonPath('quiz.answeredCount', $number)
                ->assertJsonPath('quiz.completed', $number === 6);

            if ($number === 1) {
                $response->assertJsonPath('result.score', 0);
            }
        }

        $this->getJson(route('quiz.state'))
            ->assertOk()
            ->assertJsonPath('question', null)
            ->assertJsonPath('completed', true)
            ->assertJsonPath('answeredCount', 6)
            ->assertJsonPath('myScore', 50);
        $this->assertDatabaseCount('trip_quiz_attempts', 6);
    }

    public function test_daily_quiz_waits_for_at_least_fifty_active_questions(): void
    {
        $this->addQuestionPool(Trip::firstOrFail(), count: 49);
        $player = User::factory()->create();

        $this->actingAs($player)->getJson(route('quiz.state'))
            ->assertOk()
            ->assertJsonPath('ready', false)
            ->assertJsonPath('question', null);
        $this->assertDatabaseCount('trip_quiz_user_daily_questions', 0);
    }

    public function test_wrong_multiple_choice_answer_reveals_the_correct_option(): void
    {
        $trip = Trip::firstOrFail();
        $question = $trip->quizQuestions()->create([
            'question' => 'Planet terbesar dalam tata surya?',
            'answer_hash' => Hash::make(hash('sha256', 'b')),
            'type' => 'multiple_choice',
            'options' => ['A' => 'Mars', 'B' => 'Jupiter', 'C' => 'Venus'],
            'is_active' => true,
        ]);
        $pool = $this->addQuestionPool($trip, $question);
        $player = User::factory()->create();
        $this->assignDailyQuestions($trip, $player, $pool);

        $quiz = $this->actingAs($player)->getJson(route('quiz.state'))
            ->assertJsonMissingPath('question.correct_answer')
            ->json();
        $this->postJson(route('quiz.answer'), [
            'question_id' => $quiz['question']['id'],
            'answer' => 'A',
        ])
            ->assertOk()
            ->assertJsonPath('result.isCorrect', false)
            ->assertJsonPath('result.correctAnswer', 'B. Jupiter');
    }

    public function test_legacy_essay_without_encrypted_answer_returns_no_reveal(): void
    {
        $trip = Trip::firstOrFail();
        $question = $this->addQuizQuestion($trip);
        $question->correct_answer = null;
        $question->save();
        $pool = $this->addQuestionPool($trip, $question);
        $player = User::factory()->create();
        $this->assignDailyQuestions($trip, $player, $pool);

        $quiz = $this->actingAs($player)->getJson(route('quiz.state'))->json();
        $this->postJson(route('quiz.answer'), [
            'question_id' => $quiz['question']['id'],
            'answer' => 'merah',
        ])
            ->assertOk()
            ->assertJsonPath('result.isCorrect', false)
            ->assertJsonPath('result.correctAnswer', null);
    }

    public function test_admins_can_import_essay_and_multiple_choice_questions_from_excel(): void
    {
        $admin = User::factory()->create(['role' => 'admin']);
        $trip = Trip::firstOrFail();
        $spreadsheet = new Spreadsheet;
        $spreadsheet->getActiveSheet()->fromArray([
            ['Pertanyaan', 'Jenis', 'Jawaban', 'A', 'B', 'C'],
            ['Ibu kota Indonesia?', 'Pilihan Ganda', 'b', 'Jakarta', 'Bandung', 'Surabaya'],
            ['Sebutkan warna langit', 'Esai', ' BIRU ', null, null, null],
        ]);
        $path = tempnam(sys_get_temp_dir(), 'quiz-questions-');

        try {
            (new Xlsx($spreadsheet))->save($path);
            $this->actingAs($admin)
                ->post(route('admin.quiz-questions.import'), [
                    'file' => new UploadedFile($path, 'questions.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', null, true),
                ])
                ->assertRedirect(route('dashboard'));
        } finally {
            @unlink($path);
        }

        $multipleChoice = TripQuizQuestion::query()->where('question', 'Ibu kota Indonesia?')->firstOrFail();
        $essay = TripQuizQuestion::query()->where('question', 'Sebutkan warna langit')->firstOrFail();
        $this->assertSame('multiple_choice', $multipleChoice->type);
        $this->assertSame(['A' => 'Jakarta', 'B' => 'Bandung', 'C' => 'Surabaya'], $multipleChoice->options);
        $this->assertTrue(Hash::check(hash('sha256', 'b'), $multipleChoice->answer_hash));
        $this->assertSame('essay', $essay->type);
        $this->assertTrue(Hash::check(hash('sha256', 'biru'), $essay->answer_hash));
        $this->assertSame('B', $multipleChoice->correct_answer);
        $this->assertSame('BIRU', $essay->correct_answer);
        $this->put(route('admin.quiz-questions.update', $multipleChoice), [
            'question' => $multipleChoice->question,
            'is_active' => true,
            'type' => 'essay',
        ])->assertSessionHasErrors('answer');

        $pool = $this->addQuestionPool($trip, $multipleChoice);
        $player = User::factory()->create();
        $this->assignDailyQuestions($trip, $player, $pool);
        $this->actingAs($player)
            ->getJson(route('quiz.state'))
            ->assertJsonPath('question.options.A', 'Jakarta')
            ->assertJsonMissingPath('question.answer_hash');
        $this->postJson(route('quiz.answer'), [
            'question_id' => $multipleChoice->id,
            'answer' => ' b ',
        ])
            ->assertOk()
            ->assertJsonPath('result.isCorrect', true);
    }

    public function test_admins_can_import_questions_when_type_and_question_values_are_swapped(): void
    {
        $admin = User::factory()->create(['role' => 'admin']);
        $spreadsheet = new Spreadsheet;
        $spreadsheet->getActiveSheet()->fromArray([
            ['Pertanyaan', 'Jenis', 'Jawaban', 'A', 'B', 'C'],
            ['Esai', 'Apa fungsi retina pada mata?', 'Tempat terbentuknya bayangan', null, null, null],
            ['Pilihan Ganda', 'Planet terbesar dalam tata surya?', 'B', 'Mars', 'Jupiter', 'Venus'],
        ]);
        $path = tempnam(sys_get_temp_dir(), 'quiz-questions-swapped-');

        try {
            (new Xlsx($spreadsheet))->save($path);
            $this->actingAs($admin)
                ->post(route('admin.quiz-questions.import'), [
                    'file' => new UploadedFile($path, 'questions-swapped.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', null, true),
                ])
                ->assertRedirect(route('dashboard'));
        } finally {
            @unlink($path);
        }

        $essay = TripQuizQuestion::query()->where('question', 'Apa fungsi retina pada mata?')->firstOrFail();
        $multipleChoice = TripQuizQuestion::query()->where('question', 'Planet terbesar dalam tata surya?')->firstOrFail();

        $this->assertSame('essay', $essay->type);
        $this->assertSame('multiple_choice', $multipleChoice->type);
        $this->assertSame(['A' => 'Mars', 'B' => 'Jupiter', 'C' => 'Venus'], $multipleChoice->options);
    }

    public function test_only_admins_can_download_the_quiz_import_template(): void
    {
        $participant = User::factory()->create(['role' => 'peserta']);
        $this->actingAs($participant)
            ->get(route('admin.quiz-questions.template'))
            ->assertForbidden();

        $admin = User::factory()->create(['role' => 'admin']);
        $response = $this->actingAs($admin)
            ->get(route('admin.quiz-questions.template'))
            ->assertOk()
            ->assertDownload('template-pertanyaan-kuis.xlsx');
        $path = tempnam(sys_get_temp_dir(), 'quiz-template-');
        file_put_contents($path, $response->streamedContent());

        try {
            $spreadsheet = IOFactory::load($path);
            $this->assertSame(
                ['Pertanyaan', 'Jenis', 'Jawaban', 'A', 'B', 'C'],
                $spreadsheet->getSheetByName('Pertanyaan')->rangeToArray('A1:F1')[0],
            );
            $this->assertSame('Petunjuk', $spreadsheet->getSheet(1)->getTitle());
        } finally {
            @unlink($path);
        }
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
            'correct_answer' => $answer,
            'is_active' => true,
        ]);
    }

    /**
     * @return list<TripQuizQuestion>
     */
    private function addQuestionPool(
        Trip $trip,
        ?TripQuizQuestion $first = null,
        int $count = 50,
    ): array {
        $questions = $first === null ? [] : [$first];
        if ($questions === []) {
            $questions[] = $this->addQuizQuestion($trip);
        }

        while (count($questions) < $count) {
            $number = count($questions) + 1;
            $questions[] = $trip->quizQuestions()->create([
                'question' => "Soal pengisi {$number}?",
                'answer_hash' => Hash::make(hash('sha256', 'biru')),
                'correct_answer' => 'biru',
                'is_active' => true,
            ]);
        }

        return $questions;
    }

    /** @param list<TripQuizQuestion> $questions */
    private function assignDailyQuestions(Trip $trip, User $user, array $questions): void
    {
        foreach (array_slice($questions, 0, 6) as $index => $question) {
            DB::table('trip_quiz_user_daily_questions')->insert([
                'trip_id' => $trip->id,
                'user_id' => $user->id,
                'question_id' => $question->id,
                'quiz_date' => CarbonImmutable::now('Asia/Jakarta')->toDateString(),
                'position' => $index + 1,
                'created_at' => now(),
                'updated_at' => now(),
            ]);
        }
    }
}
