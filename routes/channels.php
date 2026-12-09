<?php

use App\Models\Trip;
use App\Models\User;
use Illuminate\Support\Facades\Broadcast;

Broadcast::channel('trip.{tripId}', function (User $user, int $tripId): bool {
    return $user->is_approved && Trip::whereKey($tripId)->exists();
});
