<?php

namespace App\Http\Controllers;

use App\Models\Trip;
use App\Services\TripPeekAccess;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

class PeekController extends Controller
{
    public function home(DashboardController $dashboard): Response
    {
        $trip = Trip::where('slug', 'trip-awal-tahun-2027')->first();
        $data = $dashboard->tripData($trip, includeDetails: false);

        return Inertia::render('welcome', [
            'trip' => $data === null ? null : [
                'name' => $data['name'],
                'startDate' => $data['startDate'],
                'endDate' => $data['endDate'],
                'durationDays' => $data['durationDays'],
                'countdownDays' => $data['countdownDays'],
                'period' => $data['period'],
                'participantsCount' => $data['participantsCount'],
                'activitiesCount' => $data['activitiesCount'],
                'completedCount' => $data['completedCount'],
                'remainingCount' => $data['remainingCount'],
                'route' => $data['route'],
                'pics' => $data['pics']->map(fn (array $pic) => [
                    'id' => $pic['id'],
                    'name' => $pic['name'],
                    'responsibility' => $pic['responsibility'],
                ]),
            ],
        ]);
    }

    public function question(Request $request): JsonResponse
    {
        $trip = Trip::where('slug', 'trip-awal-tahun-2027')->firstOrFail();
        $lastId = $request->session()->get('trip_peek_last_id');
        $query = $trip->peekQuestions();
        if (is_int($lastId)) {
            $query->where('id', '!=', $lastId);
        }
        $question = $query->inRandomOrder()->first()
            ?? $trip->peekQuestions()->inRandomOrder()->first();
        if ($question === null) {
            return response()->json(['question' => null, 'challenge' => null])->header('Cache-Control', 'no-store');
        }

        $challenges = $request->session()->get('trip_peek_challenges', []);
        $challenges = is_array($challenges) ? $challenges : [];
        $challenges = array_filter($challenges, fn ($item) => is_array($item)
            && isset($item['expires']) && is_int($item['expires']) && $item['expires'] >= now()->timestamp);
        $challenges = array_slice($challenges, -9, null, true);
        $token = Str::random(48);
        $challenges[$token] = ['id' => $question->id, 'version' => $trip->peek_version, 'expires' => now()->addMinutes(30)->timestamp];
        $request->session()->put('trip_peek_challenges', $challenges);
        $request->session()->put('trip_peek_last_id', $question->id);

        return response()->json(['question' => $question->question, 'challenge' => $token])->header('Cache-Control', 'no-store');
    }

    public function enter(Request $request): RedirectResponse
    {
        $data = $request->validate([
            'answer' => ['required', 'string', 'max:200', 'regex:/[^\s\p{Z}]/u'],
            'challenge' => ['required', 'string', 'alpha_num', 'size:48'],
        ]);
        $trip = Trip::where('slug', 'trip-awal-tahun-2027')->firstOrFail();
        $challenges = $request->session()->get('trip_peek_challenges', []);
        $challenge = is_array($challenges) ? ($challenges[$data['challenge']] ?? null) : null;
        if (! is_array($challenge) || ! isset($challenge['id'], $challenge['version'], $challenge['expires'])
            || ! is_int($challenge['id']) || ! is_int($challenge['expires'])
            || (int) $challenge['version'] !== (int) $trip->peek_version || $challenge['expires'] < now()->timestamp) {
            throw ValidationException::withMessages(['answer' => 'Pertanyaan sudah tidak berlaku. Tutup dan buka kembali Intip.']);
        }
        $question = $trip->peekQuestions()->find($challenge['id']);
        if ($question === null) {
            throw ValidationException::withMessages(['answer' => 'Pertanyaan sudah tidak berlaku. Tutup dan buka kembali Intip.']);
        }
        $normalized = $this->normalizeAnswer($data['answer']);
        $legacy = hash('sha256', mb_strtolower(trim($data['answer'])));
        if (! Hash::check($normalized, $question->answer_hash)
            && ($normalized === $legacy || ! Hash::check($legacy, $question->answer_hash))) {
            throw ValidationException::withMessages(['answer' => 'Jawaban belum tepat. Coba lagi, ya.']);
        }

        unset($challenges[$data['challenge']]);
        $request->session()->put('trip_peek_challenges', $challenges);
        $request->session()->regenerate();
        $request->session()->put('trip_peek_grant', app(TripPeekAccess::class)->signature($trip));

        return to_route('dashboard')->with('peek_celebration', true);
    }

    public function store(Request $request): RedirectResponse
    {
        Gate::authorize('manage-trip');
        $data = $request->validate([
            'question' => ['required', 'string', 'max:255'],
            'answer' => ['required', 'string', 'max:200', 'regex:/[^\s\p{Z}]/u'],
        ]);
        DB::transaction(function () use ($data) {
            $trip = Trip::where('slug', 'trip-awal-tahun-2027')->lockForUpdate()->firstOrFail();
            $trip->peekQuestions()->create([
                'question' => $data['question'],
                'answer_hash' => Hash::make($this->normalizeAnswer($data['answer'])),
            ]);
            $trip->increment('peek_version');
        });

        return to_route('dashboard');
    }

    public function update(Request $request, int $question): RedirectResponse
    {
        Gate::authorize('manage-trip');
        $data = $request->validate([
            'question' => ['required', 'string', 'max:255'],
            'answer' => ['nullable', 'string', 'max:200', 'regex:/[^\s\p{Z}]/u'],
        ]);
        DB::transaction(function () use ($question, $data) {
            $trip = Trip::where('slug', 'trip-awal-tahun-2027')->lockForUpdate()->firstOrFail();
            $record = $trip->peekQuestions()->findOrFail($question);
            $record->question = $data['question'];
            if (isset($data['answer'])) {
                $record->answer_hash = Hash::make($this->normalizeAnswer($data['answer']));
            }
            $record->save();
            $trip->increment('peek_version');
        });

        return to_route('dashboard');
    }

    public function destroy(int $question): RedirectResponse
    {
        Gate::authorize('manage-trip');
        DB::transaction(function () use ($question) {
            $trip = Trip::where('slug', 'trip-awal-tahun-2027')->lockForUpdate()->firstOrFail();
            $trip->peekQuestions()->findOrFail($question)->delete();
            $trip->increment('peek_version');
        });

        return to_route('dashboard');
    }

    private function normalizeAnswer(string $answer): string
    {
        $normalized = preg_replace('/[\s\p{Z}]+/u', '', mb_strtolower($answer));

        if ($normalized === null) {
            throw new \InvalidArgumentException('Jawaban harus berupa teks UTF-8 yang valid.');
        }

        return hash('sha256', $normalized);
    }
}
