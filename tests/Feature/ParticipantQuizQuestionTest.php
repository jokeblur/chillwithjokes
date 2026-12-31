<?php

namespace Tests\Feature;

use App\Models\Trip;
use App\Models\TripQuizQuestion;
use App\Models\TripQuizUserDailyQuestion;
use App\Models\User;
use Carbon\CarbonImmutable;
use Database\Seeders\TripSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class ParticipantQuizQuestionTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->travelTo(CarbonImmutable::parse('2026-12-31 12:00', 'Asia/Jakarta'));
        $this->seed(TripSeeder::class);
    }

    public function test_only_an_authorized_participant_can_access_the_submission_form(): void
    {
        $participant = User::factory()->create([
            'role' => 'peserta',
            'can_submit_quiz_questions' => true,
        ]);

        $this->actingAs($participant)
            ->get(route('dashboard'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('quizQuestionSubmission.allowed', true)
                ->where('quizQuestionSubmission.submitted', 0)
                ->where('quizQuestionSubmission.limit', 2));

        $this->actingAs(User::factory()->create(['role' => 'peserta']))
            ->post(route('quiz.participant-questions.store'), [
                'question' => 'Pertanyaan rahasia?',
                'answer' => 'Jawaban rahasia',
            ])
            ->assertSessionHasErrors('question');
        $this->assertDatabaseCount('trip_quiz_questions', 0);
    }

    public function test_participant_can_submit_multiple_choice_questions_like_admin(): void
    {
        $participant = User::factory()->create([
            'role' => 'peserta',
            'can_submit_quiz_questions' => true,
        ]);

        $this->actingAs($participant)
            ->post(route('quiz.participant-questions.store'), [
                'question' => 'Ibu kota Indonesia?',
                'answer' => 'A',
                'type' => 'multiple_choice',
                'difficulty' => 'hard',
                'options' => [
                    'A' => 'Jakarta',
                    'B' => 'Bandung',
                    'C' => 'Surabaya',
                ],
            ])
            ->assertSessionHasNoErrors();

        $question = TripQuizQuestion::query()->firstOrFail();
        $this->assertSame('multiple_choice', $question->type);
        $this->assertSame('hard', $question->difficulty);
        $this->assertSame([
            'A' => 'Jakarta',
            'B' => 'Bandung',
            'C' => 'Surabaya',
        ], $question->options);
        $this->assertTrue(Hash::check(
            hash('sha256', 'a'),
            $question->answer_hash,
        ));
        $this->assertSame('A', $question->correct_answer);
    }

    public function test_participant_can_submit_two_questions_without_exposing_answers(): void
    {
        $participant = User::factory()->create([
            'role' => 'peserta',
            'can_submit_quiz_questions' => true,
        ]);
        $trip = Trip::firstOrFail();

        foreach ([['Pertanyaan pertama?', 'Jawaban pertama'], ['Pertanyaan kedua?', 'Jawaban kedua']] as [$question, $answer]) {
            $this->actingAs($participant)
                ->post(route('quiz.participant-questions.store'), [
                    'question' => $question,
                    'answer' => $answer,
                    'type' => 'essay',
                    'difficulty' => 'easy',
                    'options' => ['A' => '', 'B' => '', 'C' => ''],
                ])
                ->assertSessionHasNoErrors();
        }

        $this->assertDatabaseCount('trip_quiz_questions', 2);
        $submissions = DB::table('trip_quiz_questions')
            ->where('trip_id', $trip->id)
            ->where('submitted_by_user_id', $participant->id)
            ->orderBy('id')
            ->get();
        $this->assertSame('Pertanyaan pertama?', $submissions[0]->question);
        $this->assertTrue(Hash::check(
            hash('sha256', 'jawabanpertama'),
            $submissions[0]->answer_hash,
        ));
        $this->assertNotSame('Jawaban pertama', $submissions[0]->answer_hash);
        $this->assertNotSame('Jawaban pertama', $submissions[0]->correct_answer);
        $this->assertTrue((bool) $submissions[0]->is_active);
        $this->assertStringNotContainsString('Jawaban pertama', json_encode($submissions));

        $this->actingAs($participant)
            ->post(route('quiz.participant-questions.store'), [
                'question' => 'Pertanyaan ketiga?',
                'answer' => 'Jawaban ketiga',
            ])
            ->assertSessionHasErrors('question');
        $this->assertDatabaseCount('trip_quiz_questions', 2);

        for ($index = 1; $index <= 48; $index++) {
            $trip->quizQuestions()->create([
                'question' => "Pertanyaan admin {$index}?",
                'answer_hash' => Hash::make('jawaban'),
                'correct_answer' => 'jawaban',
                'type' => 'essay',
                'difficulty' => 'easy',
                'is_active' => true,
            ]);
        }
        DB::table('trip_quiz_user_daily_questions')->insert([
            'trip_id' => $trip->id,
            'user_id' => $participant->id,
            'question_id' => $submissions[0]->id,
            'quiz_date' => '2027-01-01',
            'position' => 1,
            'created_at' => now(),
            'updated_at' => now(),
        ]);
        $this->travelTo(CarbonImmutable::parse('2027-01-01 07:00', 'Asia/Jakarta'));
        $this->actingAs($participant)
            ->getJson(route('quiz.state'))
            ->assertOk()
            ->assertJsonPath('ready', true)
            ->assertJsonPath('totalQuestions', 14);
        $this->assertSame(
            0,
            DB::table('trip_quiz_user_daily_questions')
                ->join(
                    'trip_quiz_questions',
                    'trip_quiz_questions.id',
                    '=',
                    'trip_quiz_user_daily_questions.question_id',
                )
                ->where('trip_quiz_user_daily_questions.user_id', $participant->id)
                ->where('trip_quiz_user_daily_questions.quiz_date', '2027-01-01')
                ->where('trip_quiz_questions.submitted_by_user_id', $participant->id)
                ->count(),
        );

        $responder = User::factory()->create(['role' => 'peserta']);
        $questionId = $this->actingAs($responder)
            ->getJson(route('quiz.state'))
            ->assertOk()
            ->assertJsonPath('ready', true)
            ->json('question.id');
        $this->assertSame(
            $participant->id,
            TripQuizQuestion::query()->findOrFail($questionId)->submitted_by_user_id,
        );

        $this->postJson(route('quiz.answer'), [
            'question_id' => $questionId,
            'answer' => 'jawaban keliru',
        ])
            ->assertOk()
            ->assertJsonPath('result.isCorrect', false)
            ->assertJsonPath('result.answerIsPrivate', true)
            ->assertJsonPath('result.correctAnswer', null);
        $this->assertDatabaseCount('trip_quiz_questions', 50);

        $admin = User::factory()->create(['role' => 'admin']);
        $this->actingAs($admin)
            ->get(route('dashboard'))
            ->assertInertia(fn (Assert $page) => $page
                ->where('quizQuestionSubmission.allowed', false)
                ->has('quizQuestions', 48)
                ->where('quizQuestions.0.question', 'Pertanyaan admin 1?')
                ->missing('quizQuestions.48')
                ->missing('quizQuestions.49')
                ->has('participantQuizQuestions', 2)
                ->where(
                    'participantQuizQuestions.0.question',
                    'Pertanyaan pertama?',
                )
                ->where(
                    'participantQuizQuestions.0.submitterName',
                    $participant->name,
                )
                ->missing('participantQuizQuestions.0.answer')
                ->missing('participantQuizQuestions.0.answer_hash'));

        $firstSubmission = TripQuizQuestion::query()
            ->where('submitted_by_user_id', $participant->id)
            ->firstOrFail();
        $this->put(route('admin.quiz-questions.update', $firstSubmission), [
            'question' => $firstSubmission->question,
            'answer' => 'jawaban pertama',
            'is_active' => false,
            'type' => 'essay',
            'difficulty' => 'easy',
        ])->assertNotFound();
        $this->delete(route('admin.quiz-questions.destroy', $firstSubmission))
            ->assertRedirect(route('dashboard'))
            ->assertSessionHasErrors('question');
        $this->assertModelExists($firstSubmission);
    }

    public function test_admin_can_delete_unused_participant_question(): void
    {
        $participant = User::factory()->create([
            'role' => 'peserta',
            'can_submit_quiz_questions' => true,
        ]);
        $this->actingAs($participant)
            ->post(route('quiz.participant-questions.store'), [
                'question' => 'Pertanyaan yang belum dipakai?',
                'answer' => 'jawaban',
            ])
            ->assertSessionHasNoErrors();
        $question = TripQuizQuestion::query()->firstOrFail();

        $this->actingAs($participant)
            ->delete(route('admin.quiz-questions.destroy', $question))
            ->assertForbidden();
        $this->assertModelExists($question);

        $this->actingAs(User::factory()->create(['role' => 'admin']))
            ->delete(route('admin.quiz-questions.destroy', $question))
            ->assertRedirect(route('dashboard'));
        $this->assertModelMissing($question);
    }

    public function test_submission_is_rejected_on_the_departure_date(): void
    {
        $participant = User::factory()->create([
            'role' => 'peserta',
            'can_submit_quiz_questions' => true,
        ]);
        $this->travelTo(CarbonImmutable::parse('2027-01-01 00:00', 'Asia/Jakarta'));

        $this->actingAs($participant)
            ->get(route('dashboard'))
            ->assertInertia(fn (Assert $page) => $page
                ->where('quizQuestionSubmission.allowed', false));

        $this->post(route('quiz.participant-questions.store'), [
            'question' => 'Pertanyaan hari H?',
            'answer' => 'Jawaban hari H',
        ])->assertSessionHasErrors('question');

        $this->assertDatabaseCount('trip_quiz_questions', 0);
    }

    public function test_daily_quiz_prioritizes_and_interleaves_participant_questions(): void
    {
        $author = User::factory()->create([
            'role' => 'peserta',
            'can_submit_quiz_questions' => true,
        ]);
        foreach (['Pertanyaan peserta satu?', 'Pertanyaan peserta dua?'] as $index => $question) {
            $this->actingAs($author)
                ->post(route('quiz.participant-questions.store'), [
                    'question' => $question,
                    'answer' => 'jawaban '.$index,
                ])
                ->assertSessionHasNoErrors();
        }

        $trip = Trip::firstOrFail();
        for ($index = 1; $index <= 48; $index++) {
            $trip->quizQuestions()->create([
                'question' => "Pertanyaan admin {$index}?",
                'answer_hash' => Hash::make(hash('sha256', 'jawaban')),
                'correct_answer' => 'jawaban',
                'type' => 'essay',
                'difficulty' => 'easy',
                'is_active' => true,
            ]);
        }

        $this->travelTo(CarbonImmutable::parse('2027-01-01 07:00', 'Asia/Jakarta'));
        $trip = Trip::firstOrFail();
        $ownQuestion = TripQuizQuestion::query()
            ->where('submitted_by_user_id', $author->id)
            ->firstOrFail();
        TripQuizUserDailyQuestion::query()->create([
            'trip_id' => $trip->id,
            'user_id' => $author->id,
            'question_id' => $ownQuestion->id,
            'quiz_date' => '2027-01-01',
            'position' => 1,
        ]);

        $this->actingAs($author)
            ->getJson(route('quiz.state'))
            ->assertOk()
            ->assertJsonPath('ready', true);
        $authorAssignments = DB::table('trip_quiz_user_daily_questions')
            ->join(
                'trip_quiz_questions',
                'trip_quiz_questions.id',
                '=',
                'trip_quiz_user_daily_questions.question_id',
            )
            ->where('trip_quiz_user_daily_questions.user_id', $author->id)
            ->where('trip_quiz_user_daily_questions.quiz_date', '2027-01-01')
            ->get(['trip_quiz_questions.submitted_by_user_id']);
        $this->assertCount(14, $authorAssignments);
        $this->assertSame(
            0,
            $authorAssignments->where('submitted_by_user_id', $author->id)->count(),
        );

        $otherParticipant = User::factory()->create(['role' => 'peserta']);
        $this->actingAs($otherParticipant)
            ->getJson(route('quiz.state'))
            ->assertOk()
            ->assertJsonPath('ready', true);

        $assignments = DB::table('trip_quiz_user_daily_questions')
            ->join(
                'trip_quiz_questions',
                'trip_quiz_questions.id',
                '=',
                'trip_quiz_user_daily_questions.question_id',
            )
            ->where('trip_quiz_user_daily_questions.user_id', $otherParticipant->id)
            ->orderBy('trip_quiz_user_daily_questions.position')
            ->get([
                'trip_quiz_user_daily_questions.position',
                'trip_quiz_questions.submitted_by_user_id',
            ]);

        $this->assertCount(14, $assignments);
        $this->assertSame($author->id, $assignments[0]->submitted_by_user_id);
        $this->assertNull($assignments[1]->submitted_by_user_id);
        $this->assertSame($author->id, $assignments[2]->submitted_by_user_id);
        $this->assertNull($assignments[3]->submitted_by_user_id);
    }

    public function test_question_submitter_sees_distinct_correct_respondents_only(): void
    {
        $author = User::factory()->create([
            'role' => 'peserta',
            'can_submit_quiz_questions' => true,
        ]);
        $this->actingAs($author)
            ->post(route('quiz.participant-questions.store'), [
                'question' => 'Pertanyaan milikku?',
                'answer' => 'jawaban',
            ])
            ->assertSessionHasNoErrors();

        $question = TripQuizQuestion::query()->firstOrFail();
        $repeatResponder = User::factory()->create(['role' => 'peserta']);
        $anotherResponder = User::factory()->create(['role' => 'peserta']);
        $wrongResponder = User::factory()->create(['role' => 'peserta']);
        foreach ([
            [$repeatResponder, '2027-01-01', true],
            [$repeatResponder, '2027-01-02', true],
            [$anotherResponder, '2027-01-01', true],
            [$wrongResponder, '2027-01-01', false],
        ] as [$responder, $date, $isCorrect]) {
            DB::table('trip_quiz_attempts')->insert([
                'trip_id' => $question->trip_id,
                'question_id' => $question->id,
                'user_id' => $responder->id,
                'quiz_date' => $date,
                'is_correct' => $isCorrect,
                'score' => $isCorrect ? 50 : 0,
                'created_at' => now(),
                'updated_at' => now(),
            ]);
        }

        $this->travelTo(CarbonImmutable::parse('2027-01-02 07:00', 'Asia/Jakarta'));
        $this->actingAs($author)
            ->get(route('dashboard'))
            ->assertInertia(fn (Assert $page) => $page
                ->where('quizQuestionSubmission.allowed', false)
                ->where('quizQuestionSubmission.submitted', 1)
                ->has('quizQuestionSubmission.questions', 1)
                ->where(
                    'quizQuestionSubmission.questions.0.correctRespondents',
                    2,
                )
                ->where(
                    'quizQuestionSubmission.questions.0.incorrectRespondents',
                    1,
                )
                ->where(
                    'quizQuestionSubmission.questions.0.question',
                    'Pertanyaan milikku?',
                )
                ->where('quizQuestionSubmission.questions.0.answer', 'jawaban')
                ->missing('quizQuestionSubmission.questions.0.answer_hash'));

        $this->actingAs($anotherResponder)
            ->get(route('dashboard'))
            ->assertInertia(fn (Assert $page) => $page
                ->has('quizQuestionSubmission.questions', 0));
    }

    public function test_only_admin_can_grant_quiz_question_access(): void
    {
        $participant = User::factory()->create(['role' => 'peserta']);
        $admin = User::factory()->create(['role' => 'admin']);

        $this->actingAs($admin)
            ->patch(route('admin.participants.quiz-question-access', $participant), [
                'can_submit_quiz_questions' => true,
            ])
            ->assertRedirect(route('admin.participants.index'));

        $this->assertTrue($participant->fresh()->can_submit_quiz_questions);

        $this->actingAs($participant)
            ->patch(route('admin.participants.quiz-question-access', $participant), [
                'can_submit_quiz_questions' => false,
            ])
            ->assertForbidden();
    }
}
