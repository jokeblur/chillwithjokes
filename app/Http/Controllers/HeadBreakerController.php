<?php

namespace App\Http\Controllers;

use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;
use RuntimeException;
use Symfony\Component\HttpFoundation\StreamedResponse;
use Throwable;

class HeadBreakerController extends Controller
{
    private const MAX_CHARACTER_ID = 255;

    private const MAX_REWARD_WINNERS = 3;

    private const RESCUE_QUESTION_SECONDS = 10;

    private const RESCUE_SCORE_PENALTY = 50;

    private const LEADERBOARD_PAGE_SIZE = 10;

    public function index(Request $request): Response
    {
        $user = $this->user($request);
        $player = DB::table('head_breaker_players')->where('user_id', $user->id)->first();
        $characters = $this->characters();
        $selectedCharacter = $this->selectedCharacter(
            $characters,
            $player?->character_id === null ? null : (int) $player->character_id,
        );
        $customAccessories = $this->customAccessoryOptions();
        $customAccessoryLookup = $this->customAccessoryLookup($customAccessories);
        $leaderboardPageCount = $this->leaderboardPageCount();
        $rewardClaim = DB::table('head_breaker_reward_claims')
            ->where('user_id', $user->id)
            ->first(['reward_slot', 'reward', 'fulfilled_at']);

        return Inertia::render('head-breaker', [
            'bestScore' => (int) ($player->best_score ?? 0),
            'characters' => $characters,
            'headImageUrl' => $selectedCharacter['imageUrl'] ?? null,
            'accessories' => $this->decodeAccessories(
                is_string($player->accessories ?? null) ? $player->accessories : null,
                $customAccessoryLookup,
            ),
            'customAccessories' => $customAccessories,
            'leaderboard' => $this->leaderboard($customAccessoryLookup, 1),
            'leaderboardPage' => 1,
            'leaderboardPageCount' => $leaderboardPageCount,
            'canManageCharacter' => $user->can('manage-trip'),
            'cheatEnabled' => $this->cheatEnabled(),
            'selectedCharacterId' => $selectedCharacter['id'] ?? null,
            'rewardOptions' => $this->rewardOptions(),
            'rewardClaim' => $rewardClaim === null ? null : [
                'slot' => $rewardClaim->reward_slot === null ? null : (int) $rewardClaim->reward_slot,
                'reward' => (string) $rewardClaim->reward,
                'fulfilledAt' => $rewardClaim->fulfilled_at,
            ],
            'rewardClaims' => $user->can('manage-trip') ? $this->rewardClaims() : [],
            'rescueQuestions' => $user->can('manage-trip') ? $this->rescueQuestions() : [],
        ]);
    }

