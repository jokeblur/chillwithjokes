<?php

namespace Tests\Feature;

use App\Models\Activity;
use App\Models\PackingItem;
use App\Models\User;
use Database\Seeders\PackingSeeder;
use Database\Seeders\TripSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Gate;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class UserApprovalTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed([TripSeeder::class, PackingSeeder::class]);
    }

    public function test_new_registration_cannot_approve_itself(): void
    {
        $this->post(route('register.store'), [
            'name' => 'Peserta baru',
            'email' => 'baru@example.test',
            'password' => 'password',
            'password_confirmation' => 'password',
            'is_approved' => true,
        ])->assertRedirect();
        $user = User::where('email', 'baru@example.test')->firstOrFail();
        $this->assertFalse($user->is_approved);
    }

    public function test_migration_preserves_existing_accounts_but_new_accounts_default_to_pending(): void
    {
        $existing = User::factory()->create();
        $migration = require database_path('migrations'.DIRECTORY_SEPARATOR.'2026_12_08_000009_add_approval_to_users.php');
        $migration->down();
        $migration->up();

        $this->assertTrue($existing->fresh()->is_approved);
        $newUser = User::create(['name' => 'Baru', 'email' => 'baru@example.test', 'password' => 'password']);
        $this->assertFalse($newUser->fresh()->is_approved);
    }

    public function test_pending_participant_cannot_access_trip_or_mutate_it_until_approved(): void
    {
        $pending = User::factory()->create(['name' => 'A pending', 'is_approved' => false, 'can_check_activities' => true]);
        $admin = User::factory()->create(['name' => 'Z admin', 'role' => 'admin']);
        $activity = Activity::firstOrFail();
        $item = PackingItem::firstOrFail();

        $this->actingAs($pending);
        $this->get(route('home'))->assertOk();
        $this->get(route('gallery.index'))->assertOk()->assertInertia(fn (Assert $page) => $page->where('canUpload', false)->where('isAdmin', false)->etc());
        $this->get(route('dashboard'))->assertRedirect(route('approval.pending'));
        $this->get(route('rundown.index'))->assertRedirect(route('approval.pending'));
        $this->get(route('packing.index'))->assertRedirect(route('approval.pending'));
        $this->get(route('trip-info.index'))->assertRedirect(route('approval.pending'));
        $this->get(route('approval.pending'))->assertOk();
        $this->patchJson(route('rundown.checklist', $activity), ['is_checked' => true])->assertForbidden();
        $this->patchJson(route('packing.checklist', $item), ['is_checked' => true])->assertForbidden();
        $this->postJson(route('gallery.store'), [])->assertForbidden();
        $this->patchJson(route('admin.participant-approval.update', $pending), [])->assertForbidden();
        $this->assertFalse(Gate::forUser($pending)->allows('check-activities'));

        $other = User::factory()->create(['name' => 'Z participant']);
        $this->actingAs($other)->patch(route('admin.participant-approval.update', $pending))->assertForbidden();
        $this->actingAs($admin)->get(route('rundown.index'))->assertInertia(fn (Assert $page) => $page
            ->where('trip.checklistUsers.0.is_approved', false)->etc());
        $this->actingAs($admin)->patch(route('admin.participant-approval.update', $pending))->assertRedirect(route('rundown.index'));
        $this->assertTrue($pending->fresh()->is_approved);
        $this->actingAs($pending->fresh())->get(route('approval.pending'))->assertRedirect(route('dashboard'));
        $this->actingAs($pending->fresh())->get(route('dashboard'))->assertOk();
        $this->patchJson(route('rundown.checklist', $activity), ['is_checked' => true])->assertOk();
    }
}
