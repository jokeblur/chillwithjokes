<?php

namespace App\Http\Controllers;

use App\Models\PicAssignment;
use App\Models\Trip;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Inertia\Inertia;
use Inertia\Response;

class TripDetailsController extends Controller
{
    public function __invoke(Request $request): Response
    {
        $trip = Trip::where('slug', 'trip-awal-tahun-2027')->firstOrFail();
        $private = $request->user() !== null;
        $canManageTrip = $request->user()?->can('manage-trip') ?? false;

        return Inertia::render('trip-info', ['trip' => [
            'id' => $trip->id,
            'participants' => $trip->participants()
                ->when($canManageTrip, fn ($query) => $query->with('user:id,name,email'))
                ->orderBy('name')->orderBy('id')->get()->map(fn ($participant) => [
                'id' => $participant->id,
                'name' => $participant->name,
                'user_id' => $canManageTrip ? $participant->user_id : null,
                ...($canManageTrip ? [
                    'linked_account' => $participant->user === null ? null : [
                        'name' => $participant->user->name,
                        'email' => $participant->user->email,
                    ],
                ] : []),
                'photo_url' => $canManageTrip && $participant->photo_path !== null
                    ? Storage::disk('public')->url($participant->photo_path)
                    : null,
                'phone' => $private ? $participant->phone : null,
                'vehicle' => $participant->vehicle,
                'notes' => $private ? $participant->notes : null,
            ]),
            'pics' => $trip->picAssignments()->with('participant')->orderBy('id')->get()->map(fn ($pic) => [
                'id' => $pic->id,
                'participant_id' => $pic->participant_id,
                'name' => $pic->participant->name,
                'phone' => $private ? $pic->participant->phone : null,
                'responsibility' => $pic->responsibility,
                'description' => $pic->description,
            ]),
            'accommodations' => $trip->accommodations()->orderBy('id')->get()->map(fn ($stay) => [
                'id' => $stay->id,
                'name' => $stay->name,
                'photo_url' => $stay->photo_path !== null ? Storage::disk('public')->url($stay->photo_path) : null,
                'address' => $stay->address,
                'phone' => $private ? $stay->phone : null,
                'check_in' => $stay->check_in?->toDateString(),
                'check_out' => $stay->check_out?->toDateString(),
                'booking_info' => $private ? $stay->booking_info : null,
                'price' => $private ? $stay->price : null,
                'notes' => $private ? $stay->notes : null,
            ]),
            'competitions' => $trip->competitions()->with(['participants', 'results.participant'])->orderBy('id')->get()->map(fn ($competition) => [
                'id' => $competition->id,
                'name' => $competition->name,
                'description' => $competition->description,
                'scheduled_date' => $competition->scheduled_date?->toDateString(),
                'scheduled_time' => $competition->scheduled_time !== null ? substr($competition->scheduled_time, 0, 5) : null,
                'notes' => $private ? $competition->notes : null,
                'participants' => $competition->participants->map(fn ($participant) => ['id' => $participant->id, 'name' => $participant->name]),
                'results' => $competition->results->sortBy('rank')->values()->map(fn ($result) => [
                    'id' => $result->id,
                    'participant_id' => $result->participant_id,
                    'name' => $result->participant->name,
                    'rank' => $result->rank,
                    'prize' => $result->prize,
                    'notes' => $private ? $result->notes : null,
                ]),
            ]),
            'supplies' => $trip->supplies()->with('participant')->orderBy('id')->get()->map(fn ($supply) => [
                'id' => $supply->id,
                'name' => $supply->name,
                'quantity' => $supply->quantity,
                'unit' => $supply->unit,
                'participant_id' => $supply->participant_id,
                'responsible' => $supply->participant?->name,
                'status' => $supply->status,
                'notes' => $private ? $supply->notes : null,
            ]),
            'responsibilities' => PicAssignment::RESPONSIBILITIES,
            'accounts' => $canManageTrip
                ? User::where('is_approved', true)->orderBy('name')->get(['id', 'name', 'email'])
                : [],
        ]]);
    }
}