    public function storeRescueQuestion(Request $request): RedirectResponse
    {
        Gate::authorize('manage-trip');
        $data = $request->validate([
            'question' => ['required', 'string', 'max:255', 'regex:/[^\s\p{Z}]/u'],
            'answer' => ['required', 'string', 'max:200', 'regex:/[^\s\p{Z}]/u'],
        ]);

        DB::table('head_breaker_rescue_questions')->insert([
            'question' => trim($data['question']),
            'answer_hash' => Hash::make($this->normalizeRescueAnswer($data['answer'])),
            'is_active' => true,
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        return to_route('head-breaker.index')->with('status', 'Pertanyaan tantangan berhasil ditambahkan.');
    }

    public function updateRescueQuestion(Request $request, int $question): RedirectResponse
    {
        Gate::authorize('manage-trip');
        $isActive = $request->validate([
            'is_active' => ['required', 'boolean'],
        ])['is_active'];

        $updated = DB::table('head_breaker_rescue_questions')
            ->where('id', $question)
            ->update([
                'is_active' => $isActive,
                'updated_at' => now(),
            ]);
        abort_unless($updated > 0 || DB::table('head_breaker_rescue_questions')->where('id', $question)->exists(), 404);

        return to_route('head-breaker.index')->with('status', 'Status pertanyaan berhasil diperbarui.');
    }

    public function rescueQuestion(Request $request): JsonResponse
    {
        $request->validate([
            'level' => ['required', 'integer', 'in:2'],
        ]);
        $user = $this->user($request);
        abort_unless(in_array($user->role, ['peserta', 'admin'], true), 403);

        $attempt = DB::transaction(function () use ($user): ?array {
            DB::table('users')->where('id', $user->id)->lockForUpdate()->first();
            $now = now();
            $nowMilliseconds = $now->getTimestamp() * 1000 + (int) $now->format('v');
            $pending = DB::table('head_breaker_rescue_attempts as attempts')
                ->join('head_breaker_rescue_questions as questions', 'questions.id', '=', 'attempts.question_id')
                ->where('attempts.user_id', $user->id)
                ->whereNull('attempts.answered_at')
                ->where('attempts.expires_at', '>', $nowMilliseconds)
                ->orderByDesc('attempts.id')
                ->first([
                    'attempts.id',
                    'attempts.expires_at',
                    'questions.question',
                ]);

            if ($pending !== null) {
                return [
                    'id' => (int) $pending->id,
                    'question' => $pending->question,
                    'expiresAt' => (int) $pending->expires_at,
                    'serverTime' => $nowMilliseconds,
                ];
            }

            DB::table('head_breaker_rescue_attempts')
                ->where('user_id', $user->id)
                ->whereNull('answered_at')
                ->where('expires_at', '<=', $nowMilliseconds)
                ->update([
                    'answered_at' => $now,
                    'is_correct' => false,
                    'updated_at' => $now,
                ]);

            $question = DB::table('head_breaker_rescue_questions')
                ->where('is_active', true)
                ->inRandomOrder()
                ->first(['id', 'question']);
            if ($question === null) {
                return null;
            }

            $expiresAt = $nowMilliseconds + self::RESCUE_QUESTION_SECONDS * 1000;
            $attemptId = DB::table('head_breaker_rescue_attempts')->insertGetId([
                'user_id' => $user->id,
                'question_id' => $question->id,
                'expires_at' => $expiresAt,
                'created_at' => $now,
                'updated_at' => $now,
            ]);

            return [
                'id' => $attemptId,
                'question' => $question->question,
                'expiresAt' => $expiresAt,
                'serverTime' => $nowMilliseconds,
            ];
        });

        if ($attempt === null) {
            return response()->json([
                'message' => 'Belum ada pertanyaan tantangan yang aktif.',
            ], 422)->header('Cache-Control', 'no-store');
        }

        return response()->json($attempt)->header('Cache-Control', 'no-store');
    }

    public function answerRescueQuestion(Request $request): JsonResponse
    {
        $data = $request->validate([
            'attempt_id' => ['required', 'integer'],
            'answer' => ['required', 'string', 'max:200', 'regex:/[^\s\p{Z}]/u'],
        ]);
        $user = $this->user($request);
        abort_unless(in_array($user->role, ['peserta', 'admin'], true), 403);

        $result = DB::transaction(function () use ($data, $user): array {
            $attempt = DB::table('head_breaker_rescue_attempts as attempts')
                ->join('head_breaker_rescue_questions as questions', 'questions.id', '=', 'attempts.question_id')
                ->where('attempts.id', $data['attempt_id'])
                ->where('attempts.user_id', $user->id)
                ->lockForUpdate()
                ->first([
                    'attempts.id',
                    'attempts.expires_at',
                    'attempts.answered_at',
                    'questions.answer_hash',
                ]);
            if ($attempt === null) {
                abort(404);
            }

            if ($attempt->answered_at !== null) {
                return ['correct' => false, 'expired' => false];
            }

            $now = now();
            $nowMilliseconds = $now->getTimestamp() * 1000 + (int) $now->format('v');
            $expired = $nowMilliseconds >= (int) $attempt->expires_at;
            $correct = ! $expired && Hash::check(
                $this->normalizeRescueAnswer($data['answer']),
                $attempt->answer_hash,
            );

            DB::table('head_breaker_rescue_attempts')
                ->where('id', $attempt->id)
                ->whereNull('answered_at')
                ->update([
                    'answered_at' => $now,
                    'is_correct' => $correct,
                    'updated_at' => $now,
                ]);

            return [
                'correct' => $correct,
                'expired' => $expired,
                ...($correct ? ['scorePenalty' => self::RESCUE_SCORE_PENALTY] : []),
            ];
        });

        return response()->json($result)->header('Cache-Control', 'no-store');
    }

    public function saveScore(Request $request): RedirectResponse
    {
        $score = $request->validate([
            'score' => ['required', 'integer', 'min:0', 'max:1000000'],
        ])['score'];
        $user = $this->user($request);
        $now = now();

        DB::table('head_breaker_players')->insertOrIgnore([
            'user_id' => $user->id,
            'best_score' => 0,
            'created_at' => $now,
            'updated_at' => $now,
        ]);
        DB::table('head_breaker_players')
            ->where('user_id', $user->id)
            ->where('best_score', '<', $score)
            ->update(['best_score' => $score, 'updated_at' => $now]);

        return to_route('head-breaker.index');
    }

    public function recordLevelThreeReached(Request $request): JsonResponse
    {
        $user = $this->user($request);
        abort_unless($user->role === 'peserta', 403);
        $this->markLevelReached($user, 3);

        return response()->json(['recorded' => true])
            ->header('Cache-Control', 'no-store');
    }

    public function recordLevelReached(Request $request): JsonResponse
    {
        $data = $request->validate([
            'level' => ['required', 'integer', 'between:1,3'],
        ]);
        $user = $this->user($request);
        abort_unless($user->role === 'peserta', 403);
        $this->markLevelReached($user, (int) $data['level']);

        return response()->json(['recorded' => true])
            ->header('Cache-Control', 'no-store');
    }

    public function completeGame(Request $request): JsonResponse
    {
        $user = $this->user($request);
        abort_unless($user->role === 'peserta', 403);
        $this->markLevelReached($user, 3);

        $completion = DB::transaction(function () use ($user): array {
            $lock = DB::table('head_breaker_reward_options')
                ->where('slot', 1)
                ->lockForUpdate()
                ->first();
            if ($lock === null) {
                throw new RuntimeException('Opsi hadiah Head Breaker belum tersedia.');
            }

            $existing = DB::table('head_breaker_game_completions')
                ->where('user_id', $user->id)
                ->first(['winner_position']);
            if ($existing !== null) {
                $position = $existing->winner_position === null
                    ? null
                    : (int) $existing->winner_position;

                return [
                    'eligible' => $position !== null,
                    'winnerPosition' => $position,
                ];
            }

            $winnerCount = DB::table('head_breaker_game_completions')
                ->whereNotNull('winner_position')
                ->count();
            $position = $winnerCount < self::MAX_REWARD_WINNERS
                ? $winnerCount + 1
                : null;

            DB::table('head_breaker_game_completions')->insert([
                'user_id' => $user->id,
                'winner_position' => $position,
                'completed_at' => now(),
            ]);

            return [
                'eligible' => $position !== null,
                'winnerPosition' => $position,
            ];
        });

        return response()->json($completion)
            ->header('Cache-Control', 'no-store');
    }

    public function claimReward(Request $request): RedirectResponse
    {
        $slot = $request->validate([
            'reward_slot' => ['required', 'integer', Rule::exists('head_breaker_reward_options', 'slot')],
        ])['reward_slot'];
        $user = $this->user($request);
        abort_unless($user->role === 'peserta', 403);
        $now = now();
        DB::transaction(function () use ($slot, $user, $now): void {
            $completion = DB::table('head_breaker_game_completions')
                ->where('user_id', $user->id)
                ->whereNotNull('winner_position')
                ->exists();
            if (! $completion) {
                throw ValidationException::withMessages([
                    'reward_slot' => 'Hadiah hanya untuk tiga peserta pertama yang menyelesaikan semua level.',
                ]);
            }

            $option = DB::table('head_breaker_reward_options')
                ->where('slot', $slot)
                ->lockForUpdate()
                ->first();
            abort_unless($option !== null, 404);

            $inserted = DB::table('head_breaker_reward_claims')->insertOrIgnore([
                'user_id' => $user->id,
                'reward_slot' => $slot,
                'reward' => $option->name,
                'created_at' => $now,
                'updated_at' => $now,
            ]);

            if ($inserted === 0) {
                throw ValidationException::withMessages([
                    'reward_slot' => 'Kamu sudah memilih hadiah.',
                ]);
            }
        });

        return to_route('head-breaker.index');
    }

    public function updateRewardOption(Request $request, int $slot): RedirectResponse
    {
        Gate::authorize('manage-trip');
        $option = DB::table('head_breaker_reward_options')
            ->where('slot', $slot)
            ->first(['image_path']);
        abort_unless($option !== null, 404);

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:60'],
            'image' => ['nullable', 'image', 'mimes:jpg,jpeg,png,webp', 'max:5120'],
        ]);
        $name = trim($validated['name']);
        if ($name === '') {
            throw ValidationException::withMessages([
                'name' => 'Nama hadiah wajib diisi.',
            ]);
        }

        $image = $request->file('image');
        $newPath = $image?->store('head-breaker/rewards', 'local');
        if ($image !== null && $newPath === false) {
            throw new RuntimeException('Foto hadiah gagal disimpan. Periksa penyimpanan server.');
        }

        try {
            DB::table('head_breaker_reward_options')
                ->where('slot', $slot)
                ->update([
                    'name' => $name,
                    'image_path' => is_string($newPath) ? $newPath : $option->image_path,
                    'updated_at' => now(),
                ]);
        } catch (Throwable $exception) {
            if (is_string($newPath) && ! Storage::disk('local')->delete($newPath)) {
                Log::error('Foto hadiah Head Breaker gagal dibersihkan setelah pembaruan database gagal.', [
                    'exception_type' => $exception::class,
                ]);
            }

            throw $exception;
        }

        if (
            is_string($newPath) &&
            is_string($option->image_path) &&
            Storage::disk('local')->exists($option->image_path) &&
            ! Storage::disk('local')->delete($option->image_path)
        ) {
            Log::error('Foto hadiah Head Breaker lama gagal dihapus dari penyimpanan.', [
                'reward_slot' => $slot,
            ]);
        }

        return to_route('head-breaker.index')->with('status', 'Hadiah berhasil diperbarui.');
    }

