<?php

namespace Tests\Feature;

use App\Models\Activity;
use App\Models\Trip;
use App\Models\User;
use Carbon\CarbonImmutable;
use Database\Seeders\TripSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class PublicTripTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->travelTo(CarbonImmutable::parse('2026-12-30 12:00', 'Asia/Jakarta'));
        $this->seed(TripSeeder::class);
    }

    public function test_public_page_hides_trip_statistics_and_personal_phone_numbers(): void
    {
        $trip = Trip::firstOrFail();
        $participant = $trip->participants()->create(['name' => 'Ayu', 'phone' => '08123456789']);
        $trip->picAssignments()->create(['participant_id' => $participant->id, 'responsibility' => 'Transportasi']);
        Activity::firstOrFail()->update(['status' => 'selesai']);

        $this->get(route('home'))->assertOk()->assertDontSee('08123456789')->assertInertia(fn (Assert $page) => $page
            ->component('welcome')
            ->where('trip.countdownDays', 2)
            ->missing('trip.participantsCount')
            ->missing('trip.activitiesCount')
            ->missing('trip.completedCount')
            ->missing('trip.remainingCount')
            ->where('trip.pics.0.name', 'Ayu')
            ->missing('trip.pics.0.phone')
            ->etc());
        $this->getJson(route('peek.question'))->assertOk()->assertExactJson(['question' => null, 'challenge' => null]);
        $this->post(route('peek.enter'), ['answer' => 'test'])->assertSessionHasErrors('challenge');
    }

    public function test_bus_driver_can_open_readonly_rundown_without_login(): void
    {
        $this->get(route('rundown.bus-driver'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('rundown')
                ->where('trip.busDriverView', true)
                ->where('trip.canCheck', false)
                ->has('trip.checklistUsers', 0)
                ->etc());
    }

    public function test_admin_configures_question_and_guests_can_only_view_after_a_correct_answer(): void
    {
        $trip = Trip::firstOrFail();
        $admin = User::factory()->create();
        $admin->forceFill(['role' => 'admin'])->save();
        $participant = User::factory()->create();
        $settings = ['question' => 'Ikan apa yang tidak bisa bergerak?', 'answer' => 'Ikan Asin'];

        $this->actingAs($participant)->post(route('admin.peek.store'), $settings)->assertForbidden();
        $this->actingAs($admin)->post(route('admin.peek.store'), $settings)->assertRedirect(route('dashboard'));
        $first = $trip->peekQuestions()->firstOrFail();
        $this->assertTrue(Hash::check(hash('sha256', 'ikanasin'), $first->answer_hash));
        $this->assertNotSame('Ikan Asin', $first->answer_hash);
        $this->get(route('dashboard'))->assertInertia(fn (Assert $page) => $page
            ->where('peekQuestions.0.question', $settings['question'])->missing('peekQuestions.0.answer_hash')->etc());
        $this->post(route('admin.peek.store'), ['question' => 'Apa yang naik tapi tidak turun?', 'answer' => 'umur'])->assertRedirect();
        $second = $trip->peekQuestions()->where('id', '!=', $first->id)->firstOrFail();
        auth()->logout();
        $this->get(route('home'))->assertInertia(fn (Assert $page) => $page->missing('trip.peek_answer_hash')->etc());
        $draw1 = $this->getJson(route('peek.question'))->assertOk()->assertJsonMissingPath('answer_hash')->json();
        $draw2 = $this->getJson(route('peek.question'))->assertOk()->json();
        $this->assertNotSame($draw1['question'], $draw2['question']);
        $this->post(route('peek.enter'), ['answer' => 'salah', 'challenge' => $draw1['challenge']])->assertSessionHasErrors('answer');
        $this->get(route('dashboard'))->assertRedirect(route('home'));
        $answer = $draw1['question'] === $first->question ? ' IKAN ASIN ' : 'umur';
        $this->post(route('peek.enter'), ['answer' => $answer, 'challenge' => $draw1['challenge']])->assertRedirect(route('dashboard'));
        $this->get(route('dashboard'))->assertOk();
        $this->get(route('rundown.index'))->assertOk()->assertInertia(fn (Assert $page) => $page
            ->where('trip.canCheck', false)->has('trip.checklistUsers', 0)->etc());
        $activity = Activity::firstOrFail();
        $this->patchJson(route('rundown.checklist', $activity), ['is_checked' => true])->assertUnauthorized();
        $this->post(route('admin.rundown.store'))->assertRedirect(route('login'));

        $this->actingAs($participant)->put(route('admin.peek.update', $first), ['question' => 'Pertanyaan baru?'])->assertForbidden();
        $this->actingAs($participant)->delete(route('admin.peek.destroy', $first))->assertForbidden();
        $this->actingAs($admin)->put(route('admin.peek.update', $first), ['question' => 'Pertanyaan baru?', 'answer' => 'Jawaban baru'])->assertRedirect();
        auth()->logout();
        $this->get(route('dashboard'))->assertRedirect(route('home'));
        $this->post(route('peek.enter'), ['answer' => 'umur', 'challenge' => $draw2['challenge']])->assertSessionHasErrors('answer');
        $this->actingAs($admin)->delete(route('admin.peek.destroy', $second))->assertRedirect();
        auth()->logout();
        $challenge = $this->peekChallenge();
        $this->post(route('peek.enter'), ['answer' => 'Ikan Asin', 'challenge' => $challenge])->assertSessionHasErrors('answer');
        $this->post(route('peek.enter'), ['answer' => 'jawaban baru', 'challenge' => $challenge])->assertRedirect(route('dashboard'));
        $this->actingAs($admin)->delete(route('admin.peek.destroy', $first))->assertRedirect();
        auth()->logout();
        $this->get(route('dashboard'))->assertRedirect(route('home'));
        $this->getJson(route('peek.question'))->assertExactJson(['question' => null, 'challenge' => null]);
    }

    public function test_answer_attempts_are_rate_limited(): void
    {
        $this->addPeekQuestion(Trip::firstOrFail());
        $challenge = $this->peekChallenge();
        for ($i = 0; $i < 10; $i++) {
            $this->post(route('peek.enter'), ['answer' => 'salah', 'challenge' => $challenge])->assertSessionHasErrors('answer');
        }

        $this->post(route('peek.enter'), ['answer' => 'jawaban', 'challenge' => $challenge])->assertTooManyRequests();
        $this->get(route('dashboard'))->assertRedirect(route('home'));
    }

    public function test_trip_music_is_available_only_to_approved_users_or_guests_who_answered_correctly(): void
    {
        $music = route('trip.music');
        $this->get($music)->assertForbidden();

        $this->actingAs(User::factory()->create(['is_approved' => false]))
            ->get($music)->assertForbidden();
        $this->actingAs(User::factory()->create())
            ->get($music)->assertOk()->assertHeader('content-type', 'audio/mpeg');

        auth()->logout();
        $this->addPeekQuestion(Trip::firstOrFail());
        $challenge = $this->peekChallenge();
        $this->post(route('peek.enter'), ['answer' => 'salah', 'challenge' => $challenge])
            ->assertSessionHasErrors('answer');
        $this->get($music)->assertForbidden();

        $this->post(route('peek.enter'), ['answer' => 'jawaban', 'challenge' => $challenge])
            ->assertRedirect(route('dashboard'));
        $this->get($music)->assertOk()->assertHeader('content-type', 'audio/mpeg');
        $this->get(route('dashboard'))->assertInertia(fn (Assert $page) => $page
            ->where('canHearTripMusic', true)
            ->has('trip.participantsCount')
            ->has('trip.activitiesCount')
            ->has('trip.completedCount')
            ->has('trip.remainingCount')
            ->etc());
    }

    public function test_celebration_is_shown_once_after_a_correct_answer(): void
    {
        $this->addPeekQuestion(Trip::firstOrFail());
        $challenge = $this->peekChallenge();
        $this->post(route('peek.enter'), ['answer' => 'salah', 'challenge' => $challenge])
            ->assertSessionHasErrors('answer')->assertSessionMissing('peek_celebration');
        $this->post(route('peek.enter'), ['answer' => 'jawaban', 'challenge' => $challenge])
            ->assertRedirect(route('dashboard'));
        $this->get(route('dashboard'))->assertInertia(fn (Assert $page) => $page
            ->where('peekCelebration', true)->etc());
        $this->get(route('dashboard'))->assertInertia(fn (Assert $page) => $page
            ->where('peekCelebration', false)->etc());
    }

    public function test_new_and_updated_answers_ignore_case_and_whitespace(): void
    {
        $admin = User::factory()->create(['role' => 'admin']);
        $this->actingAs($admin)->post(route('admin.peek.store'), [
            'question' => 'Tebakan?',
            'answer' => 'Ikan Asin',
        ])->assertRedirect();
        $question = Trip::firstOrFail()->peekQuestions()->firstOrFail();
        auth()->logout();

        $challenge = $this->peekChallenge();
        $this->post(route('peek.enter'), ['answer' => 'ikan basah', 'challenge' => $challenge])->assertSessionHasErrors('answer');
        $this->post(route('peek.enter'), ['answer' => "  iKAN\tA SIN\u{00A0}", 'challenge' => $challenge])->assertRedirect(route('dashboard'));

        $this->actingAs($admin)->put(route('admin.peek.update', $question), [
            'question' => 'Tebakan baru?',
            'answer' => "B U\u{00A0}ah",
        ])->assertRedirect();
        auth()->logout();
        $this->post(route('peek.enter'), ['answer' => 'BUAH', 'challenge' => $this->peekChallenge()])->assertRedirect(route('dashboard'));

        $this->actingAs($admin)->put(route('admin.peek.update', $question), [
            'question' => 'Tebakan angka?',
            'answer' => '0',
        ])->assertRedirect();
        auth()->logout();
        $this->post(route('peek.enter'), ['answer' => '0', 'challenge' => $this->peekChallenge()])->assertRedirect(route('dashboard'));
    }

    public function test_legacy_answers_remain_valid_and_blank_answers_are_rejected(): void
    {
        $trip = Trip::firstOrFail();
        $question = $this->addPeekQuestion($trip, 'Tebakan lama?', 'ikan asin');
        $challenge = $this->peekChallenge();
        $this->post(route('peek.enter'), ['answer' => " \u{00A0}\t", 'challenge' => $challenge])->assertSessionHasErrors('answer');
        $this->post(route('peek.enter'), ['answer' => ' IKAN ASIN ', 'challenge' => $challenge])->assertRedirect(route('dashboard'));

        $admin = User::factory()->create(['role' => 'admin']);
        $this->actingAs($admin)->post(route('admin.peek.store'), ['question' => 'Kosong?', 'answer' => "\u{00A0}"])
            ->assertSessionHasErrors('answer');
        $this->put(route('admin.peek.update', $question), ['question' => 'Tebakan lama?', 'answer' => "\u{00A0}"])
            ->assertRedirect();
        $this->assertTrue(Hash::check(hash('sha256', 'ikan asin'), $question->fresh()->answer_hash));
    }

    public function test_challenge_is_bound_to_session_expires_and_cannot_be_reused(): void
    {
        $this->addPeekQuestion(Trip::firstOrFail());
        $challenge = $this->peekChallenge();
        $this->flushSession();
        $this->post(route('peek.enter'), ['answer' => 'jawaban', 'challenge' => $challenge])->assertSessionHasErrors('answer');

        $expired = $this->peekChallenge();
        $this->travel(31)->minutes();
        $this->post(route('peek.enter'), ['answer' => 'jawaban', 'challenge' => $expired])->assertSessionHasErrors('answer');
        $valid = $this->peekChallenge();
        $this->post(route('peek.enter'), ['answer' => 'jawaban', 'challenge' => $valid])->assertRedirect(route('dashboard'));
        $this->post(route('peek.enter'), ['answer' => 'jawaban', 'challenge' => $valid])->assertSessionHasErrors('answer');
    }

    public function test_questions_opened_in_two_tabs_keep_their_own_answers(): void
    {
        $trip = Trip::firstOrFail();
        $this->addPeekQuestion($trip, 'Tebakan A?', 'jawaban a');
        $this->addPeekQuestion($trip, 'Tebakan B?', 'jawaban b');
        $first = $this->getJson(route('peek.question'))->assertOk()->json();
        $second = $this->getJson(route('peek.question'))->assertOk()->json();
        $this->assertNotSame($first['question'], $second['question']);
        foreach ([$first, $second] as $challenge) {
            $answer = $challenge['question'] === 'Tebakan A?' ? 'jawaban a' : 'jawaban b';
            $this->post(route('peek.enter'), ['answer' => $answer, 'challenge' => $challenge['challenge']])
                ->assertRedirect(route('dashboard'));
        }
    }

    public function test_edit_without_new_answer_preserves_it_and_foreign_questions_are_inaccessible(): void
    {
        $trip = Trip::firstOrFail();
        $question = $this->addPeekQuestion($trip);
        $other = Trip::create(['slug' => 'other', 'name' => 'Other', 'start_date' => '2027-01-01', 'end_date' => '2027-01-02']);
        $foreign = $this->addPeekQuestion($other);
        $admin = User::factory()->create(['role' => 'admin']);
        $this->actingAs($admin)->put(route('admin.peek.update', $foreign), ['question' => 'Lain'])->assertNotFound();
        $this->delete(route('admin.peek.destroy', $foreign))->assertNotFound();
        $this->put(route('admin.peek.update', $question), ['question' => 'Tebakan baru', 'answer' => ''])->assertRedirect();
        $this->assertTrue(Hash::check(hash('sha256', 'jawaban'), $question->fresh()->answer_hash));
        auth()->logout();
        $this->post(route('peek.enter'), ['answer' => 'jawaban', 'challenge' => $this->peekChallenge()])->assertRedirect(route('dashboard'));
    }

    public function test_migration_preserves_existing_question_and_hashed_answer(): void
    {
        $trip = Trip::firstOrFail();
        $hash = Hash::make(hash('sha256', 'jawaban lama'));
        $trip->forceFill(['peek_question' => 'Pertanyaan lama?', 'peek_answer_hash' => $hash])->save();
        $migration = require database_path('migrations'.DIRECTORY_SEPARATOR.'2026_12_08_000010_create_peek_questions_table.php');
        $migration->down();
        $migration->up();
        $saved = $trip->peekQuestions()->firstOrFail();
        $this->assertSame('Pertanyaan lama?', $saved->question);
        $this->assertSame($hash, $saved->answer_hash);
    }

    public function test_approved_user_without_verified_email_can_access_dashboard(): void
    {
        $this->actingAs(User::factory()->unverified()->create())
            ->get(route('dashboard'))->assertOk();
    }

    public function test_peek_guest_cannot_see_rundown_notes_but_signed_in_user_can(): void
    {
        $this->addPeekQuestion(Trip::firstOrFail());
        Activity::orderBy('id')->firstOrFail()->update(['notes' => 'Catatan privat rundown']);

        $this->post(route('peek.enter'), ['answer' => 'jawaban', 'challenge' => $this->peekChallenge()])->assertRedirect();
        $this->get(route('rundown.index'))->assertOk()->assertDontSee('Catatan privat rundown')
            ->assertInertia(fn (Assert $page) => $page->where('trip.days.0.activities.0.notes', null)->etc());
        $this->actingAs(User::factory()->create())->get(route('rundown.index'))
            ->assertInertia(fn (Assert $page) => $page->where('trip.days.0.activities.0.notes', 'Catatan privat rundown')->etc());
    }

    public function test_public_summary_avoids_fetching_dashboard_only_data(): void
    {
        DB::enableQueryLog();
        $this->get(route('home'))->assertOk();
        $queries = collect(DB::getQueryLog())->pluck('query')->map(fn ($sql) => strtolower($sql));
        DB::disableQueryLog();

        $this->assertFalse($queries->contains(fn ($sql) => str_contains($sql, 'accommodations')));
        $this->assertFalse($queries->contains(fn ($sql) => str_contains($sql, ' join ') && str_contains($sql, 'activities')));
    }
}
