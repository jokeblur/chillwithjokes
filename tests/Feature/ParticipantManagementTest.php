<?php

namespace Tests\Feature;

use App\Models\Gallery;
use App\Models\Trip;
use App\Models\User;
use Database\Seeders\TripSeeder;
use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Notification;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class ParticipantManagementTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(TripSeeder::class);
    }

    private function admin(): User
    {
        return User::factory()->create(['role' => 'admin']);
    }

    private function participant(array $attributes = []): User
    {
        return User::factory()->create(['role' => 'peserta', ...$attributes]);
    }

    public function test_only_admin_can_view_participant_management(): void
    {
        $participant = $this->participant();
        $this->actingAs($participant)->get(route('admin.participants.index'))->assertForbidden();

        $admin = $this->admin();
        $this->actingAs($admin)->get(route('admin.participants.index'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('admin/participants')
                ->where('participants.total', 1)
                ->where('participants.data.0.email', $participant->email)
                ->where('participants.data.0.canSubmitQuizQuestions', false)
                ->etc());
    }

    public function test_admin_can_send_a_password_reset_email_to_a_participant(): void
    {
        Notification::fake();
        $participant = $this->participant();

        $this->actingAs($this->admin())
            ->post(route('admin.participants.password-reset', $participant))
            ->assertRedirect(route('admin.participants.index'));

        Notification::assertSentTo($participant, ResetPassword::class);
    }

    public function test_deactivated_participants_cannot_use_existing_sessions_or_password_login(): void
    {
        $admin = $this->admin();
        $participant = $this->participant();

        $this->actingAs($admin)
            ->patch(route('admin.participants.status', $participant), ['is_active' => false])
            ->assertRedirect(route('admin.participants.index'));
        $this->assertFalse($participant->fresh()->is_active);

        $this->actingAs($participant->fresh())
            ->get(route('dashboard'))
            ->assertRedirect(route('login'))
            ->assertSessionHasErrors('email');
        $this->assertGuest();

        $this->post(route('login.store'), [
            'email' => $participant->email,
            'password' => 'password',
        ])->assertSessionHasErrors('email');
        $this->assertGuest();
    }

    public function test_deleting_a_participant_preserves_trip_content_and_releases_email(): void
    {
        $participant = $this->participant();
        $email = $participant->email;
        $gallery = Gallery::create([
            'trip_day_id' => Trip::firstOrFail()->days()->where('day_number', '>', 0)->firstOrFail()->id,
            'user_id' => $participant->id,
            'uploader_name' => $participant->name,
            'path' => 'gallery/participant-history.jpg',
        ]);

        $this->actingAs($this->admin())
            ->delete(route('admin.participants.destroy', $participant))
            ->assertRedirect(route('admin.participants.index'));

        $this->assertSoftDeleted('users', ['id' => $participant->id]);
        $this->assertDatabaseHas('galleries', [
            'id' => $gallery->id,
            'user_id' => $participant->id,
            'uploader_name' => $participant->name,
        ]);
        $this->assertNotSame($email, User::withTrashed()->findOrFail($participant->id)->email);

        $replacement = $this->participant(['email' => $email]);
        $this->assertDatabaseHas('users', ['id' => $replacement->id, 'email' => $email]);
    }

    public function test_admin_accounts_cannot_be_deleted_through_participant_management(): void
    {
        $otherAdmin = $this->admin();

        $this->actingAs($this->admin())
            ->delete(route('admin.participants.destroy', $otherAdmin))
            ->assertNotFound();

        $this->assertDatabaseHas('users', ['id' => $otherAdmin->id, 'deleted_at' => null]);
    }
}