    public function updateCheatSetting(Request $request): RedirectResponse
    {
        Gate::authorize('manage-trip');
        $data = $request->validate([
            'enabled' => ['required', 'boolean'],
        ]);
        abort_unless(
            DB::table('head_breaker_settings')->where('id', 1)->exists(),
            500,
            'Pengaturan cheat Kapalo Batu belum tersedia.',
        );

        DB::table('head_breaker_settings')
            ->where('id', 1)
            ->update([
                'cheat_enabled' => (bool) $data['enabled'],
                'updated_at' => now(),
            ]);

        return to_route('head-breaker.index')
            ->with('status', $data['enabled'] ? 'Cheat game diaktifkan.' : 'Cheat game dinonaktifkan.');
    }

    public function rewardImage(int $slot): StreamedResponse
    {
        $path = DB::table('head_breaker_reward_options')
            ->where('slot', $slot)
            ->value('image_path');
        abort_unless(is_string($path) && Storage::disk('local')->exists($path), 404);

        return Storage::disk('local')->response($path, null, [
            'X-Content-Type-Options' => 'nosniff',
            'Cache-Control' => 'private, no-store',
        ]);
    }

    public function fulfillReward(int $claim): RedirectResponse
    {
        Gate::authorize('manage-trip');
        $exists = DB::table('head_breaker_reward_claims')->where('id', $claim)->exists();
        abort_unless($exists, 404);

        DB::table('head_breaker_reward_claims')
            ->where('id', $claim)
            ->whereNull('fulfilled_at')
            ->update(['fulfilled_at' => now(), 'updated_at' => now()]);

        return to_route('head-breaker.index');
    }

