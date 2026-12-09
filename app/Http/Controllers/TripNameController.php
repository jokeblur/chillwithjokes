<?php

namespace App\Http\Controllers;

use App\Events\TripDetailsChanged;
use App\Models\Trip;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;

class TripNameController extends Controller
{
    public function __invoke(Request $request): RedirectResponse
    {
        Gate::authorize('manage-trip');

        $data = $request->validate([
            'name' => ['required', 'string', 'max:255'],
        ]);

        DB::transaction(function () use ($data) {
            $trip = Trip::where('slug', 'trip-awal-tahun-2027')->lockForUpdate()->firstOrFail();
            $trip->update(['name' => $data['name']]);
            TripDetailsChanged::dispatch($trip->id);
        });

        return to_route('dashboard');
    }
}
