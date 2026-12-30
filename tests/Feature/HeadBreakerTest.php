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
            ->assertJsonPath('leaderboard.0.score', 240)
            ->assertJsonCount(2, 'leaderboard')
            ->assertJsonMissing(['name' => $admin->name])
            ->assertJsonPath('headImageUrl', null);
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
        $this->get(route('head-breaker.index'))
            ->assertInertia(fn (Assert $page) => $page
                ->where('selectedCharacterId', 2)
                ->where('headImageUrl', route('head-breaker.character-image', [
                    'character' => 2,
                    'v' => strtotime(DB::table('head_breaker_characters')->where('id', 2)->value('updated_at')),
                ]))
                ->etc());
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