    public function leaderboardData(Request $request): JsonResponse
    {
        $data = $request->validate([
            'page' => ['sometimes', 'integer', 'min:1'],
        ]);
        $user = $this->user($request);
        $player = DB::table('head_breaker_players')
            ->where('user_id', $user->id)
            ->first(['character_id', 'accessories']);
        $characters = $this->characters();
        $selectedCharacter = $this->selectedCharacter(
            $characters,
            $player?->character_id === null ? null : (int) $player->character_id,
        );
        $customAccessories = $this->customAccessoryOptions();
        $customAccessoryLookup = $this->customAccessoryLookup($customAccessories);
        $pageCount = $this->leaderboardPageCount();
        $page = min((int) ($data['page'] ?? 1), $pageCount);

        return response()->json([
            'characters' => $characters,
            'leaderboard' => $this->leaderboard($customAccessoryLookup, $page),
            'leaderboardPage' => $page,
            'leaderboardPageCount' => $pageCount,
            'cheatEnabled' => $this->cheatEnabled(),
            'headImageUrl' => $selectedCharacter['imageUrl'] ?? null,
            'selectedCharacterId' => $selectedCharacter['id'] ?? null,
            'accessories' => $this->decodeAccessories(
                is_string($player->accessories ?? null) ? $player->accessories : null,
                $customAccessoryLookup,
            ),
            'customAccessories' => $customAccessories,
        ])
            ->header('Cache-Control', 'no-store');
    }

    public function saveAccessories(Request $request): RedirectResponse
    {
        $validAccessoryTypes = array_merge(
            ['flower', 'glasses', 'mustache', 'crown'],
            DB::table('head_breaker_accessory_options')
                ->orderBy('id')
                ->pluck('id')
                ->map(fn ($id): string => 'custom-'.(int) $id)
                ->all(),
        );
        $data = $request->validate([
            'accessories' => ['present', 'array', 'max:4'],
            'accessories.*' => ['required', 'array:type,x,y,color,scale,rotation'],
            'accessories.*.type' => [
                'required',
                'string',
                'distinct:strict',
                Rule::in($validAccessoryTypes),
            ],
            'accessories.*.x' => ['required', 'numeric', 'min:13', 'max:87'],
            'accessories.*.y' => ['required', 'numeric', 'min:13', 'max:87'],
            'accessories.*.color' => ['required', 'string', 'regex:/^#[0-9A-Fa-f]{6}$/'],
            'accessories.*.scale' => ['required', 'numeric', 'min:50', 'max:200'],
            'accessories.*.rotation' => ['required', 'numeric', 'min:-180', 'max:180'],
        ]);
        $user = $this->user($request);
        $now = now();

        DB::table('head_breaker_players')->insertOrIgnore([
            'user_id' => $user->id,
            'best_score' => 0,
            'created_at' => $now,
            'updated_at' => $now,
        ]);
        DB::table('head_breaker_players')->where('user_id', $user->id)->update([
            'accessories' => json_encode($data['accessories'], JSON_THROW_ON_ERROR),
            'updated_at' => $now,
        ]);

        return to_route('head-breaker.index')->with('status', 'Aksesori karakter berhasil disimpan.');
    }

