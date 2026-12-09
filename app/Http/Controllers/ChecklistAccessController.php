<?php

namespace App\Http\Controllers;

use App\Events\TripActivitiesChanged;
use App\Models\Trip;
use App\Models\User;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\ValidationException;

class ChecklistAccessController extends Controller
{
    public function approve(User $user): RedirectResponse
    {
        Gate::authorize('manage-trip');
        $user->forceFill(['is_approved' => true])->save();

        return to_route('rundown.index');
    }

    public function __invoke(Request $request, User $user): RedirectResponse
    {
        Gate::authorize('manage-trip');
        $data = $request->validate(['can_check_activities' => ['required', 'boolean']]);
        $trip = Trip::where('slug', 'trip-awal-tahun-2027')->firstOrFail();

        DB::transaction(function () use ($user, $data, $trip) {
            $user = User::whereKey($user->id)->lockForUpdate()->firstOrFail();

            if ($user->hasRole('admin')) {
                throw ValidationException::withMessages([
                    'can_check_activities' => 'Admin selalu memiliki akses checklist.',
                ]);
            }

            $allowed = (bool) $data['can_check_activities'];
            if ($user->can_check_activities !== $allowed) {
                $user->forceFill(['can_check_activities' => $allowed])->save();
                TripActivitiesChanged::dispatch($trip->id);
            }
        });

        return to_route('rundown.index');
    }
}
