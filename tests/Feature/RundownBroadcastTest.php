<?php

namespace Tests\Feature;

use App\Events\TripActivitiesChanged;
use App\Events\TripDetailsChanged;
use App\Events\TripPackingChanged;
use App\Models\Activity;
use App\Models\PackingItem;
use App\Models\Trip;
use App\Models\User;
use Database\Seeders\PackingSeeder;
use Database\Seeders\TripSeeder;
use Illuminate\Broadcasting\BroadcastEvent;
use Illuminate\Foundation\Testing\DatabaseMigrations;
use Illuminate\Support\Facades\Queue;
use Tests\TestCase;

class RundownBroadcastTest extends TestCase
{
    use DatabaseMigrations;

    public function test_checklist_queues_broadcast_after_the_transaction_commits(): void
    {
        Queue::fake();
        $this->seed(TripSeeder::class);
        $activity = Activity::where('name', 'Berkumpul di rumah Bapak Iwan')->firstOrFail();
        $tripId = $activity->tripDay->trip_id;

        $this->actingAs(User::factory()->create(['can_check_activities' => true]))
            ->patchJson(route('rundown.checklist', $activity), ['is_checked' => true])
            ->assertOk();

        Queue::assertPushed(BroadcastEvent::class, fn (BroadcastEvent $job) => $job->event instanceof TripActivitiesChanged && $job->event->tripId === $tripId);
    }

    public function test_private_channel_requires_an_approved_user_and_existing_trip(): void
    {
        config([
            'broadcasting.default' => 'reverb',
            'broadcasting.connections.reverb.key' => 'test-key',
            'broadcasting.connections.reverb.secret' => 'test-secret',
            'broadcasting.connections.reverb.app_id' => 'test-app',
        ]);
        require base_path('routes/channels.php');
        $this->seed(TripSeeder::class);
        $tripId = Trip::firstOrFail()->id;
        $payload = ['socket_id' => '123.456', 'channel_name' => "private-trip.{$tripId}"];

        $this->postJson('/broadcasting/auth', $payload)->assertForbidden();
        $this->actingAs(User::factory()->unverified()->create())->postJson('/broadcasting/auth', $payload)->assertOk()->assertJsonStructure(['auth']);
        $this->actingAs(User::factory()->create(['is_approved' => false]))->postJson('/broadcasting/auth', $payload)->assertForbidden();
        $this->actingAs(User::factory()->create())->postJson('/broadcasting/auth', $payload)->assertOk()->assertJsonStructure(['auth']);
        $this->postJson('/broadcasting/auth', ['socket_id' => '123.456', 'channel_name' => 'private-trip.999999'])->assertForbidden();
    }

    public function test_checklist_access_changes_queue_a_broadcast_after_commit(): void
    {
        Queue::fake();
        $this->seed(TripSeeder::class);
        $tripId = Trip::firstOrFail()->id;
        $admin = User::factory()->create();
        $admin->forceFill(['role' => 'admin'])->save();
        $participant = User::factory()->create();
        $url = route('admin.checklist-access.update', $participant);

        $this->actingAs($admin)->patch($url, ['can_check_activities' => true])->assertRedirect();
        Queue::assertPushed(BroadcastEvent::class, fn (BroadcastEvent $job) => $job->event instanceof TripActivitiesChanged && $job->event->tripId === $tripId);
        $this->actingAs($admin)->patch($url, ['can_check_activities' => true])->assertRedirect();
        Queue::assertPushedTimes(BroadcastEvent::class, 1);
        $this->actingAs($admin)->patch($url, ['can_check_activities' => false])->assertRedirect();
        Queue::assertPushedTimes(BroadcastEvent::class, 2);
    }

    public function test_packing_changes_are_broadcast_after_commit(): void
    {
        Queue::fake();
        $this->seed([TripSeeder::class, PackingSeeder::class]);
        $trip = Trip::firstOrFail();
        $item = PackingItem::firstOrFail();
        $admin = User::factory()->create();
        $admin->forceFill(['role' => 'admin'])->save();
        $this->actingAs($admin)->patchJson(route('packing.checklist', $item), ['is_checked' => true])->assertOk();
        Queue::assertPushed(BroadcastEvent::class, fn (BroadcastEvent $job) => $job->event instanceof TripPackingChanged && $job->event->tripId === $trip->id);
        $this->actingAs($admin)->patchJson(route('packing.checklist', $item), ['is_checked' => true])->assertOk();
        Queue::assertPushedTimes(BroadcastEvent::class, 1);
        $data = ['name' => 'Topi baru', 'packing_category_id' => $item->packing_category_id];
        $this->actingAs($admin)->post(route('admin.packing.store'), $data)->assertRedirect();
        $created = PackingItem::where('name', 'Topi baru')->firstOrFail();
        $this->actingAs($admin)->put(route('admin.packing.update', $created), [...$data, 'name' => 'Topi revisi'])->assertRedirect();
        $this->actingAs($admin)->delete(route('admin.packing.destroy', $created))->assertRedirect();
        Queue::assertPushedTimes(BroadcastEvent::class, 4);
    }

    public function test_trip_details_changes_are_broadcast_after_commit(): void
    {
        Queue::fake();
        $this->seed(TripSeeder::class);
        $trip = Trip::firstOrFail();
        $admin = User::factory()->create();
        $admin->forceFill(['role' => 'admin'])->save();

        $this->actingAs($admin)->post(route('admin.trip-details.store', 'participants'), ['name' => 'Ayu'])->assertRedirect();
        Queue::assertPushed(BroadcastEvent::class, fn (BroadcastEvent $job) => $job->event instanceof TripDetailsChanged && $job->event->tripId === $trip->id);
    }
}