    public function storeAccessory(Request $request): RedirectResponse
    {
        Gate::authorize('manage-trip');
        $data = $request->validate([
            'name' => ['required', 'string', 'max:60', 'regex:/[^\s\p{Z}]/u'],
            'image' => [
                'required',
                'image',
                'mimes:png',
                'max:2048',
                'dimensions:min_width=32,min_height=32,max_width=512,max_height=512',
            ],
        ]);
        $path = $data['image']->store('head-breaker/accessories', 'local');
        if ($path === false) {
            throw new RuntimeException('Gambar aksesori gagal disimpan. Periksa penyimpanan server.');
        }

        try {
            DB::table('head_breaker_accessory_options')->insert([
                'name' => trim($data['name']),
                'image_path' => $path,
                'created_at' => now(),
                'updated_at' => now(),
            ]);
        } catch (Throwable $exception) {
            if (! Storage::disk('local')->delete($path)) {
                Log::error('Gambar aksesori gagal dibersihkan setelah penyimpanan database gagal.', [
                    'exception_type' => $exception::class,
                ]);
            }

            throw $exception;
        }

        return to_route('head-breaker.index')->with('status', 'Atribut karakter baru berhasil ditambahkan.');
    }

    public function saveHead(Request $request): RedirectResponse
    {
        Gate::authorize('manage-trip');
        $user = $this->user($request);
        $image = $request->validate([
            'name' => ['required', 'string', 'max:60'],
            'head_image' => [
                'required',
                'image',
                'mimes:png',
                'max:5120',
                'dimensions:width=384,height=384',
            ],
        ])['head_image'];
        $name = $request->string('name')->trim()->toString();
        $path = $image->store('head-breaker', 'local');
        if ($path === false) {
            throw new RuntimeException('Foto kepala gagal disimpan. Periksa penyimpanan server.');
        }

        $now = now();
        try {
            DB::transaction(function () use ($name, $now, $path, $user): void {
                $usedCharacterIds = DB::table('head_breaker_characters')
                    ->lockForUpdate()
                    ->pluck('id')
                    ->map(fn ($id): int => (int) $id)
                    ->all();
                $characterId = null;
                for ($candidate = 1; $candidate <= self::MAX_CHARACTER_ID; $candidate++) {
                    if (! in_array($candidate, $usedCharacterIds, true)) {
                        $characterId = $candidate;
                        break;
                    }
                }

                if ($characterId === null) {
                    throw ValidationException::withMessages([
                        'head_image' => 'Daftar karakter sudah mencapai batas.',
                    ]);
                }

                DB::table('head_breaker_characters')->insert([
                    'id' => $characterId,
                    'name' => $name,
                    'image_path' => $path,
                    'created_at' => $now,
                    'updated_at' => $now,
                ]);

                DB::table('head_breaker_players')->insertOrIgnore([
                    'user_id' => $user->id,
                    'best_score' => 0,
                    'created_at' => $now,
                    'updated_at' => $now,
                ]);
                DB::table('head_breaker_players')->where('user_id', $user->id)->update([
                    'character_id' => $characterId,
                    'updated_at' => $now,
                ]);
            });
        } catch (Throwable $exception) {
            if (! Storage::disk('local')->delete($path)) {
                Log::error('Foto Head Breaker gagal dibersihkan setelah penyimpanan database gagal.', [
                    'exception_type' => $exception::class,
                ]);
            }

            throw $exception;
        }

        return to_route('head-breaker.index')->with('status', 'Karakter baru berhasil ditambahkan.');
    }

    public function destroyCharacter(int $character): RedirectResponse
    {
        Gate::authorize('manage-trip');
        $record = DB::table('head_breaker_characters')
            ->where('id', $character)
            ->first(['image_path']);
        abort_unless($record && is_string($record->image_path), 404);

        DB::transaction(fn () => DB::table('head_breaker_characters')
            ->where('id', $character)
            ->delete());

        if (
            Storage::disk('local')->exists($record->image_path) &&
            ! Storage::disk('local')->delete($record->image_path)
        ) {
            Log::error('File karakter Head Breaker gagal dihapus dari penyimpanan.', [
                'character_id' => $character,
            ]);
        }

        return to_route('head-breaker.index')->with('status', 'Karakter berhasil dihapus.');
    }

    public function selectCharacter(Request $request): RedirectResponse
    {
        $characterId = $request->validate([
            'character_id' => [
                'required',
                'integer',
                'min:1',
                'max:'.self::MAX_CHARACTER_ID,
                'exists:head_breaker_characters,id',
            ],
        ])['character_id'];
        $user = $this->user($request);
        $now = now();

        DB::table('head_breaker_players')->insertOrIgnore([
            'user_id' => $user->id,
            'best_score' => 0,
            'created_at' => $now,
            'updated_at' => $now,
        ]);
        DB::table('head_breaker_players')->where('user_id', $user->id)->update([
            'character_id' => $characterId,
            'updated_at' => $now,
        ]);

        return to_route('head-breaker.index')->with('status', 'Karakter bola berhasil diganti.');
    }

