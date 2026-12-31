<?php

namespace App\Http\Controllers;

use App\Models\Activity;
use App\Models\Trip;
use App\Models\TripQuizQuestion;
use App\Models\User;
use App\Services\TripQuiz;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Inertia\Inertia;
use Inertia\Response;

class DashboardController extends Controller
{
    public function __invoke(Request $request, TripQuiz $quiz): Response
    {
        $trip = Trip::where('slug', 'trip-awal-tahun-2027')->first();
        $user = $request->user();
        $quizReport = $trip instanceof Trip && $user instanceof User && $user->role === 'peserta'
            ? $quiz->snapshot($trip, $user)
            : null;

        return Inertia::render('dashboard', [
            'trip' => $this->tripData($trip, $request->user() !== null),
            'peekCelebration' => $request->session()->get('peek_celebration', false),
            'peekQuestions' => $request->user()?->can('manage-trip') && $trip
                ? $trip->peekQuestions()->orderBy('id')->get(['id', 'question'])
                : [],
            'quizQuestions' => $request->user()?->can('manage-trip') && $trip
                ? $trip->quizQuestions()->orderBy('id')
                    ->whereNull('submitted_by_user_id')
                    ->get(['id', 'question', 'type', 'difficulty', 'options', 'is_active', 'correct_answer'])
                    ->map(fn (TripQuizQuestion $question): array => [
                        'id' => $question->id,
                        'question' => $question->question,
                        'type' => $question->type,
                        'difficulty' => $question->difficulty,
                        'options' => $question->options,
                        'is_active' => $question->is_active,
                        'correctAnswer' => $question->correct_answer,
                        'hasCorrectAnswer' => $question->correct_answer !== null
                            || $question->type === 'multiple_choice',
                    ])
                    ->values()
                : [],
            'participantQuizQuestions' => $request->user()?->can('manage-trip') && $trip
                ? $trip->quizQuestions()
                    ->with('submitter:id,name')
                    ->whereNotNull('submitted_by_user_id')
                    ->orderBy('id')
                    ->get(['id', 'question', 'submitted_by_user_id'])
                    ->map(fn (TripQuizQuestion $question): array => [
                        'id' => $question->id,
                        'question' => $question->question,
                        'submitterName' => $question->submitter?->name,
                    ])
                    ->values()
                : [],
            'quizDailyQuestionCount' => TripQuiz::DAILY_QUESTION_COUNT,
            'quizMinimumActiveQuestions' => TripQuiz::MIN_ACTIVE_QUESTION_POOL,
            'quizActiveQuestionCount' => $trip instanceof Trip
                ? $trip->quizQuestions()->where('is_active', true)->count()
                : 0,
            'quizImportMessage' => $request->user()?->can('manage-trip')
                ? $request->session()->get('quiz_import_message')
                : null,
            'musicTracks' => $request->user()?->can('manage-trip') && $trip
                ? $trip->musicTracks()->orderBy('id')->get(['id', 'title', 'artist'])
                : [],
            'musicMessage' => $request->user()?->can('manage-trip')
                ? $request->session()->get('music_message')
                : null,
            'quizLeaderboard' => $trip ? $quiz->leaderboard($trip) : [],
            'quizReport' => $quizReport,
        ]);
    }

    public function currentActivities(): JsonResponse
    {
        $trip = Trip::where('slug', 'trip-awal-tahun-2027')->first();
        if ($trip === null) {
            return response()->json([])->header('Cache-Control', 'no-store');
        }

        $now = CarbonImmutable::now('Asia/Jakarta');
        $date = $now->toDateString();
        $activities = Activity::query()
            ->whereHas('tripDay', fn (Builder $query) => $query->where('trip_id', $trip->id)->whereDate('date', $date))
            ->whereNotNull('start_time')
            ->orderBy('start_time')->orderBy('id')->get();

        $current = $activities->filter(function (Activity $activity) use ($activities, $date, $now) {
            $start = CarbonImmutable::parse($date.' '.$activity->start_time, 'Asia/Jakarta');
            $next = $activities->first(fn (Activity $other) => $other->start_time > $activity->start_time);
            $end = $activity->end_time !== null
                ? CarbonImmutable::parse($date.' '.$activity->end_time, 'Asia/Jakarta')
                : ($next ? CarbonImmutable::parse($date.' '.$next->start_time, 'Asia/Jakarta') : $now->startOfDay()->addDay());

            return $now->greaterThanOrEqualTo($start) && $now->lessThan($end);
        })->map(fn (Activity $activity) => [
            'id' => $activity->id,
            'name' => $activity->name,
            'startTime' => substr($activity->start_time, 0, 5),
            'endTime' => $activity->end_time !== null ? substr($activity->end_time, 0, 5) : null,
            'location' => $activity->location,
        ])->values()->all();

        return response()->json($current)->header('Cache-Control', 'no-store');
    }

