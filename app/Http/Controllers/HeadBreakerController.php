<?php

namespace App\Http\Controllers;

use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;
use RuntimeException;
use Symfony\Component\HttpFoundation\StreamedResponse;
use Throwable;

class HeadBreakerController extends Controller
{
    private const MAX_CHARACTER_ID = 255;

    public function index(Request $request): Response
    {
        $user = $this->user($request);
        $player = DB::table('head_breaker_players')->where('user_id', $user->id)->first();
        $characters = $this->characters();
        $selectedCharacter = $this->selectedCharacter(
            $characters,
            $player?->character_id === null ? null : (int) $player->character_id,
        );

        return Inertia::render('head-breaker', [
            'bestScore' => (int) ($player->best_score ?? 0),
            'characters' => $characters,
            'headImageUrl' => $selectedCharacter['imageUrl'] ?? null,
            'leaderboard' => $this->leaderboard(),
            'canManageCharacter' => $user->can('manage-trip'),
            'selectedCharacterId' => $selectedCharacter['id'] ?? null,
        ]);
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

    public function leaderboardData(Request $request): JsonResponse
    {
        $user = $this->user($request);
        $player = DB::table('head_breaker_players')
            ->where('user_id', $user->id)
            ->first(['character_id']);
        $characters = $this->characters();
        $selectedCharacter = $this->selectedCharacter(
            $characters,
            $player?->character_id === null ? null : (int) $player->character_id,
        );

        return response()->json([
            'characters' => $characters,
            'leaderboard' => $this->leaderboard(),
            'headImageUrl' => $selectedCharacter['imageUrl'] ?? null,
            'selectedCharacterId' => $selectedCharacter['id'] ?? null,
        ])
            ->header('Cache-Control', 'no-store');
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

    /**
     * @return list<array{rank: int, name: string, score: int, headImageUrl: string|null}>
     */
    private function leaderboard(): array
    {
        $defaultCharacter = DB::table('head_breaker_characters')
            ->orderBy('id')
            ->first(['id', 'updated_at']);

        return DB::table('head_breaker_players as players')
            ->join('users', 'users.id', '=', 'players.user_id')
            ->leftJoin('head_breaker_characters as characters', 'characters.id', '=', 'players.character_id')
            ->where('players.best_score', '>', 0)
            ->where('users.is_approved', true)
            ->where('users.is_active', true)
            ->whereNull('users.deleted_at')
            ->orderByDesc('players.best_score')
            ->orderBy('users.name')
            ->orderBy('users.id')
            ->limit(10)
            ->get([
                'users.id as user_id',
                'users.name',
                'players.best_score',
                'players.character_id',
                'characters.updated_at as character_updated_at',
            ])
            ->values()
            ->map(function (object $player, int $index) use ($defaultCharacter): array {
                $characterId = $player->character_id ?? $defaultCharacter?->id;
                $updatedAt = $player->character_updated_at ?? $defaultCharacter?->updated_at;

                return [
                    'rank' => $index + 1,
                    'name' => (string) $player->name,
                    'score' => (int) $player->best_score,
                    'headImageUrl' => $characterId === null
                        ? null
                        : $this->characterImageUrl((int) $characterId, $updatedAt),
                ];
            })
            ->all();
    }

    /**
     * @return list<array{id: int, name: string, imageUrl: string}>
     */
    private function characters(): array
    {
        return DB::table('head_breaker_characters')
            ->orderBy('id')
            ->get(['id', 'name', 'updated_at'])
            ->map(fn (object $character): array => [
                'id' => (int) $character->id,
                'name' => (string) $character->name,
                'imageUrl' => $this->characterImageUrl((int) $character->id, $character->updated_at),
            ])
            ->all();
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
}