    public function image(int $character): StreamedResponse
    {
        $path = DB::table('head_breaker_characters')
            ->where('id', $character)
            ->value('image_path');
        abort_unless(is_string($path) && Storage::disk('local')->exists($path), 404);

        return Storage::disk('local')->response($path, null, [
            'X-Content-Type-Options' => 'nosniff',
            'Cache-Control' => 'private, no-store',
        ]);
    }

    public function accessoryImage(int $accessory): StreamedResponse
    {
        $path = DB::table('head_breaker_accessory_options')
            ->where('id', $accessory)
            ->value('image_path');
        abort_unless(is_string($path) && Storage::disk('local')->exists($path), 404);

        return Storage::disk('local')->response($path, null, [
            'X-Content-Type-Options' => 'nosniff',
            'Cache-Control' => 'private, no-store',
        ]);
    }

    /**
     * @param  array<int, array{id: int, name: string, imageUrl: string}>  $customAccessoryLookup
     * @return list<array{rank: int, playerKey: string, name: string, score: int, highestLevel: int|null, badgeStars: int, badgeName: string, headImageUrl: string|null, accessories: list<array{type: string, label: string, imageUrl: string|null, x: int|float, y: int|float, color: string, scale: int|float, rotation: int|float}>}>
     */
    private function leaderboard(array $customAccessoryLookup, int $page): array
    {
        $defaultCharacter = DB::table('head_breaker_characters')
            ->orderBy('id')
            ->first(['id', 'updated_at']);

        $leaderboard = DB::table('head_breaker_players as players')
            ->join('users', 'users.id', '=', 'players.user_id')
            ->leftJoin('head_breaker_characters as characters', 'characters.id', '=', 'players.character_id')
            ->leftJoin('head_breaker_game_completions as completions', 'completions.user_id', '=', 'players.user_id')
            ->where('players.best_score', '>', 0)
            ->where('users.is_approved', true)
            ->where('users.is_active', true)
            ->where('users.role', 'peserta')
            ->whereNull('users.deleted_at')
            ->orderByDesc('players.best_score')
            ->orderBy('users.name')
            ->orderBy('users.id')
            ->forPage($page, self::LEADERBOARD_PAGE_SIZE)
            ->get([
                'users.id as user_id',
                'users.name',
                'players.best_score',
                'players.highest_level',
                'players.highest_level_recorded',
                'players.character_id',
                'players.accessories',
                'players.reached_level_three_at',
                'players.ranked_first_at',
                'characters.updated_at as character_updated_at',
                'completions.id as completed_level_three_id',
            ])
            ->values()
            ->map(function (object $player, int $index) use ($defaultCharacter, $customAccessoryLookup, $page): array {
                $characterId = $player->character_id ?? $defaultCharacter?->id;
                $updatedAt = $player->character_updated_at ?? $defaultCharacter?->updated_at;
                $rank = (($page - 1) * self::LEADERBOARD_PAGE_SIZE) + $index + 1;
                $hasEverRankedFirst = $rank === 1 || $player->ranked_first_at !== null;
                if ($rank === 1 && $player->ranked_first_at === null) {
                    DB::table('head_breaker_players')
                        ->where('user_id', $player->user_id)
                        ->whereNull('ranked_first_at')
                        ->update([
                            'ranked_first_at' => now(),
                            'updated_at' => now(),
                        ]);
                }
                $badge = $this->leaderboardBadge(
                    (int) $player->best_score,
                    $hasEverRankedFirst,
                    $player->completed_level_three_id !== null,
                );
                $highestLevel = $player->completed_level_three_id !== null
                    ? 3
                    : ((bool) $player->highest_level_recorded
                        ? (int) $player->highest_level
                        : null);

                return [
                    'rank' => $rank,
                    'playerKey' => hash_hmac(
                        'sha256',
                        (string) $player->user_id,
                        (string) config('app.key'),
                    ),
                    'name' => (string) $player->name,
                    'score' => (int) $player->best_score,
                    'highestLevel' => $highestLevel,
                    'badgeStars' => $badge['stars'],
                    'badgeName' => $badge['name'],
                    'headImageUrl' => $characterId === null
                        ? null
                        : $this->characterImageUrl((int) $characterId, $updatedAt),
                    'accessories' => $this->decodeAccessories(
                        is_string($player->accessories) ? $player->accessories : null,
                        $customAccessoryLookup,
                    ),
                ];
            })
            ->all();

        return array_values($leaderboard);
    }

    private function leaderboardPageCount(): int
    {
        $count = DB::table('head_breaker_players as players')
            ->join('users', 'users.id', '=', 'players.user_id')
            ->where('players.best_score', '>', 0)
            ->where('users.is_approved', true)
            ->where('users.is_active', true)
            ->where('users.role', 'peserta')
            ->whereNull('users.deleted_at')
            ->count();

        return max(1, (int) ceil($count / self::LEADERBOARD_PAGE_SIZE));
    }

