<?php

namespace Tests\Feature;

use App\Models\Activity;
use App\Models\ActivityChecklist;
use App\Models\Trip;
use App\Models\User;
use Carbon\CarbonImmutable;
use Database\Seeders\TripSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class RundownTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->travelTo(CarbonImmutable::parse('2026-12-30 12:00:00', 'Asia/Jakarta'));
        $this->seed(TripSeeder::class);
    }

    public function test_rundown_requires_authentication_and_shows_all_days(): void
    {
        $this->get(route('rundown.index'))->assertRedirect(route('home'));
        $this->actingAs(User::factory()->create())->get(route('rundown.index'))
            ->assertOk()->assertInertia(fn (Assert $page) => $page
            ->component('rundown')
            ->has('trip.days', 4)
            ->has('trip.days.0.activities', 15)
            ->where('trip.days.0.activities.0.startTime', '06:00')
            ->where('trip.days.0.activities.1.startTime', null)
            ->etc());
    }

    public function test_shared_checklist_is_idempotent_and_records_the_user(): void
    {
        $user = User::factory()->create(['can_check_activities' => true]);
        $activity = Activity::where('name', 'Berkumpul di rumah Bapak Iwan')->firstOrFail();
        $url = route('rundown.checklist', $activity);

        $this->patchJson($url, ['is_checked' => true])->assertUnauthorized();
        $this->actingAs($user)->patchJson($url, ['is_checked' => true])->assertOk();
        $this->actingAs($user)->patchJson($url, ['is_checked' => true])->assertOk();
        $this->assertSame(1, ActivityChecklist::where('activity_id', $activity->id)->count());
        $this->assertDatabaseHas('activity_checklists', ['activity_id' => $activity->id, 'is_checked' => true, 'changed_by' => $user->id, 'change_source' => 'user']);
        $this->assertSame('selesai', $activity->fresh()->status);
        $this->actingAs($user)->patchJson($url, ['is_checked' => false])->assertOk();
        $this->assertSame('belum', $activity->fresh()->status);
        $this->assertDatabaseHas('activity_checklists', ['activity_id' => $activity->id, 'is_checked' => false, 'changed_by' => $user->id]);
    }

    public function test_admin_can_manage_activities_but_participants_cannot(): void
    {
        $day = Trip::firstOrFail()->days()->where('day_number', '>', 0)->firstOrFail();
        $activity = $day->activities()->firstOrFail();
        $data = ['trip_day_id' => $day->id, 'name' => 'Agenda baru', 'start_time' => null, 'end_time' => null, 'status' => 'belum', 'sort_order' => 100];
        $participant = User::factory()->create();
        $this->actingAs($participant)->post(route('admin.rundown.store'), $data)->assertForbidden();
        $this->actingAs($participant)->put(route('admin.rundown.update', $activity), $data)->assertForbidden();
        $this->actingAs($participant)->delete(route('admin.rundown.destroy', $activity))->assertForbidden();

        $admin = User::factory()->create();
        $admin->forceFill(['role' => 'admin'])->save();
        $this->actingAs($admin)->post(route('admin.rundown.store'), $data)->assertRedirect(route('rundown.index'));
        $created = Activity::where('name', 'Agenda baru')->firstOrFail();
        $this->actingAs($admin)->put(route('admin.rundown.update', $created), [...$data, 'name' => 'Agenda revisi', 'status' => 'selesai'])->assertRedirect();
        $this->assertDatabaseHas('activities', ['id' => $created->id, 'name' => 'Agenda revisi', 'status' => 'selesai']);
        $this->assertDatabaseHas('activity_checklists', ['activity_id' => $created->id, 'is_checked' => true, 'changed_by' => $admin->id]);
        $this->actingAs($admin)->delete(route('admin.rundown.destroy', $created))->assertRedirect();
        $this->assertDatabaseMissing('activities', ['id' => $created->id]);
        $this->assertDatabaseMissing('activity_checklists', ['activity_id' => $created->id]);
    }

    public function test_activity_input_validates_time_and_trip_ownership(): void
    {
        $admin = User::factory()->create();
        $admin->forceFill(['role' => 'admin'])->save();
        $day = Trip::firstOrFail()->days()->where('day_number', '>', 0)->firstOrFail();
        $data = ['trip_day_id' => $day->id, 'name' => 'Agenda', 'start_time' => '12:00', 'end_time' => '10:00', 'status' => 'belum', 'sort_order' => 1];
        $this->actingAs($admin)->post(route('admin.rundown.store'), $data)->assertSessionHasErrors('end_time');
        $this->actingAs($admin)->post(route('admin.rundown.store'), [...$data, 'trip_day_id' => 99999, 'start_time' => null])->assertSessionHasErrors('trip_day_id');
        $this->actingAs($admin)->post(route('admin.rundown.store'), [...$data, 'start_time' => null])->assertSessionHasNoErrors();
        $this->assertDatabaseHas('activities', ['name' => 'Agenda', 'start_time' => null, 'end_time' => '10:00']);
    }

    public function test_scheduler_marks_activities_due_by_end_time_or_next_start_and_is_idempotent(): void
    {
        $activity = Activity::where('name', 'Kegiatan off-road')->firstOrFail();
        $noEnd = Activity::where('name', 'Sarapan pagi di villa')->firstOrFail();
        $firstDay = Activity::where('name', 'Berkumpul di rumah Bapak Iwan')->firstOrFail();
        $firstDay->update(['end_time' => '06:30']);
        $this->travelTo(CarbonImmutable::parse('2027-01-01 06:29:59', 'Asia/Jakarta'));
        $this->artisan('trip:complete-due')->assertSuccessful();
        $this->assertSame('belum', $firstDay->fresh()->status);
        $this->travelTo(CarbonImmutable::parse('2027-01-01 06:30:00', 'Asia/Jakarta'));
        $this->artisan('trip:complete-due')->assertSuccessful();
        $this->assertSame('selesai', $firstDay->fresh()->status);

        $this->travelTo(CarbonImmutable::parse('2027-01-03 11:59:59', 'Asia/Jakarta'));
        $this->artisan('trip:complete-due')->assertSuccessful();
        $this->assertSame('belum', $activity->fresh()->status);

        $this->travelTo(CarbonImmutable::parse('2027-01-03 12:00:00', 'Asia/Jakarta'));
        $this->artisan('trip:complete-due')->assertSuccessful();
        $this->assertSame('selesai', $activity->fresh()->status);
        $this->assertSame('belum', $noEnd->fresh()->status);
        $checklist = $activity->checklist()->firstOrFail();
        $this->assertTrue($checklist->is_checked);
        $this->assertSame('system', $checklist->change_source);
        $this->assertNull($checklist->changed_by);
        $this->assertNotNull($checklist->changed_at);

        $this->travel(2)->minutes();
        $this->artisan('trip:complete-due')->assertSuccessful();
        $this->assertTrue($checklist->changed_at->equalTo($checklist->fresh()->changed_at));
        $this->actingAs(User::factory()->create(['can_check_activities' => true]))->patchJson(route('rundown.checklist', $activity), ['is_checked' => false])->assertUnprocessable();
        $this->assertSame('selesai', $activity->fresh()->status);

        $admin = User::factory()->create();
        $admin->forceFill(['role' => 'admin'])->save();
        $this->actingAs($admin)->put(route('admin.rundown.update', $activity), [
            'trip_day_id' => $activity->trip_day_id,
            'name' => $activity->name,
            'start_time' => '08:00',
            'end_time' => '12:00',
            'status' => 'belum',
            'sort_order' => $activity->sort_order,
        ])->assertSessionHasErrors('status');
        $this->assertSame('selesai', $activity->fresh()->status);
    }

    public function test_scheduler_completes_start_only_activity_when_the_next_activity_starts(): void
    {
        $day = Trip::firstOrFail()->days()->where('day_number', '>', 0)->firstOrFail();
        $breakfast = $day->activities()->create([
            'name' => 'Sarapan',
            'start_time' => '07:00',
            'sort_order' => 100,
            'status' => 'belum',
        ]);
        $departure = $day->activities()->create([
            'name' => 'Berangkat',
            'start_time' => '08:00',
            'sort_order' => 101,
            'status' => 'belum',
        ]);

        $this->travelTo(CarbonImmutable::parse('2027-01-01 07:59:59', 'Asia/Jakarta'));
        $this->artisan('trip:complete-due')->assertSuccessful();
        $this->assertSame('belum', $breakfast->fresh()->status);

        $this->travelTo(CarbonImmutable::parse('2027-01-01 08:00:00', 'Asia/Jakarta'));
        $this->artisan('trip:complete-due')->assertSuccessful();

        $this->assertSame('selesai', $breakfast->fresh()->status);
        $this->assertSame('belum', $departure->fresh()->status);
        $this->assertSame('system', $breakfast->checklist()->firstOrFail()->change_source);
    }

    public function test_admin_grants_and_revokes_checklist_access_for_specific_users(): void
    {
        $participant = User::factory()->create();
        $other = User::factory()->create();
        $admin = User::factory()->create();
        $admin->forceFill(['role' => 'admin'])->save();
        $activity = Activity::where('name', 'Berkumpul di rumah Bapak Iwan')->firstOrFail();
        $accessUrl = route('admin.checklist-access.update', $participant);
        $checkUrl = route('rundown.checklist', $activity);

        $this->actingAs($participant)->get(route('rundown.index'))->assertInertia(fn (Assert $page) => $page
            ->where('trip.canCheck', false)->has('trip.checklistUsers', 0)->etc());
        $this->actingAs($participant)->patchJson($checkUrl, ['is_checked' => true])->assertForbidden();
        $this->actingAs($participant)->patch($accessUrl, ['can_check_activities' => true])->assertForbidden();
        $this->actingAs($admin)->get(route('rundown.index'))->assertInertia(fn (Assert $page) => $page
            ->where('trip.canCheck', true)->has('trip.checklistUsers', 3)->etc());
        $this->actingAs($admin)->patch($accessUrl, ['can_check_activities' => true])->assertRedirect(route('rundown.index'));
        $this->assertTrue($participant->fresh()->can_check_activities);
        $this->assertFalse($other->fresh()->can_check_activities);
        $this->actingAs($participant->fresh())->get(route('rundown.index'))->assertInertia(fn (Assert $page) => $page->where('trip.canCheck', true)->etc());
        $this->actingAs($participant->fresh())->patchJson($checkUrl, ['is_checked' => true])->assertOk();
        $this->actingAs($other)->patchJson($checkUrl, ['is_checked' => false])->assertForbidden();
        $this->actingAs($admin)->patch($accessUrl, ['can_check_activities' => false])->assertRedirect();
        $this->actingAs($participant->fresh())->get(route('rundown.index'))->assertInertia(fn (Assert $page) => $page->where('trip.canCheck', false)->etc());
        $this->actingAs($participant->fresh())->patchJson($checkUrl, ['is_checked' => false])->assertForbidden();
        $this->actingAs($admin)->patchJson($checkUrl, ['is_checked' => false])->assertOk();
        $this->assertSame('belum', $activity->fresh()->status);
        $this->actingAs($admin)->patch(route('admin.checklist-access.update', $admin), ['can_check_activities' => false])->assertSessionHasErrors('can_check_activities');
    }
}
