<?php

namespace App\Http\Controllers;

use App\Models\Activity;
use App\Models\Trip;
use App\Models\User;
use App\Services\ActivityService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class RundownController extends Controller
{
    public function index(Request $request): Response
    {
        return $this->render($request);
    }

    public function busDriver(Request $request): Response
    {
        return $this->render($request);
    }

    private function render(Request $request): Response
    {
        $trip = $this->trip();
        $user = $request->user();
        $days = $trip->days()->where('day_number', '>', 0)->with([
            'activities' => fn ($query) => $query->orderBy('sort_order')->orderBy('id'),
            'activities.picAssignment.participant',
            'activities.checklist.changedBy',
        ])->orderBy('day_number')->get();

        return Inertia::render('rundown', [
            'trip' => [
                'id' => $trip->id,
                'name' => $trip->name,
                'busDriverView' => $request->routeIs('rundown.bus-driver'),
                'canCheck' => $user?->can('check-activities') ?? false,
                'checklistUsers' => $user?->can('manage-trip')
                    ? User::query()->select(['id', 'name', 'email', 'role', 'can_check_activities', 'is_approved'])
                        ->orderBy('name')->orderBy('id')->get()
                    : [],
                'days' => $days->map(fn ($day) => [
                    'id' => $day->id,
                    'number' => $day->day_number,
                    'date' => $day->date->toDateString(),
                    'location' => $day->location,
                    'outfitTheme' => $day->outfit_theme,
                    'activities' => $day->activities->map(fn ($activity) => [
                        'id' => $activity->id,
                        'name' => $activity->name,
                        'startTime' => $activity->start_time !== null ? substr($activity->start_time, 0, 5) : null,
                        'endTime' => $activity->end_time !== null ? substr($activity->end_time, 0, 5) : null,
                        'location' => $activity->location,
                        'description' => $activity->description,
                        'notes' => $user !== null ? $activity->notes : null,
                        'status' => $activity->status,
                        'sortOrder' => $activity->sort_order,
                        'picAssignmentId' => $activity->pic_assignment_id,
                        'picName' => $activity->picAssignment?->participant?->name,
                        'changedBy' => $activity->checklist?->changedBy?->name,
                        'changedAt' => $activity->checklist?->changed_at?->toIso8601String(),
                        'changeSource' => $activity->checklist?->change_source,
                    ]),
                ]),
                'pics' => $trip->picAssignments()->with('participant')->orderBy('id')->get()->map(fn ($pic) => [
                    'id' => $pic->id,
                    'name' => $pic->participant->name,
                    'responsibility' => $pic->responsibility,
                ]),
            ],
        ]);
    }

    public function checklist(Request $request, Activity $activity, ActivityService $service): JsonResponse
    {
        Gate::authorize('check-activities');
        $this->ensureCurrentTrip($activity);
        $data = $request->validate(['is_checked' => ['required', 'boolean']]);
        $service->setChecked($activity, (bool) $data['is_checked'], $this->user($request));

        return response()->json(['message' => 'Checklist tersimpan.']);
    }

    public function store(Request $request, ActivityService $service): RedirectResponse
    {
        Gate::authorize('manage-trip');
        $service->save(null, $this->validated($request), $this->user($request));

        return to_route('rundown.index')->with('success', 'Kegiatan ditambahkan.');
    }

    public function update(Request $request, Activity $activity, ActivityService $service): RedirectResponse
    {
        Gate::authorize('manage-trip');
        $this->ensureCurrentTrip($activity);
        $service->save($activity, $this->validated($request), $this->user($request));

        return to_route('rundown.index')->with('success', 'Kegiatan diperbarui.');
    }

    public function destroy(Activity $activity, ActivityService $service): RedirectResponse
    {
        Gate::authorize('manage-trip');
        $this->ensureCurrentTrip($activity);
        $service->delete($activity);

        return to_route('rundown.index')->with('success', 'Kegiatan dihapus.');
    }

    /** @return array<string, mixed> */
    private function validated(Request $request): array
    {
        $trip = $this->trip();

        return $request->validate([
            'trip_day_id' => ['required', 'integer', Rule::exists('trip_days', 'id')->where('trip_id', $trip->id)],
            'pic_assignment_id' => ['nullable', 'integer', Rule::exists('pic_assignments', 'id')->where('trip_id', $trip->id)],
            'name' => ['required', 'string', 'max:255'],
            'start_time' => ['nullable', 'date_format:H:i'],
            'end_time' => ['nullable', 'date_format:H:i', Rule::when($request->filled('start_time'), ['after_or_equal:start_time'])],
            'location' => ['nullable', 'string', 'max:255'],
            'description' => ['nullable', 'string', 'max:5000'],
            'notes' => ['nullable', 'string', 'max:5000'],
            'status' => ['required', Rule::in(['belum', 'berlangsung', 'selesai'])],
            'sort_order' => ['required', 'integer', 'min:1', 'max:65535'],
        ]);
    }

    private function trip(): Trip
    {
        return Trip::where('slug', 'trip-awal-tahun-2027')->firstOrFail();
    }

    private function ensureCurrentTrip(Activity $activity): void
    {
        abort_unless($activity->tripDay->trip_id === $this->trip()->id, 404);
    }

    private function user(Request $request): User
    {
        $user = $request->user();
        abort_unless($user instanceof User, 403);

        return $user;
    }
}
