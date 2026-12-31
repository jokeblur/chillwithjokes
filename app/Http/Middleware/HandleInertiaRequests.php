<?php

namespace App\Http\Middleware;

use App\Models\Trip;
use App\Models\TripQuizQuestion;
use App\Models\User;
use App\Services\TripMusicAccess;
use App\Services\UserRank;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Inertia\Middleware;

class HandleInertiaRequests extends Middleware
{
    /**
     * The root template that's loaded on the first page visit.
     *
     * @see https://inertiajs.com/server-side-setup#root-template
     *
     * @var string
     */
    protected $rootView = 'app';

    /**
     * Determines the current asset version.
     *
     * @see https://inertiajs.com/asset-versioning
     */
    public function version(Request $request): ?string
    {
        return parent::version($request);
    }

    /**
     * Define the props that are shared by default.
     *
     * @see https://inertiajs.com/shared-data
     *
     * @return array<string, mixed>
     */
    public function share(Request $request): array
    {
        $user = $request->user();

        return [
            ...parent::share($request),
            'name' => config('app.name'),
            'auth' => [
                'user' => $user === null ? null : [
                    ...$user->toArray(),
                    'rank' => app(UserRank::class)->for($user),
                ],
            ],
            'quizQuestionSubmission' => $this->quizQuestionSubmission(
                $user instanceof User ? $user : null,
            ),
            'canHearTripMusic' => app(TripMusicAccess::class)->canListen($request),
            'realtime' => [
                'enabled' => config('broadcasting.default') === 'reverb',
                'key' => config('broadcasting.connections.reverb.key'),
                'host' => config('realtime.client_host'),
                'port' => config('realtime.client_port'),
                'scheme' => config('realtime.client_scheme'),
            ],
            'sidebarOpen' => ! $request->hasCookie('sidebar_state') || $request->cookie('sidebar_state') === 'true',
        ];
    }

    /**
     * @return array{
     *     allowed: bool,
     *     submitted: int,
     *     limit: int,
     *     questions: list<array{
     *         id: int,
     *         question: string,
     *         answer: string|null,
     *         correctRespondents: int,
     *         incorrectRespondents: int
     *     }>
     * }
     */
    private function quizQuestionSubmission(?User $user): array
    {
        $limit = 2;
        $empty = [
            'allowed' => false,
            'submitted' => 0,
            'limit' => $limit,
            'questions' => [],
        ];
        if (! ($user instanceof User) || ! $user->hasRole('peserta')) {
            return $empty;
        }

        $trip = Trip::query()->where('slug', 'trip-awal-tahun-2027')->first();
        if (! ($trip instanceof Trip)) {
            return $empty;
        }

        $questions = $trip->quizQuestions()
            ->where('submitted_by_user_id', $user->id)
            ->orderBy('id')
            ->get(['id', 'question', 'type', 'options', 'correct_answer'])
            ->map(fn (TripQuizQuestion $question): array => [
                'id' => $question->id,
                'question' => $question->question,
                'answer' => $question->type === 'multiple_choice'
                    ? ($question->options[$question->correct_answer] ?? $question->correct_answer)
                    : $question->correct_answer,
                'correctRespondents' => $this->participantRespondentCount(
                    $question,
                    $user,
                    true,
                ),
                'incorrectRespondents' => $this->participantRespondentCount(
                    $question,
                    $user,
                    false,
                ),
            ])
            ->values()
            ->all();

        return [
            'allowed' => $user->is_approved
                && $user->can_submit_quiz_questions
                && CarbonImmutable::now('Asia/Jakarta')->toDateString()
                    < $trip->start_date->toDateString(),
            'submitted' => count($questions),
            'limit' => $limit,
            'questions' => $questions,
        ];
    }

    private function participantRespondentCount(
        TripQuizQuestion $question,
        User $author,
        bool $isCorrect,
    ): int {
        return $question->attempts()
            ->where('is_correct', $isCorrect)
            ->where('user_id', '!=', $author->id)
            ->whereHas(
                'user',
                fn (Builder $query) => $query
                    ->where('role', 'peserta')
                    ->where('is_active', true),
            )
            ->distinct()
            ->count('user_id');
    }
}
