<?php

namespace Tests\Feature\Auth;

use App\Models\User;
use Database\Seeders\TripSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Notification;
use Laravel\Fortify\Features;
use Tests\TestCase;

class RegistrationTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        $this->skipUnlessFortifyHas(Features::registration());
    }

    public function test_registration_screen_can_be_rendered()
    {
        $response = $this->get(route('register'));

        $response->assertOk();
    }

    public function test_new_users_can_register()
    {
        $response = $this->post(route('register.store'), [
            'name' => 'Test User',
            'email' => 'test@example.com',
            'password' => 'password',
            'password_confirmation' => 'password',
        ]);

        $this->assertAuthenticated();
        $response->assertCookie(auth()->guard()->getRecallerName());
        $response->assertRedirect(route('dashboard', absolute: false));
    }

    public function test_registration_needs_approval_but_not_email_verification(): void
    {
        $this->seed(TripSeeder::class);
        Notification::fake();
        $this->post(route('register.store'), [
            'name' => 'Peserta baru',
            'email' => 'peserta-baru@example.test',
            'password' => 'password',
            'password_confirmation' => 'password',
        ])->assertRedirect(route('dashboard', absolute: false));

        $this->assertAuthenticated();
        $user = auth()->user()->fresh();
        $this->assertNull($user->email_verified_at);
        $this->assertFalse($user->is_approved);
        Notification::assertNothingSent();
        $this->get(route('verification.notice'))->assertRedirect('/dashboard');
        $this->get(route('dashboard'))->assertRedirect(route('approval.pending'));
        $this->get(route('approval.pending'))->assertOk();

        $admin = User::factory()->create(['role' => 'admin']);
        $this->actingAs($admin)->patch(route('admin.participant-approval.update', $user), [
            'is_approved' => true,
        ])->assertRedirect();
        $this->actingAs($user->fresh())->get(route('dashboard'))->assertOk();
    }

    public function test_registration_cannot_choose_an_admin_role(): void
    {
        $this->post(route('register.store'), [
            'name' => 'Peserta',
            'email' => 'peserta@example.com',
            'password' => 'password',
            'password_confirmation' => 'password',
            'role' => 'admin',
            'can_check_activities' => true,
        ])->assertRedirect(route('dashboard', absolute: false));

        $user = User::where('email', 'peserta@example.com')->firstOrFail();
        $this->assertSame('peserta', $user->role);
        $this->assertFalse($user->can_check_activities);
        $this->assertTrue(Hash::check('password', $user->password));
    }
}
