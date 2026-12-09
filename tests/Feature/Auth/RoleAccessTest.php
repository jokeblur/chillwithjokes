<?php

namespace Tests\Feature\Auth;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Gate;
use Tests\TestCase;

class RoleAccessTest extends TestCase
{
    use RefreshDatabase;

    public function test_admin_route_requires_authentication_and_admin_role(): void
    {
        $this->get(route('admin.home'))->assertRedirect(route('login'));

        $participant = User::factory()->create();
        $this->actingAs($participant)->get(route('admin.home'))->assertForbidden();
        $this->assertFalse(Gate::forUser($participant)->allows('manage-trip'));

        $admin = User::factory()->create();
        $admin->forceFill(['role' => 'admin'])->save();
        $this->actingAs($admin)->get(route('admin.home'))->assertRedirect('/dashboard');
        $this->assertTrue(Gate::forUser($admin)->allows('manage-trip'));
    }

    public function test_approved_admin_does_not_need_email_verification(): void
    {
        $admin = User::factory()->unverified()->create();
        $admin->forceFill(['role' => 'admin'])->save();

        $this->actingAs($admin)->get(route('admin.home'))->assertRedirect('/dashboard');
    }

    public function test_profile_update_cannot_change_role(): void
    {
        $user = User::factory()->create();

        $this->actingAs($user)->patch(route('profile.update'), [
            'name' => $user->name,
            'email' => $user->email,
            'role' => 'admin',
            'can_check_activities' => true,
        ])->assertSessionHasNoErrors();

        $this->assertSame('peserta', $user->fresh()->role);
        $this->assertFalse($user->fresh()->can_check_activities);
    }

    public function test_admin_can_be_assigned_only_to_an_existing_account(): void
    {
        $user = User::factory()->create(['email' => 'user@example.com', 'is_approved' => false]);

        $this->artisan('trip:make-admin', ['email' => 'missing@example.com'])->assertFailed();
        $this->assertSame('peserta', $user->fresh()->role);

        $this->artisan('trip:make-admin', ['email' => 'USER@example.com'])->assertSuccessful();
        $this->assertSame('admin', $user->fresh()->role);
        $this->assertTrue($user->fresh()->is_approved);
        $this->artisan('trip:make-admin', ['email' => $user->email])->assertSuccessful();
    }
}