    /**
     * @return array{stars: int, name: string}
     */
    private function leaderboardBadge(
        int $score,
        bool $hasEverRankedFirst,
        bool $completedLevelThree,
    ): array {
        if ($completedLevelThree) {
            return ['stars' => 5, 'name' => 'IMMORTAL PLAYER'];
        }
        if ($score < 500) {
            return ['stars' => 1, 'name' => 'NUBIEEE'];
        }
        if ($score < 1400) {
            return ['stars' => 2, 'name' => 'CUPU'];
        }
        if ($hasEverRankedFirst) {
            return ['stars' => 4, 'name' => 'LEGEND'];
        }
        if ($score > 1400) {
            return ['stars' => 3, 'name' => 'PRO PLAYER'];
        }

        return ['stars' => 2, 'name' => 'CUPU'];
    }

    /**
     * @param  array<int, array{id: int, name: string, imageUrl: string}>  $customAccessoryLookup
     * @return list<array{type: string, label: string, imageUrl: string|null, x: int|float, y: int|float, color: string, scale: int|float, rotation: int|float}>
     */
    private function decodeAccessories(?string $json, array $customAccessoryLookup = []): array
    {
        if ($json === null || $json === '') {
            return [];
        }

        $accessories = json_decode($json, true, 512, JSON_THROW_ON_ERROR);

        if (! is_array($accessories)) {
            throw new \UnexpectedValueException('Data aksesori karakter tidak valid.');
        }

        $validAccessories = [];
        $builtInLabels = [
            'flower' => 'Bunga',
            'glasses' => 'Kacamata',
            'mustache' => 'Kumis',
            'crown' => 'Mahkota',
        ];
        foreach ($accessories as $accessory) {
            $type = is_array($accessory) ? ($accessory['type'] ?? null) : null;
            $label = is_string($type) ? ($builtInLabels[$type] ?? null) : null;
            $imageUrl = null;
            if (
                $label === null &&
                is_string($type) &&
                preg_match('/^custom-(\d+)$/', $type, $matches) === 1
            ) {
                $customAccessory = $customAccessoryLookup[(int) $matches[1]] ?? null;
                if (! is_array($customAccessory)) {
                    throw new \UnexpectedValueException('Atribut karakter tersimpan tidak ditemukan.');
                }
                $label = $customAccessory['name'];
                $imageUrl = $customAccessory['imageUrl'];
            }

            if (
                ! is_array($accessory) ||
                ! is_string($type) ||
                $label === null ||
                ! is_numeric($accessory['x'] ?? null) ||
                $accessory['x'] < 13 ||
                $accessory['x'] > 87 ||
                ! is_numeric($accessory['y'] ?? null) ||
                $accessory['y'] < 13 ||
                $accessory['y'] > 87 ||
                ! is_numeric($accessory['scale'] ?? 100) ||
                ($accessory['scale'] ?? 100) < 50 ||
                ($accessory['scale'] ?? 100) > 200 ||
                ! is_numeric($accessory['rotation'] ?? 0) ||
                ($accessory['rotation'] ?? 0) < -180 ||
                ($accessory['rotation'] ?? 0) > 180 ||
                ! is_string($accessory['color'] ?? null) ||
                preg_match('/^#[0-9A-Fa-f]{6}$/', $accessory['color']) !== 1
            ) {
                throw new \UnexpectedValueException('Data aksesori karakter tidak valid.');
            }

            $validAccessories[] = [
                'type' => $type,
                'label' => $label,
                'imageUrl' => $imageUrl,
                'x' => (float) $accessory['x'],
                'y' => (float) $accessory['y'],
                'color' => $accessory['color'],
                'scale' => (float) ($accessory['scale'] ?? 100),
                'rotation' => (float) ($accessory['rotation'] ?? 0),
            ];
        }

        return $validAccessories;
    }

    /**
     * @return list<array{id: int, name: string, imageUrl: string}>
     */
    private function customAccessoryOptions(): array
    {
        return array_values(
            DB::table('head_breaker_accessory_options')
                ->orderBy('id')
                ->get(['id', 'name', 'updated_at'])
                ->map(fn (object $accessory): array => [
                    'id' => (int) $accessory->id,
                    'name' => (string) $accessory->name,
                    'imageUrl' => route('head-breaker.accessory-image', [
                        'accessory' => $accessory->id,
                        'v' => strtotime((string) $accessory->updated_at) ?: 0,
                    ]),
                ])
                ->all(),
        );
    }

    /**
     * @param  list<array{id: int, name: string, imageUrl: string}>  $accessories
     * @return array<int, array{id: int, name: string, imageUrl: string}>
     */
    private function customAccessoryLookup(array $accessories): array
    {
        $lookup = [];
        foreach ($accessories as $accessory) {
            $lookup[$accessory['id']] = $accessory;
        }

        return $lookup;
    }

