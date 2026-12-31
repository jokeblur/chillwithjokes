<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class HeadBreakerTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('local');
    }

    public function test_only_approved_users_can_open_head_breaker(): void
    {
        $this->get(route('head-breaker.index'))->assertRedirect(route('login'));

        $pending = User::factory()->create([
            'role' => 'peserta',
            'is_approved' => false,
        ]);
        $this->actingAs($pending)->get(route('head-breaker.index'))
            ->assertRedirect(route('approval.pending'));

        $participant = User::factory()->create([
            'role' => 'peserta',
            'is_approved' => true,
        ]);
        $this->actingAs($participant)->get(route('head-breaker.index'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('head-breaker')
                ->where('bestScore', 0)
                ->where('canManageCharacter', false)
                ->where('headImageUrl', null)
                ->where('selectedCharacterId', null)
                ->has('characters', 0)
                ->has('leaderboard', 0));
    }

    public function test_admin_can_toggle_the_global_paddle_cheat(): void
    {
        $admin = User::factory()->create([
            'role' => 'admin',
            'is_approved' => true,
        ]);
        $participant = User::factory()->create([
            'role' => 'peserta',
            'is_approved' => true,
        ]);

        $this->actingAs($admin)
            ->get(route('head-breaker.index'))
            ->assertInertia(fn (Assert $page) => $page
                ->where('cheatEnabled', true));

        $this->patch(route('admin.head-breaker.cheat.update'), ['enabled' => false])
            ->assertRedirect(route('head-breaker.index'));
        $this->assertDatabaseHas('head_breaker_settings', [
            'id' => 1,
            'cheat_enabled' => false,
        ]);
        $this->actingAs($participant)
            ->getJson(route('head-breaker.leaderboard'))
            ->assertOk()
            ->assertJsonPath('cheatEnabled', false);
        $this->patch(route('admin.head-breaker.cheat.update'), ['enabled' => true])
            ->assertForbidden();

        $this->actingAs($admin)
            ->patch(route('admin.head-breaker.cheat.update'), ['enabled' => true])
            ->assertRedirect(route('head-breaker.index'));
        $this->assertDatabaseHas('head_breaker_settings', [
            'id' => 1,
            'cheat_enabled' => true,
        ]);
    }

    public function test_admin_can_create_and_disable_rescue_questions_with_hashed_answers(): void
    {
        $admin = User::factory()->create([
            'role' => 'admin',
            'is_approved' => true,
        ]);
        $player = User::factory()->create([
            'role' => 'peserta',
            'is_approved' => true,
        ]);

        $this->actingAs($admin)
            ->post(route('admin.head-breaker.rescue-questions.store'), [
                'question' => 'Apa ibu kota Indonesia?',
                'answer' => 'Jakarta',
            ])
            ->assertRedirect(route('head-breaker.index'));

        $question = DB::table('head_breaker_rescue_questions')->firstOrFail();
        $this->assertSame('Apa ibu kota Indonesia?', $question->question);
        $this->assertTrue(Hash::check('jakarta', $question->answer_hash));
        $this->assertNotSame('Jakarta', $question->answer_hash);

        $this->get(route('head-breaker.index'))
            ->assertInertia(fn (Assert $page) => $page
                ->where('rescueQuestions.0.question', 'Apa ibu kota Indonesia?')
                ->where('rescueQuestions.0.isActive', true));

        $this->patch(route('admin.head-breaker.rescue-questions.update', [
            'question' => $question->id,
        ]), ['is_active' => false])
            ->assertRedirect(route('head-breaker.index'));
        $this->assertDatabaseHas('head_breaker_rescue_questions', [
            'id' => $question->id,
            'is_active' => false,
        ]);

        $this->actingAs($player)
            ->post(route('admin.head-breaker.rescue-questions.store'), [
                'question' => 'Pertanyaan lain',
                'answer' => 'jawaban',
            ])
            ->assertForbidden();
        $this->postJson(route('head-breaker.rescue-question'), ['level' => 2])
            ->assertUnprocessable()
            ->assertJsonPath('message', 'Belum ada pertanyaan tantangan yang aktif.');
    }

    public function test_level_two_players_receive_a_random_question_and_can_resume_once(): void
    {
        $admin = User::factory()->create([
            'role' => 'admin',
            'is_approved' => true,
        ]);
        $player = User::factory()->create([
            'role' => 'peserta',
            'is_approved' => true,
        ]);

        $this->actingAs($admin)
            ->post(route('admin.head-breaker.rescue-questions.store'), [
                'question' => 'Apa ibu kota Indonesia?',
                'answer' => 'Jakarta Selatan',
            ])
            ->assertRedirect(route('head-breaker.index'));
        $this->post(route('admin.head-breaker.rescue-questions.store'), [
            'question' => 'Berapa hasil satu tambah satu?',
            'answer' => 'Dua',
        ])->assertRedirect(route('head-breaker.index'));

        $challenge = $this->actingAs($player)
            ->postJson(route('head-breaker.rescue-question'), ['level' => 2])
            ->assertOk()
            ->assertJsonMissingPath('answer')
            ->assertJsonMissingPath('answer_hash')
            ->json();
        $this->assertContains($challenge['question'], [
            'Apa ibu kota Indonesia?',
            'Berapa hasil satu tambah satu?',
        ]);
        $this->assertSame(10000, $challenge['expiresAt'] - $challenge['serverTime']);

        $attemptId = (int) DB::table('head_breaker_rescue_attempts')
            ->where('user_id', $player->id)
            ->value('id');
        $this->postJson(route('head-breaker.rescue-answer'), [
            'attempt_id' => $attemptId,
            'answer' => $challenge['question'] === 'Apa ibu kota Indonesia?'
                ? '  JAKARTA Selatan '
                : '  DUA ',
        ])
            ->assertOk()
            ->assertJsonPath('correct', true)
            ->assertJsonPath('expired', false)
            ->assertJsonPath('scorePenalty', 50);

        $this->postJson(route('head-breaker.rescue-answer'), [
            'attempt_id' => $attemptId,
            'answer' => 'Jakarta Selatan',
        ])
            ->assertOk()
            ->assertJsonPath('correct', false);
        $this->assertDatabaseHas('head_breaker_rescue_attempts', [
            'id' => $attemptId,
            'is_correct' => true,
        ]);
    }

    public function test_rescue_questions_require_level_two_and_expire_after_ten_seconds(): void
    {
        $admin = User::factory()->create([
            'role' => 'admin',
            'is_approved' => true,
        ]);
        $player = User::factory()->create([
            'role' => 'peserta',
            'is_approved' => true,
        ]);

        $this->actingAs($admin)
            ->post(route('admin.head-breaker.rescue-questions.store'), [
                'question' => 'Sebutkan warna langit cerah.',
                'answer' => 'Biru',
            ])
            ->assertRedirect(route('head-breaker.index'));

        $this->actingAs($player)
            ->postJson(route('head-breaker.rescue-question'), ['level' => 1])
            ->assertUnprocessable();
        $this->assertDatabaseCount('head_breaker_rescue_attempts', 0);

        $challenge = $this->postJson(route('head-breaker.rescue-question'), [
            'level' => 2,
        ])->assertOk()->json();
        $this->travel(11)->seconds();
        $this->postJson(route('head-breaker.rescue-answer'), [
            'attempt_id' => $challenge['id'],
            'answer' => 'Biru',
        ])
            ->assertOk()
            ->assertJsonPath('correct', false)
            ->assertJsonPath('expired', true);
    }

    public function test_admin_can_test_a_rescue_question_when_playing_level_two_directly(): void
    {
        $admin = User::factory()->create([
            'role' => 'admin',
            'is_approved' => true,
        ]);

        $this->actingAs($admin)
            ->post(route('admin.head-breaker.rescue-questions.store'), [
                'question' => 'Apa warna daun?',
                'answer' => 'Hijau',
            ])
            ->assertRedirect(route('head-breaker.index'));

        $challenge = $this->postJson(route('head-breaker.rescue-question'), [
            'level' => 2,
        ])->assertOk()->json();

        $this->postJson(route('head-breaker.rescue-answer'), [
            'attempt_id' => $challenge['id'],
            'answer' => 'hijau',
        ])
            ->assertOk()
            ->assertJsonPath('correct', true)
            ->assertJsonPath('scorePenalty', 50);
    }

    public function test_scores_only_replace_a_players_previous_best_and_update_leaderboard(): void
    {
        $player = User::factory()->create([
            'role' => 'peserta',
            'is_approved' => true,
        ]);
        $otherPlayer = User::factory()->create([
            'role' => 'peserta',
            'is_approved' => true,
        ]);
        $admin = User::factory()->create([
            'role' => 'admin',
            'is_approved' => true,
        ]);

        $this->actingAs($player)->post(route('head-breaker.score'), ['score' => 120])
            ->assertRedirect(route('head-breaker.index'));
        $this->post(route('head-breaker.score'), ['score' => 80])
            ->assertRedirect(route('head-breaker.index'));
        $this->post(route('head-breaker.score'), ['score' => 240])
            ->assertRedirect(route('head-breaker.index'));
        $this->actingAs($otherPlayer)->post(route('head-breaker.score'), ['score' => 160])
            ->assertRedirect(route('head-breaker.index'));
        $this->actingAs($admin)->post(route('head-breaker.score'), ['score' => 1000])
            ->assertRedirect(route('head-breaker.index'));

        $this->assertDatabaseHas('head_breaker_players', [
            'user_id' => $player->id,
            'best_score' => 240,
        ]);
        $this->actingAs($player)->get(route('head-breaker.index'))
            ->assertInertia(fn (Assert $page) => $page
                ->where('bestScore', 240)
                ->where('leaderboard.0.name', $player->name)
                ->where('leaderboard.0.score', 240)
                ->where('leaderboard.1.name', $otherPlayer->name)
                ->has('leaderboard', 2));
        $this->getJson(route('head-breaker.leaderboard'))
            ->assertOk()
            ->assertJsonPath('leaderboard.0.rank', 1)
            ->assertJsonPath(
                'leaderboard.0.playerKey',
                hash_hmac('sha256', (string) $player->id, (string) config('app.key')),
            )
            ->assertJsonPath('leaderboard.0.score', 240)
            ->assertJsonPath('leaderboard.0.highestLevel', null)
            ->assertJsonCount(2, 'leaderboard')
            ->assertJsonMissing(['name' => $admin->name])
            ->assertJsonPath('headImageUrl', null);
        $this->assertNotNull(DB::table('head_breaker_players')
            ->where('user_id', $player->id)
            ->value('ranked_first_at'));

        $this->actingAs($otherPlayer)->post(route('head-breaker.score'), ['score' => 300])
            ->assertRedirect(route('head-breaker.index'));
        $this->getJson(route('head-breaker.leaderboard'))
            ->assertJsonPath('leaderboard.0.name', $otherPlayer->name);
        $this->assertNotNull(DB::table('head_breaker_players')
            ->where('user_id', $player->id)
            ->value('ranked_first_at'));
    }

    public function test_leaderboard_paginates_with_global_ranks_and_clamps_removed_pages(): void
    {
        $participants = [];
        $now = now();

        for ($rank = 1; $rank <= 12; $rank++) {
            $participant = User::factory()->create([
                'name' => sprintf('Pemain %02d', $rank),
                'role' => 'peserta',
                'is_approved' => true,
            ]);
            $participants[] = $participant;
            DB::table('head_breaker_players')->insert([
                'user_id' => $participant->id,
                'best_score' => 1300 - $rank,
                'created_at' => $now,
                'updated_at' => $now,
            ]);
        }

        $this->actingAs($participants[0])
            ->get(route('head-breaker.index'))
            ->assertInertia(fn (Assert $page) => $page
                ->where('leaderboardPage', 1)
                ->where('leaderboardPageCount', 2)
                ->has('leaderboard', 10));

        $this->getJson(route('head-breaker.leaderboard', ['page' => 1]))
            ->assertOk()
            ->assertJsonPath('leaderboardPage', 1)
            ->assertJsonPath('leaderboardPageCount', 2)
            ->assertJsonPath('leaderboard.0.rank', 1)
            ->assertJsonPath('leaderboard.9.rank', 10)
            ->assertJsonCount(10, 'leaderboard');

        $this->getJson(route('head-breaker.leaderboard', ['page' => 2]))
            ->assertOk()
            ->assertJsonPath('leaderboardPage', 2)
            ->assertJsonPath('leaderboardPageCount', 2)
            ->assertJsonPath('leaderboard.0.rank', 11)
            ->assertJsonPath('leaderboard.1.rank', 12)
            ->assertJsonCount(2, 'leaderboard');

        DB::table('head_breaker_players')
            ->whereIn('user_id', array_map(
                fn (User $participant): int => $participant->id,
                array_slice($participants, 3),
            ))
            ->update(['best_score' => 0]);

        $this->getJson(route('head-breaker.leaderboard', ['page' => 2]))
            ->assertOk()
            ->assertJsonPath('leaderboardPage', 1)
            ->assertJsonPath('leaderboardPageCount', 1)
            ->assertJsonPath('leaderboard.0.rank', 1)
            ->assertJsonCount(3, 'leaderboard');
    }

    public function test_participants_can_record_their_highest_level(): void
    {
        $participant = User::factory()->create([
            'role' => 'peserta',
            'is_approved' => true,
        ]);

        $this->actingAs($participant)
            ->postJson(route('head-breaker.level.reached'), ['level' => 1])
            ->assertOk()
            ->assertJsonPath('recorded', true);
        $this->assertDatabaseHas('head_breaker_players', [
            'user_id' => $participant->id,
            'highest_level' => 1,
            'highest_level_recorded' => true,
        ]);

        $this->postJson(route('head-breaker.level.reached'), ['level' => 2])
            ->assertOk()
            ->assertJsonPath('recorded', true);
        $this->assertDatabaseHas('head_breaker_players', [
            'user_id' => $participant->id,
            'highest_level' => 2,
            'highest_level_recorded' => true,
            'reached_level_three_at' => null,
        ]);

        $this->postJson(route('head-breaker.level.reached'), ['level' => 3])
            ->assertOk()
            ->assertJsonPath('recorded', true);
        $firstReachedAt = DB::table('head_breaker_players')
            ->where('user_id', $participant->id)
            ->value('reached_level_three_at');

        $this->travel(1)->seconds();
        $this->postJson(route('head-breaker.level.reached'), ['level' => 2])
            ->assertOk();
        $this->postJson(route('head-breaker.level-three.reached'))
            ->assertOk();

        $this->assertSame(
            $firstReachedAt,
            DB::table('head_breaker_players')
                ->where('user_id', $participant->id)
                ->value('reached_level_three_at'),
        );
        $this->assertDatabaseHas('head_breaker_players', [
            'user_id' => $participant->id,
            'highest_level' => 3,
        ]);

        $admin = User::factory()->create([
            'role' => 'admin',
            'is_approved' => true,
        ]);
        $this->actingAs($admin)
            ->postJson(route('head-breaker.level.reached'), ['level' => 3])
            ->assertForbidden();
        $this->actingAs($participant)
            ->postJson(route('head-breaker.level.reached'), ['level' => 4])
            ->assertUnprocessable();
    }

    public function test_leaderboard_badges_follow_score_and_game_milestone_priorities(): void
    {
        $now = now();
        $players = [
            ['name' => 'Immortal', 'score' => 1600, 'level' => 3, 'recorded' => false, 'reached' => null, 'ranked' => null, 'completed' => true],
            ['name' => 'Legend', 'score' => 1500, 'level' => 2, 'recorded' => true, 'reached' => null, 'ranked' => $now, 'completed' => false],
            ['name' => 'Pro', 'score' => 1401, 'level' => 3, 'recorded' => true, 'reached' => null, 'ranked' => null, 'completed' => false],
            ['name' => 'CupuExact', 'score' => 1400, 'level' => 1, 'recorded' => true, 'reached' => $now, 'ranked' => null, 'completed' => false],
            ['name' => 'CupuHigh', 'score' => 1399, 'level' => 2, 'recorded' => true, 'reached' => $now, 'ranked' => $now, 'completed' => false],
            ['name' => 'CupuLow', 'score' => 500, 'level' => 1, 'recorded' => true, 'reached' => null, 'ranked' => null, 'completed' => false],
            ['name' => 'Nubie', 'score' => 499, 'level' => 1, 'recorded' => true, 'reached' => null, 'ranked' => null, 'completed' => false],
        ];

        foreach ($players as $playerData) {
            $player = User::factory()->create([
                'name' => $playerData['name'],
                'role' => 'peserta',
                'is_approved' => true,
            ]);
            DB::table('head_breaker_players')->insert([
                'user_id' => $player->id,
                'best_score' => $playerData['score'],
                'highest_level' => $playerData['level'],
                'highest_level_recorded' => $playerData['recorded'],
                'reached_level_three_at' => $playerData['reached'],
                'ranked_first_at' => $playerData['ranked'],
                'created_at' => $now,
                'updated_at' => $now,
            ]);

            if ($playerData['completed']) {
                DB::table('head_breaker_game_completions')->insert([
                    'user_id' => $player->id,
                    'completed_at' => $now,
                ]);
            }
        }

        $this->actingAs($player)
            ->getJson(route('head-breaker.leaderboard'))
            ->assertOk()
            ->assertJsonPath('leaderboard.0.badgeStars', 5)
            ->assertJsonPath('leaderboard.0.badgeName', 'IMMORTAL PLAYER')
            ->assertJsonPath('leaderboard.0.highestLevel', 3)
            ->assertJsonPath('leaderboard.1.badgeStars', 4)
            ->assertJsonPath('leaderboard.1.badgeName', 'LEGEND')
            ->assertJsonPath('leaderboard.1.highestLevel', 2)
            ->assertJsonPath('leaderboard.2.badgeStars', 3)
            ->assertJsonPath('leaderboard.2.badgeName', 'PRO PLAYER')
            ->assertJsonPath('leaderboard.3.badgeStars', 2)
            ->assertJsonPath('leaderboard.4.badgeStars', 2)
            ->assertJsonPath('leaderboard.5.badgeStars', 2)
            ->assertJsonPath('leaderboard.6.badgeStars', 1)
            ->assertJsonPath('leaderboard.6.badgeName', 'NUBIEEE');
    }

    public function test_players_can_claim_only_one_head_breaker_reward(): void
    {
        $player = User::factory()->create([
            'role' => 'peserta',
            'is_approved' => true,
        ]);

        $this->actingAs($player)->postJson(route('head-breaker.complete'))
            ->assertOk()
            ->assertJsonPath('eligible', true)
            ->assertJsonPath('winnerPosition', 1);
        $this->actingAs($player)
            ->post(route('head-breaker.reward.claim'), ['reward_slot' => 1])
            ->assertRedirect(route('head-breaker.index'));
        $this->post(route('head-breaker.reward.claim'), ['reward_slot' => 3])
            ->assertSessionHasErrors('reward_slot');

        $this->assertDatabaseCount('head_breaker_reward_claims', 1);
        $this->assertDatabaseHas('head_breaker_reward_claims', [
            'user_id' => $player->id,
            'reward' => 'Kopi Naka',
            'reward_slot' => 1,
            'fulfilled_at' => null,
        ]);

        $this->get(route('head-breaker.index'))
            ->assertInertia(fn (Assert $page) => $page
                ->where('rewardClaim.slot', 1)
                ->where('rewardClaim.reward', 'Kopi Naka')
                ->where('rewardClaim.fulfilledAt', null)
                ->where('rewardOptions.0.name', 'Kopi Naka')
                ->has('rewardClaims', 0));
    }

    public function test_only_the_first_three_participants_to_complete_can_claim_rewards(): void
    {
        $players = collect(range(1, 4))
            ->map(fn (int $number): User => User::factory()->create([
                'name' => "Peserta {$number}",
                'role' => 'peserta',
                'is_approved' => true,
            ]));

        foreach ($players as $index => $player) {
            $this->actingAs($player)
                ->postJson(route('head-breaker.complete'))
                ->assertOk()
                ->assertJsonPath('eligible', $index < 3)
                ->assertJsonPath('winnerPosition', $index < 3 ? $index + 1 : null);
        }

        foreach ($players->take(3) as $index => $player) {
            $this->actingAs($player)
                ->post(route('head-breaker.reward.claim'), [
                    'reward_slot' => $index + 1,
                ])
                ->assertRedirect(route('head-breaker.index'));
        }

        $this->actingAs($players[3])
            ->post(route('head-breaker.reward.claim'), ['reward_slot' => 1])
            ->assertSessionHasErrors('reward_slot');

        $this->assertDatabaseCount('head_breaker_reward_claims', 3);
    }

    public function test_a_participant_cannot_claim_a_reward_without_a_winner_place(): void
    {
        $player = User::factory()->create([
            'role' => 'peserta',
            'is_approved' => true,
        ]);

        $this->actingAs($player)
            ->post(route('head-breaker.reward.claim'), ['reward_slot' => 1])
            ->assertSessionHasErrors('reward_slot');

        $this->assertDatabaseCount('head_breaker_reward_claims', 0);
    }

    public function test_admins_cannot_reserve_a_reward_place_or_claim_a_reward(): void
    {
        $admin = User::factory()->create([
            'role' => 'admin',
            'is_approved' => true,
        ]);

        $this->actingAs($admin)
            ->postJson(route('head-breaker.complete'))
            ->assertForbidden();
        $this->post(route('head-breaker.reward.claim'), ['reward_slot' => 1])
            ->assertForbidden();

        $this->assertDatabaseCount('head_breaker_game_completions', 0);
        $this->assertDatabaseCount('head_breaker_reward_claims', 0);
    }

    public function test_only_admins_can_view_and_fulfill_reward_claims(): void
    {
        $player = User::factory()->create([
            'role' => 'peserta',
            'is_approved' => true,
        ]);
        $admin = User::factory()->create([
            'role' => 'admin',
            'is_approved' => true,
        ]);

        $this->actingAs($player)->postJson(route('head-breaker.complete'))
            ->assertOk()
            ->assertJsonPath('eligible', true);
        $this->actingAs($player)
            ->post(route('head-breaker.reward.claim'), ['reward_slot' => 2])
            ->assertRedirect(route('head-breaker.index'));
        $claimId = (int) DB::table('head_breaker_reward_claims')
            ->where('user_id', $player->id)
            ->value('id');

        $this->patch(route('admin.head-breaker.reward.fulfill', ['claim' => $claimId]))
            ->assertForbidden();
        $this->actingAs($admin)->get(route('head-breaker.index'))
            ->assertInertia(fn (Assert $page) => $page
                ->where('rewardClaims.0.playerName', $player->name)
                ->where('rewardClaims.0.reward', 'Jus Makaci')
                ->where('rewardClaims.0.fulfilledAt', null));
        $this->patch(route('admin.head-breaker.reward.fulfill', ['claim' => $claimId]))
            ->assertRedirect(route('head-breaker.index'));

        $this->assertDatabaseMissing('head_breaker_reward_claims', [
            'id' => $claimId,
            'fulfilled_at' => null,
        ]);
        $this->assertDatabaseHas('head_breaker_reward_claims', [
            'id' => $claimId,
            'reward' => 'Jus Makaci',
            'reward_slot' => 2,
        ]);
    }

    public function test_reward_claim_rejects_unknown_choices(): void
    {
        $player = User::factory()->create([
            'role' => 'peserta',
            'is_approved' => true,
        ]);

        $this->actingAs($player)
            ->post(route('head-breaker.reward.claim'), ['reward_slot' => 4])
            ->assertSessionHasErrors('reward_slot');

        $this->assertDatabaseCount('head_breaker_reward_claims', 0);
    }

    public function test_admin_can_change_reward_names_and_upload_private_card_images(): void
    {
        $admin = User::factory()->create([
            'role' => 'admin',
            'is_approved' => true,
        ]);
        $player = User::factory()->create([
            'role' => 'peserta',
            'is_approved' => true,
        ]);

        $this->actingAs($admin)
            ->post(route('admin.head-breaker.reward-options.update', ['slot' => 1]), [
                'name' => 'Kopi Spesial',
                'image' => UploadedFile::fake()->image('kopi.png', 320, 240, 'png'),
            ])
            ->assertRedirect(route('head-breaker.index'));

        $option = DB::table('head_breaker_reward_options')->where('slot', 1)->firstOrFail();
        Storage::disk('local')->assertExists($option->image_path);
        $this->assertSame('Kopi Spesial', $option->name);

        $this->actingAs($player)
            ->get(route('head-breaker.index'))
            ->assertInertia(fn (Assert $page) => $page
                ->where('rewardOptions.0.name', 'Kopi Spesial')
                ->where('rewardOptions.0.imageUrl', route('head-breaker.reward.image', [
                    'slot' => 1,
                    'v' => strtotime($option->updated_at),
                ])));
        $this->get(route('head-breaker.reward.image', ['slot' => 1]))
            ->assertOk()
            ->assertHeader('X-Content-Type-Options', 'nosniff');

        $this->actingAs($player)->postJson(route('head-breaker.complete'))
            ->assertOk()
            ->assertJsonPath('eligible', true);
        $this->post(route('head-breaker.reward.claim'), ['reward_slot' => 1])
            ->assertRedirect(route('head-breaker.index'));
        $this->assertDatabaseHas('head_breaker_reward_claims', [
            'user_id' => $player->id,
            'reward_slot' => 1,
            'reward' => 'Kopi Spesial',
        ]);

        $this->actingAs($admin)
            ->post(route('admin.head-breaker.reward-options.update', ['slot' => 1]), [
                'name' => 'Kopi Baru',
            ])
            ->assertRedirect(route('head-breaker.index'));
        $this->assertDatabaseHas('head_breaker_reward_claims', [
            'user_id' => $player->id,
            'reward' => 'Kopi Spesial',
        ]);
        $this->assertDatabaseHas('head_breaker_reward_options', [
            'slot' => 1,
            'name' => 'Kopi Baru',
            'image_path' => $option->image_path,
        ]);
    }

    public function test_participants_cannot_edit_reward_options(): void
    {
        $player = User::factory()->create([
            'role' => 'peserta',
            'is_approved' => true,
        ]);

        $this->actingAs($player)
            ->post(route('admin.head-breaker.reward-options.update', ['slot' => 1]), [
                'name' => 'Hadiah Palsu',
            ])
            ->assertForbidden();

        $this->assertDatabaseHas('head_breaker_reward_options', [
            'slot' => 1,
            'name' => 'Kopi Naka',
        ]);
    }

    public function test_admin_can_add_characters_and_players_can_select_one(): void
    {
        $player = User::factory()->create([
            'role' => 'peserta',
            'is_approved' => true,
        ]);
        $viewer = User::factory()->create([
            'role' => 'peserta',
            'is_approved' => true,
        ]);
        $admin = User::factory()->create([
            'role' => 'admin',
            'is_approved' => true,
        ]);

        $this->actingAs($player);
        $this->post(route('head-breaker.head'), [
            'head_image' => UploadedFile::fake()->image('forbidden.png', 384, 384, 'png'),
        ])->assertForbidden();
        $this->assertDatabaseCount('head_breaker_characters', 0);

        $this->actingAs($admin);
        $this->get(route('head-breaker.index'))
            ->assertInertia(fn (Assert $page) => $page
                ->where('canManageCharacter', true)
                ->etc());
        $this->post(route('head-breaker.head'), [
            'name' => 'Si Kocak',
            'head_image' => UploadedFile::fake()->image('head.png', 384, 384, 'png'),
        ])->assertRedirect(route('head-breaker.index'));
        $oldPath = DB::table('head_breaker_characters')->where('id', 1)->value('image_path');
        Storage::disk('local')->assertExists($oldPath);
        $this->actingAs($player)->get(route('head-breaker.character-image', ['character' => 1]))
            ->assertOk()
            ->assertHeader('X-Content-Type-Options', 'nosniff');
        $this->get(route('head-breaker.index'))
            ->assertInertia(fn (Assert $page) => $page
                ->where('selectedCharacterId', 1)
                ->where('headImageUrl', route('head-breaker.character-image', [
                    'character' => 1,
                    'v' => strtotime(DB::table('head_breaker_characters')->where('id', 1)->value('updated_at')),
                ]))
                ->where('characters.0.name', 'Si Kocak')
                ->has('characters', 1)
                ->etc());

        $this->actingAs($admin);
        $this->post(route('head-breaker.head'), [
            'name' => 'Kepala Kedua',
            'head_image' => UploadedFile::fake()->image('new-head.png', 384, 384, 'png'),
        ])->assertRedirect(route('head-breaker.index'));
        $newPath = DB::table('head_breaker_characters')->where('id', 2)->value('image_path');

        $this->assertDatabaseCount('head_breaker_characters', 2);
        $this->assertNotSame($oldPath, $newPath);
        Storage::disk('local')->assertExists($oldPath);
        Storage::disk('local')->assertExists($newPath);
        $this->assertDatabaseHas('head_breaker_players', [
            'user_id' => $admin->id,
            'character_id' => 2,
        ]);

        $this->actingAs($player)->post(route('head-breaker.character.select'), [
            'character_id' => 999,
        ])->assertSessionHasErrors('character_id');
        $this->post(route('head-breaker.character.select'), [
            'character_id' => 2,
        ])->assertRedirect(route('head-breaker.index'));
        $this->assertDatabaseHas('head_breaker_players', [
            'user_id' => $player->id,
            'character_id' => 2,
        ]);
        $this->post(route('head-breaker.character.accessories'), [
            'accessories' => [
                ['type' => 'crown', 'x' => 50, 'y' => 20, 'color' => '#f4b942', 'scale' => 125, 'rotation' => 10],
            ],
        ])->assertRedirect(route('head-breaker.index'));
        $this->get(route('head-breaker.index'))
            ->assertInertia(fn (Assert $page) => $page
                ->where('selectedCharacterId', 2)
                ->where('headImageUrl', route('head-breaker.character-image', [
                    'character' => 2,
                    'v' => strtotime(DB::table('head_breaker_characters')->where('id', 2)->value('updated_at')),
                ]))
                ->where('accessories.0.type', 'crown')
                ->where('accessories.0.scale', 125)
                ->etc());
        $this->post(route('head-breaker.score'), ['score' => 100])
            ->assertRedirect(route('head-breaker.index'));
        $this->actingAs($viewer)
            ->getJson(route('head-breaker.leaderboard'))
            ->assertOk()
            ->assertJsonPath('leaderboard.0.headImageUrl', route('head-breaker.character-image', [
                'character' => 2,
                'v' => strtotime(DB::table('head_breaker_characters')->where('id', 2)->value('updated_at')),
            ]))
            ->assertJsonPath('leaderboard.0.accessories.0.type', 'crown')
            ->assertJsonPath('leaderboard.0.accessories.0.scale', 125);
        $this->assertDatabaseHas('head_breaker_players', [
            'user_id' => $player->id,
            'character_id' => 2,
            'best_score' => 100,
        ]);
    }

    public function test_players_can_save_colored_positioned_accessories_for_their_character(): void
    {
        $player = User::factory()->create([
            'role' => 'peserta',
            'is_approved' => true,
        ]);
        $accessories = [
            ['type' => 'flower', 'x' => 76, 'y' => 28, 'color' => '#ef476f', 'scale' => 150, 'rotation' => 45],
            ['type' => 'glasses', 'x' => 50, 'y' => 48, 'color' => '#293241', 'scale' => 100, 'rotation' => 0],
            ['type' => 'mustache', 'x' => 50, 'y' => 68, 'color' => '#5b3928', 'scale' => 100, 'rotation' => 0],
            ['type' => 'crown', 'x' => 50, 'y' => 20, 'color' => '#f4b942', 'scale' => 100, 'rotation' => 0],
        ];

        $this->actingAs($player)
            ->post(route('head-breaker.character.accessories'), [
                'accessories' => $accessories,
            ])
            ->assertRedirect(route('head-breaker.index'));

        $storedAccessories = json_decode(
            DB::table('head_breaker_players')
                ->where('user_id', $player->id)
                ->value('accessories'),
            true,
            512,
            JSON_THROW_ON_ERROR,
        );
        $this->assertSame($accessories, $storedAccessories);

        $this->get(route('head-breaker.index'))
            ->assertInertia(fn (Assert $page) => $page
                ->has('accessories', 4)
                ->where('accessories.0.type', 'flower')
                ->where('accessories.0.color', '#ef476f'));

        $this->post(route('head-breaker.score'), ['score' => 100])
            ->assertRedirect(route('head-breaker.index'));
        $this->getJson(route('head-breaker.leaderboard'))
            ->assertOk()
            ->assertJsonPath('leaderboard.0.accessories.0.type', 'flower')
            ->assertJsonPath('leaderboard.0.accessories.0.color', '#ef476f')
            ->assertJsonPath('leaderboard.0.accessories.0.scale', 150)
            ->assertJsonPath('leaderboard.0.accessories.0.rotation', 45);

        $this->post(route('head-breaker.character.accessories'), [
            'accessories' => [
                ['type' => 'flower', 'x' => 99, 'y' => 28, 'color' => '#ef476f', 'scale' => 100, 'rotation' => 0],
            ],
        ])->assertSessionHasErrors('accessories.0.x');

        $this->post(route('head-breaker.character.accessories'), [
            'accessories' => [
                ['type' => 'flower', 'x' => 76, 'y' => 28, 'color' => 'red', 'scale' => 100, 'rotation' => 0],
            ],
        ])->assertSessionHasErrors('accessories.0.color');

        $this->post(route('head-breaker.character.accessories'), [
            'accessories' => [
                ['type' => 'flower', 'x' => 76, 'y' => 28, 'color' => '#ef476f', 'scale' => 201, 'rotation' => 0],
            ],
        ])->assertSessionHasErrors('accessories.0.scale');

        $this->post(route('head-breaker.character.accessories'), [
            'accessories' => [
                ['type' => 'flower', 'x' => 76, 'y' => 28, 'color' => '#ef476f', 'scale' => 100, 'rotation' => 181],
            ],
        ])->assertSessionHasErrors('accessories.0.rotation');
    }

    public function test_existing_accessories_default_to_normal_size_and_rotation(): void
    {
        $player = User::factory()->create([
            'role' => 'peserta',
            'is_approved' => true,
        ]);
        DB::table('head_breaker_players')->insert([
            'user_id' => $player->id,
            'best_score' => 0,
            'accessories' => json_encode([
                ['type' => 'flower', 'x' => 76, 'y' => 28, 'color' => '#ef476f'],
            ], JSON_THROW_ON_ERROR),
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        $this->actingAs($player)
            ->get(route('head-breaker.index'))
            ->assertInertia(fn (Assert $page) => $page
                ->where('accessories.0.scale', 100)
                ->where('accessories.0.rotation', 0));
    }

    public function test_admin_can_add_custom_accessories_for_participants_to_use(): void
    {
        $admin = User::factory()->create([
            'role' => 'admin',
            'is_approved' => true,
        ]);
        $player = User::factory()->create([
            'role' => 'peserta',
            'is_approved' => true,
        ]);

        $this->actingAs($admin)
            ->post(route('admin.head-breaker.accessories.store'), [
                'name' => 'Kupu-kupu',
                'image' => UploadedFile::fake()->image('butterfly.png', 128, 128, 'png'),
            ])
            ->assertRedirect(route('head-breaker.index'));

        $accessory = DB::table('head_breaker_accessory_options')->firstOrFail();
        $this->assertSame('Kupu-kupu', $accessory->name);
        Storage::disk('local')->assertExists($accessory->image_path);

        $this->actingAs($player)
            ->get(route('head-breaker.index'))
            ->assertInertia(fn (Assert $page) => $page
                ->where('customAccessories.0.name', 'Kupu-kupu')
                ->where('customAccessories.0.imageUrl', route('head-breaker.accessory-image', [
                    'accessory' => $accessory->id,
                    'v' => strtotime($accessory->updated_at),
                ])));

        $this->get(route('head-breaker.accessory-image', [
            'accessory' => $accessory->id,
        ]))
            ->assertOk()
            ->assertHeader('X-Content-Type-Options', 'nosniff');

        $this->post(route('head-breaker.character.accessories'), [
            'accessories' => [[
                'type' => 'custom-'.$accessory->id,
                'x' => 50,
                'y' => 50,
                'color' => '#ffffff',
                'scale' => 125,
                'rotation' => -30,
            ]],
        ])->assertRedirect(route('head-breaker.index'));

        $this->get(route('head-breaker.index'))
            ->assertInertia(fn (Assert $page) => $page
                ->where('accessories.0.label', 'Kupu-kupu')
                ->where('accessories.0.imageUrl', route('head-breaker.accessory-image', [
                    'accessory' => $accessory->id,
                    'v' => strtotime($accessory->updated_at),
                ]))
                ->where('accessories.0.scale', 125)
                ->where('accessories.0.rotation', -30));

        $this->post(route('head-breaker.score'), ['score' => 100])
            ->assertRedirect(route('head-breaker.index'));
        $this->getJson(route('head-breaker.leaderboard'))
            ->assertOk()
            ->assertJsonPath('leaderboard.0.accessories.0.label', 'Kupu-kupu')
            ->assertJsonPath('leaderboard.0.accessories.0.rotation', -30);

        $this->post(route('head-breaker.character.accessories'), [
            'accessories' => [[
                'type' => 'custom-999',
                'x' => 50,
                'y' => 50,
                'color' => '#ffffff',
                'scale' => 100,
                'rotation' => 0,
            ]],
        ])->assertSessionHasErrors('accessories.0.type');

        $this->post(route('admin.head-breaker.accessories.store'), [
            'name' => 'Tidak boleh',
            'image' => UploadedFile::fake()->image('forbidden.png', 128, 128, 'png'),
        ])->assertForbidden();
        $this->assertDatabaseCount('head_breaker_accessory_options', 1);
    }

    public function test_only_admin_can_delete_named_characters_and_deletion_clears_player_choices(): void
    {
        $admin = User::factory()->create([
            'role' => 'admin',
            'is_approved' => true,
        ]);
        $player = User::factory()->create([
            'role' => 'peserta',
            'is_approved' => true,
        ]);

        $this->actingAs($admin)->post(route('head-breaker.head'), [
            'name' => 'Kepala Ceria',
            'head_image' => UploadedFile::fake()->image('happy-head.png', 384, 384, 'png'),
        ])->assertRedirect(route('head-breaker.index'));

        $character = DB::table('head_breaker_characters')->first(['id', 'image_path']);
        $this->actingAs($player)->post(route('head-breaker.character.select'), [
            'character_id' => $character->id,
        ])->assertRedirect(route('head-breaker.index'));

        $this->delete(route('head-breaker.character.destroy', $character->id))
            ->assertForbidden();
        $this->assertDatabaseHas('head_breaker_characters', [
            'id' => $character->id,
            'name' => 'Kepala Ceria',
        ]);

        $this->actingAs($admin)
            ->delete(route('head-breaker.character.destroy', $character->id))
            ->assertRedirect(route('head-breaker.index'));

        $this->assertDatabaseMissing('head_breaker_characters', [
            'id' => $character->id,
        ]);
        $this->assertDatabaseHas('head_breaker_players', [
            'user_id' => $player->id,
            'character_id' => null,
        ]);
        Storage::disk('local')->assertMissing($character->image_path);

        $this->actingAs($player)->get(route('head-breaker.index'))
            ->assertInertia(fn (Assert $page) => $page
                ->where('headImageUrl', null)
                ->where('selectedCharacterId', null)
                ->has('characters', 0)
                ->etc());
    }

    public function test_head_image_upload_rejects_uncropped_or_invalid_images(): void
    {
        $player = User::factory()->create([
            'role' => 'admin',
            'is_approved' => true,
        ]);
        $this->actingAs($player);

        $this->post(route('head-breaker.head'), [
            'head_image' => UploadedFile::fake()->image('unnamed.png', 384, 384, 'png'),
        ])->assertSessionHasErrors('name');
        $this->post(route('head-breaker.head'), [
            'head_image' => UploadedFile::fake()->image('rectangle.png', 500, 384, 'png'),
        ])->assertSessionHasErrors('head_image');
        $this->post(route('head-breaker.head'), [
            'head_image' => UploadedFile::fake()->createWithContent('not-image.png', 'not an image'),
        ])->assertSessionHasErrors('head_image');
        $this->assertDatabaseCount('head_breaker_players', 0);
    }

    public function test_score_validation_rejects_negative_and_unreasonably_large_values(): void
    {
        $player = User::factory()->create([
            'role' => 'peserta',
            'is_approved' => true,
        ]);
        $this->actingAs($player);

        $this->post(route('head-breaker.score'), ['score' => -1])
            ->assertSessionHasErrors('score');
        $this->post(route('head-breaker.score'), ['score' => 1_000_001])
            ->assertSessionHasErrors('score');
        $this->assertDatabaseCount('head_breaker_players', 0);
    }
}