    /** @return array<string, mixed>|null */
    public function tripData(?Trip $trip, bool $includePhones = false, bool $includeDetails = true): ?array
    {
        if ($trip === null) {
            return null;
        }

        $now = CarbonImmutable::now('Asia/Jakarta');
        $today = $now->startOfDay();
        $start = CarbonImmutable::parse($trip->start_date->format('Y-m-d'), 'Asia/Jakarta');
        $end = CarbonImmutable::parse($trip->end_date->format('Y-m-d'), 'Asia/Jakarta');
        $statusCounts = Activity::query()
            ->whereHas('tripDay', fn (Builder $query) => $query->where('trip_id', $trip->id))
            ->selectRaw('status, COUNT(*) as aggregate')
            ->groupBy('status')
            ->pluck('aggregate', 'status');
        $total = (int) $statusCounts->sum();
        $completed = (int) $statusCounts->get('selesai', 0);

        $data = [
            'id' => $trip->id,
            'name' => $trip->name,
            'startDate' => $start->toDateString(),
            'endDate' => $end->toDateString(),
            'route' => $trip->route,
            'durationDays' => (int) $start->diffInDays($end) + 1,
            'countdownDays' => $today->lt($start) ? (int) $today->diffInDays($start) : null,
            'period' => $today->lt($start) ? 'upcoming' : ($today->lte($end) ? 'ongoing' : 'finished'),
            'participantsCount' => $trip->participants()->count(),
            'activitiesCount' => $total,
            'completedCount' => $completed,
            'remainingCount' => $total - $completed,
            'progress' => $total > 0 ? (int) round($completed * 100 / $total) : 0,
            'pics' => $trip->picAssignments()->with('participant')->orderBy('id')->get()->map(fn ($pic) => [
                'id' => $pic->id,
                'name' => $pic->participant->name,
                'responsibility' => $pic->responsibility,
                'phone' => $includePhones ? $pic->participant->phone : null,
            ]),
        ];
        if (! $includeDetails) {
            return $data;
        }

        $agendaDate = $today->lt($start) ? $start : ($today->gt($end) ? $end : $today);
        $upcoming = Activity::query()
            ->select('activities.*')
            ->join('trip_days', 'activities.trip_day_id', '=', 'trip_days.id')
            ->where('trip_days.trip_id', $trip->id)
            ->whereDate('trip_days.date', $agendaDate->toDateString())
            ->with('tripDay')
            ->orderBy('trip_days.date')
            ->orderBy('activities.sort_order')
            ->orderBy('activities.id')
            ->get()
            ->map(fn (Activity $activity) => [
                'id' => $activity->id,
                'name' => $activity->name,
                'date' => $activity->tripDay->date->toDateString(),
                'startTime' => $activity->start_time !== null ? substr($activity->start_time, 0, 5) : null,
                'location' => $activity->location,
                'status' => $activity->status,
            ]);

        $announcement = DB::table('trip_award_announcements')->where('trip_id', $trip->id)->first();
        $winners = null;
        if ($announcement) {
            $winners = ['Si Paling Aktif' => [], 'Si Paling Siap' => [], 'Si Paling Eksis' => []];
            $certificates = DB::table('trip_award_certificates')->where('announcement_id', $announcement->id)->orderBy('participant_name')->get();
            foreach ($certificates as $certificate) {
                foreach (json_decode($certificate->awards, true, flags: JSON_THROW_ON_ERROR) as $award) {
                    if (array_key_exists($award, $winners)) {
                        $winners[$award][] = $certificate->participant_name;
                    }
                }
            }
        }

        return [
            ...$data,
            'awardWinners' => $winners,
            'days' => $trip->days()->where('day_number', '>', 0)->orderBy('day_number')->get()->map(fn ($day) => [
                'number' => $day->day_number,
                'date' => $day->date->toDateString(),
                'location' => $day->location,
            ]),
            'upcoming' => $upcoming,
            'accommodations' => $trip->accommodations()->orderBy('id')->get()->map(fn ($stay) => [
                'id' => $stay->id,
                'name' => $stay->name,
                'photoUrl' => $stay->photo_path !== null ? Storage::disk('public')->url($stay->photo_path) : null,
            ]),
        ];
    }
}