    private function cheatEnabled(): bool
    {
        $enabled = DB::table('head_breaker_settings')
            ->where('id', 1)
            ->value('cheat_enabled');
        abort_if($enabled === null, 500, 'Pengaturan cheat Kapalo Batu belum tersedia.');

        return (bool) $enabled;
    }

    private function markLevelReached(User $user, int $level): void
    {
        $now = now();
        DB::table('head_breaker_players')->insertOrIgnore([
            'user_id' => $user->id,
            'best_score' => 0,
            'highest_level' => $level,
            'highest_level_recorded' => true,
            'created_at' => $now,
            'updated_at' => $now,
        ]);
        DB::table('head_breaker_players')
            ->where('user_id', $user->id)
            ->where('highest_level', '<', $level)
            ->update([
                'highest_level' => $level,
                'updated_at' => $now,
            ]);
        DB::table('head_breaker_players')
            ->where('user_id', $user->id)
            ->where('highest_level_recorded', false)
            ->update([
                'highest_level_recorded' => true,
                'updated_at' => $now,
            ]);
        if ($level === 3) {
            DB::table('head_breaker_players')
                ->where('user_id', $user->id)
                ->whereNull('reached_level_three_at')
                ->update([
                    'reached_level_three_at' => $now,
                    'updated_at' => $now,
                ]);
        }
    }

    /**
     * @return list<array{id: int, name: string, imageUrl: string}>
     */
    private function characters(): array
    {
        $characters = DB::table('head_breaker_characters')
            ->orderBy('id')
            ->get(['id', 'name', 'updated_at'])
            ->map(fn (object $character): array => [
                'id' => (int) $character->id,
                'name' => (string) $character->name,
                'imageUrl' => $this->characterImageUrl((int) $character->id, $character->updated_at),
            ])
            ->all();

        return array_values($characters);
    }

    /**
     * @return list<array{id: int, playerName: string, reward: string, claimedAt: string, fulfilledAt: string|null}>
     */
    private function rewardClaims(): array
    {
        $claims = DB::table('head_breaker_reward_claims as claims')
            ->join('users', 'users.id', '=', 'claims.user_id')
            ->orderByRaw('CASE WHEN claims.fulfilled_at IS NULL THEN 0 ELSE 1 END')
            ->orderBy('claims.created_at')
            ->get([
                'claims.id',
                'users.name as player_name',
                'claims.reward',
                'claims.created_at as claimed_at',
                'claims.fulfilled_at',
            ])
            ->map(fn (object $claim): array => [
                'id' => (int) $claim->id,
                'playerName' => (string) $claim->player_name,
                'reward' => (string) $claim->reward,
                'claimedAt' => (string) $claim->claimed_at,
                'fulfilledAt' => $claim->fulfilled_at === null ? null : (string) $claim->fulfilled_at,
            ])
            ->all();

        return array_values($claims);
    }

    /**
     * @return list<array{slot: int, name: string, imageUrl: string|null}>
     */
    private function rewardOptions(): array
    {
        $options = DB::table('head_breaker_reward_options')
            ->orderBy('slot')
            ->get(['slot', 'name', 'image_path', 'updated_at'])
            ->map(fn (object $option): array => [
                'slot' => (int) $option->slot,
                'name' => (string) $option->name,
                'imageUrl' => is_string($option->image_path)
                    ? route('head-breaker.reward.image', [
                        'slot' => $option->slot,
                        'v' => strtotime((string) $option->updated_at) ?: 0,
                    ])
                    : null,
            ])
            ->all();

        return array_values($options);
    }

    /**
     * @param  list<array{id: int, name: string, imageUrl: string}>  $characters
     * @return array{id: int, name: string, imageUrl: string}|null
     */
    private function selectedCharacter(array $characters, ?int $characterId): ?array
    {
        foreach ($characters as $character) {
            if ($character['id'] === $characterId) {
                return $character;
            }
        }

        return $characters[0] ?? null;
    }

    private function characterImageUrl(int $characterId, mixed $updatedAt): string
    {
        $version = is_string($updatedAt) ? strtotime($updatedAt) : false;

        return route('head-breaker.character-image', [
            'character' => $characterId,
            'v' => $version === false ? 0 : $version,
        ]);
    }

    private function user(Request $request): User
    {
        $user = $request->user();
        abort_unless($user instanceof User, 401);

        return $user;
    }

    /**
     * @return list<array{id: int, question: string, isActive: bool}>
     */
    private function rescueQuestions(): array
    {
        return DB::table('head_breaker_rescue_questions')
            ->orderByDesc('id')
            ->get(['id', 'question', 'is_active'])
            ->map(fn (object $question): array => [
                'id' => (int) $question->id,
                'question' => $question->question,
                'isActive' => (bool) $question->is_active,
            ])
            ->all();
    }

    private function normalizeRescueAnswer(string $answer): string
    {
        return preg_replace('/[\s\p{Z}]+/u', '', Str::lower(trim($answer))) ?? '';
    }
}
