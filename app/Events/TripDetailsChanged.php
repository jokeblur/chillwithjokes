<?php

namespace App\Events;

use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcast;
use Illuminate\Contracts\Events\ShouldDispatchAfterCommit;
use Illuminate\Foundation\Events\Dispatchable;

class TripDetailsChanged implements ShouldBroadcast, ShouldDispatchAfterCommit
{
    use Dispatchable;

    public function __construct(public int $tripId) {}

    public function broadcastOn(): PrivateChannel
    {
        return new PrivateChannel('trip.'.$this->tripId);
    }

    public function broadcastAs(): string
    {
        return 'trip.details.changed';
    }
}
