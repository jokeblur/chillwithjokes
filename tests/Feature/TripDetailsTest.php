<?php

namespace Tests\Feature;

use App\Models\Competition;
use App\Models\CompetitionResult;
use App\Models\PicAssignment;
use App\Models\Trip;
use App\Models\User;
use Database\Seeders\TripDetailsSeeder;
use Database\Seeders\TripSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class TripDetailsTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed([TripSeeder::class, TripDetailsSeeder::class]);
    }

    private function admin(): User
    {
        $user = User::factory()->create();
        $user->forceFill(['role' => 'admin'])->save();

        return $user;
    }

    public function test_seed_is_idempotent_and_preserves_edits(): void
    {
        $trip = Trip::firstOrFail();
        $trip->accommodations()->firstOrFail()->update(['name' => 'Penginapan baru']);
        $this->seed(TripDetailsSeeder::class);
        $this->assertSame(3, $trip->accommodations()->count());
        $this->assertSame(13, $trip->supplies()->count());
        $this->assertDatabaseHas('accommodations', ['name' => 'Penginapan baru']);
    }

    public function test_admin_can_upload_replace_and_delete_accommodation_photos(): void
    {
        $trip = Trip::firstOrFail();
        Storage::fake('public');
        $this->actingAs($this->admin());
        $photoContent = base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/r4sAAAAASUVORK5CYII=', true);
        $this->assertIsString($photoContent);
        $photo = fn (string $name) => UploadedFile::fake()->createWithContent($name, $photoContent);

        $this->post(route('admin.trip-details.store', 'accommodations'), [
            'name' => 'Penginapan berfoto',
            'photo' => $photo('penginapan.png'),
        ])->assertRedirect(route('trip-info.index'));

        $stay = $trip->accommodations()->where('name', 'Penginapan berfoto')->firstOrFail();
        $oldPhotoPath = $stay->photo_path;
        $this->assertNotNull($oldPhotoPath);
        Storage::disk('public')->assertExists($oldPhotoPath);

        $this->get(route('dashboard'))->assertInertia(fn (Assert $page) => $page
            ->where('trip.accommodations.3.photoUrl', Storage::disk('public')->url($oldPhotoPath))
            ->etc());
        $this->get(route('trip-info.index'))->assertInertia(fn (Assert $page) => $page
            ->where('trip.accommodations.3.photo_url', Storage::disk('public')->url($oldPhotoPath))
            ->etc());

        $this->put(route('admin.trip-details.update', ['kind' => 'accommodations', 'id' => $stay->id]), [
            'name' => 'Penginapan berfoto',
            'photo' => $photo('penginapan-baru.png'),
        ])->assertRedirect(route('trip-info.index'));

        $newPhotoPath = $stay->refresh()->photo_path;
        $this->assertNotNull($newPhotoPath);
        $this->assertNotSame($oldPhotoPath, $newPhotoPath);
        Storage::disk('public')->assertMissing($oldPhotoPath);
        Storage::disk('public')->assertExists($newPhotoPath);

        $this->delete(route('admin.trip-details.destroy', ['kind' => 'accommodations', 'id' => $stay->id]))
            ->assertRedirect(route('trip-info.index'));
        Storage::disk('public')->assertMissing($newPhotoPath);
    }

    public function test_admin_can_upload_replace_and_remove_participant_certificate_photos(): void
    {
        $trip = Trip::firstOrFail();
        Storage::fake('public');
        $participant = $trip->participants()->create(['name' => 'Peserta Foto']);
        $photoContent = base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/r4sAAAAASUVORK5CYII=', true);
        $photo = fn (string $name) => UploadedFile::fake()->createWithContent($name, $photoContent);

        $this->actingAs($this->admin())
            ->put(route('admin.trip-details.update', ['kind' => 'participants', 'id' => $participant->id]), [
                'name' => $participant->name,
                'photo' => $photo('peserta.png'),
            ])
            ->assertRedirect(route('trip-info.index'));

        $firstPhotoPath = $participant->fresh()->photo_path;
        $this->assertNotNull($firstPhotoPath);
        Storage::disk('public')->assertExists($firstPhotoPath);
        $this->get(route('trip-info.index'))->assertInertia(fn (Assert $page) => $page
            ->where('trip.participants.0.id', $participant->id)
            ->where('trip.participants.0.photo_url', Storage::disk('public')->url($firstPhotoPath))
            ->etc());

        $this->put(route('admin.trip-details.update', ['kind' => 'participants', 'id' => $participant->id]), [
            'name' => $participant->name,
            'photo' => $photo('peserta-baru.png'),
        ])->assertRedirect(route('trip-info.index'));

        $newPhotoPath = $participant->fresh()->photo_path;
        $this->assertNotSame($firstPhotoPath, $newPhotoPath);
        Storage::disk('public')->assertMissing($firstPhotoPath);
        Storage::disk('public')->assertExists($newPhotoPath);

        $this->put(route('admin.trip-details.update', ['kind' => 'participants', 'id' => $participant->id]), [
            'name' => $participant->name,
            'remove_photo' => true,
        ])->assertRedirect(route('trip-info.index'));

        $this->assertNull($participant->fresh()->photo_path);
        Storage::disk('public')->assertMissing($newPhotoPath);
    }

    public function test_trip_officer_roles_are_available_as_pic_responsibilities(): void
    {
        $trip = Trip::firstOrFail();
        $participant = $trip->participants()->create(['name' => 'Ayu']);
        $responsibilities = ['Ketua Rombongan', 'Sekretaris', 'Bendahara'];

        $this->actingAs($this->admin())
            ->get(route('trip-info.index'))
            ->assertInertia(fn (Assert $page) => $page
                ->where('trip.responsibilities', PicAssignment::RESPONSIBILITIES)
                ->etc());

        foreach ($responsibilities as $responsibility) {
            $this->post(route('admin.trip-details.store', 'pics'), [
                'participant_id' => $participant->id,
                'responsibility' => $responsibility,
            ])->assertRedirect();
        }

        foreach ($responsibilities as $responsibility) {
            $this->assertDatabaseHas('pic_assignments', [
                'participant_id' => $participant->id,
                'responsibility' => $responsibility,
            ]);
        }
    }

    public function test_admin_can_see_linked_app_accounts_for_trip_participants(): void
    {
        $trip = Trip::firstOrFail();
        $linkedUser = User::factory()->create([
            'name' => 'Ayu Aplikasi',
            'email' => 'ayu-aplikasi@example.test',
        ]);
        $trip->participants()->create(['name' => 'A Peserta', 'user_id' => $linkedUser->id]);
        $trip->participants()->create(['name' => 'B Peserta']);

        $this->actingAs($this->admin())
            ->get(route('trip-info.index'))
            ->assertInertia(fn (Assert $page) => $page
                ->where('trip.participants.0.linked_account', [
                    'name' => 'Ayu Aplikasi',
                    'email' => 'ayu-aplikasi@example.test',
                ])
                ->where('trip.participants.1.linked_account', null)
                ->etc());

        $this->actingAs(User::factory()->create())
            ->get(route('trip-info.index'))
            ->assertInertia(fn (Assert $page) => $page
                ->missing('trip.participants.1.linked_account')
                ->etc());
    }

    public function test_peek_guests_receive_no_private_details_but_signed_in_users_do(): void
    {
        $trip = Trip::firstOrFail();
        $this->addPeekQuestion($trip);
        $person = $trip->participants()->create(['name' => 'Ayu', 'phone' => '081111', 'notes' => 'catatan rahasia']);
        $trip->picAssignments()->create(['participant_id' => $person->id, 'responsibility' => 'Konsumsi']);
        $trip->accommodations()->orderBy('id')->firstOrFail()->update(['phone' => '082222', 'price' => 100, 'booking_info' => 'booking rahasia', 'notes' => 'catatan rahasia']);
        $this->get(route('trip-info.index'))->assertRedirect(route('home'));
        $this->post(route('peek.enter'), ['answer' => 'jawaban', 'challenge' => $this->peekChallenge()])->assertRedirect();
        $this->get(route('trip-info.index'))->assertOk()->assertDontSee('081111')->assertDontSee('082222')->assertDontSee('booking rahasia')->assertDontSee('catatan rahasia')->assertInertia(fn (Assert $page) => $page
            ->where('trip.participants.0.phone', null)->where('trip.pics.0.phone', null)->where('trip.accommodations.0.price', null)->etc());
        $this->get(route('dashboard'))->assertOk()->assertDontSee('082222')->assertInertia(fn (Assert $page) => $page->has('trip.accommodations', 3)->etc());
        $this->actingAs(User::factory()->create())->get(route('trip-info.index'))->assertInertia(fn (Assert $page) => $page
            ->where('trip.participants.0.phone', '081111')->where('trip.accommodations.0.booking_info', 'booking rahasia')->etc());
    }

    public function test_only_admin_manages_trip_records_and_related_ids_are_scoped(): void
    {
        $trip = Trip::firstOrFail();
        $other = Trip::create(['slug' => 'other', 'name' => 'Other', 'start_date' => '2027-01-01', 'end_date' => '2027-01-02']);
        $foreign = $other->participants()->create(['name' => 'Other']);
        $this->post(route('admin.trip-details.store', 'participants'), ['name' => 'A'])->assertRedirect(route('login'));
        $this->actingAs(User::factory()->create())->post(route('admin.trip-details.store', 'participants'), ['name' => 'A'])->assertForbidden();
        $this->actingAs($this->admin());
        $this->post(route('admin.trip-details.store', 'pics'), ['participant_id' => $foreign->id, 'responsibility' => 'Konsumsi'])->assertSessionHasErrors('participant_id');
        $this->post(route('admin.trip-details.store', 'competitions'), ['name' => 'Lomba', 'participants' => [$foreign->id]])->assertSessionHasErrors('participants.0');
        $this->post(route('admin.trip-details.store', 'supplies'), ['name' => 'X', 'status' => 'belum', 'participant_id' => $foreign->id])->assertSessionHasErrors('participant_id');
        $this->put(route('admin.trip-details.update', ['kind' => 'participants', 'id' => $foreign->id]), ['name' => 'A'])->assertNotFound();
        $this->post(route('admin.trip-details.store', 'accommodations'), ['name' => 'X', 'check_in' => '2027-01-03', 'check_out' => '2027-01-02'])->assertSessionHasErrors('check_out');
        $this->post(route('admin.trip-details.store', 'supplies'), ['name' => 'X', 'status' => 'dibeli', 'quantity' => -1])->assertSessionHasErrors('quantity');
        $this->post(route('admin.trip-details.store', 'participants'), ['name' => 'Ayu', 'phone' => '081'])->assertRedirect(route('trip-info.index'));
        $person = $trip->participants()->where('name', 'Ayu')->firstOrFail();
        $this->post(route('admin.trip-details.store', 'pics'), ['participant_id' => $person->id, 'responsibility' => 'Konsumsi'])->assertRedirect();
        $this->post(route('admin.trip-details.store', 'accommodations'), ['name' => 'Hotel', 'price' => '25.50'])->assertRedirect();
        $this->post(route('admin.trip-details.store', 'supplies'), ['name' => 'Piring baru', 'status' => 'dibeli', 'participant_id' => $person->id])->assertRedirect();
        $pic = $trip->picAssignments()->firstOrFail();
        $stay = $trip->accommodations()->where('name', 'Hotel')->firstOrFail();
        $supply = $trip->supplies()->where('name', 'Piring baru')->firstOrFail();
        $this->put(route('admin.trip-details.update', ['kind' => 'pics', 'id' => $pic->id]), ['participant_id' => $person->id, 'responsibility' => 'Dokumentasi'])->assertRedirect();
        $this->put(route('admin.trip-details.update', ['kind' => 'accommodations', 'id' => $stay->id]), ['name' => 'Hotel revisi'])->assertRedirect();
        $this->put(route('admin.trip-details.update', ['kind' => 'supplies', 'id' => $supply->id]), ['name' => 'Piring revisi', 'status' => 'belum'])->assertRedirect();
        $this->delete(route('admin.trip-details.destroy', ['kind' => 'pics', 'id' => $pic->id]))->assertRedirect();
        $this->delete(route('admin.trip-details.destroy', ['kind' => 'accommodations', 'id' => $stay->id]))->assertRedirect();
        $this->delete(route('admin.trip-details.destroy', ['kind' => 'supplies', 'id' => $supply->id]))->assertRedirect();
        $this->assertDatabaseMissing('pic_assignments', ['id' => $pic->id]);
        $this->assertDatabaseMissing('accommodations', ['id' => $stay->id]);
        $this->assertDatabaseMissing('supplies', ['id' => $supply->id]);
        $this->put(route('admin.trip-details.update', ['kind' => 'participants', 'id' => $person->id]), ['name' => 'Ayu baru'])->assertRedirect();
        $this->assertDatabaseHas('participants', ['id' => $person->id, 'name' => 'Ayu baru']);
        $this->delete(route('admin.trip-details.destroy', ['kind' => 'participants', 'id' => $person->id]))->assertRedirect();
        $this->assertDatabaseMissing('participants', ['id' => $person->id]);
    }

    public function test_competition_supports_multiple_results_and_protects_recorded_winners(): void
    {
        $trip = Trip::firstOrFail();
        $first = $trip->participants()->create(['name' => 'A']);
        $second = $trip->participants()->create(['name' => 'B']);
        $third = $trip->participants()->create(['name' => 'C']);
        $this->actingAs($this->admin());
        $data = ['name' => 'Balap', 'scheduled_date' => '2027-01-02', 'scheduled_time' => null, 'participants' => [$first->id, $second->id]];
        $this->post(route('admin.trip-details.store', 'competitions'), $data)->assertRedirect();
        $competition = Competition::firstOrFail();
        $base = ['competition' => $competition->id];
        $this->post(route('admin.competition-results.store', $base), ['participant_id' => $first->id, 'rank' => 1, 'prize' => 'Hadiah A'])->assertRedirect();
        $this->post(route('admin.competition-results.store', $base), ['participant_id' => $second->id, 'rank' => 2, 'prize' => 'Hadiah B'])->assertRedirect();
        $this->assertSame(2, CompetitionResult::count());
        $this->post(route('admin.competition-results.store', $base), ['participant_id' => $third->id, 'rank' => 3])->assertSessionHasErrors('participant_id');
        $this->post(route('admin.competition-results.store', $base), ['participant_id' => $second->id, 'rank' => 1])->assertSessionHasErrors(['rank', 'participant_id']);
        $this->put(route('admin.trip-details.update', ['kind' => 'competitions', 'id' => $competition->id]), [...$data, 'participants' => [$first->id]])->assertSessionHasErrors('participants');
        $this->delete(route('admin.trip-details.destroy', ['kind' => 'participants', 'id' => $first->id]))->assertSessionHasErrors('participant');
        $result = CompetitionResult::where('participant_id', $second->id)->firstOrFail();
        $this->put(route('admin.competition-results.update', [...$base, 'result' => $result->id]), ['participant_id' => $second->id, 'rank' => 3])->assertRedirect();
        $this->delete(route('admin.competition-results.destroy', [...$base, 'result' => $result->id]))->assertRedirect();
        $this->put(route('admin.trip-details.update', ['kind' => 'competitions', 'id' => $competition->id]), [...$data, 'participants' => [$first->id]])->assertRedirect();
        $this->assertDatabaseHas('competition_results', ['participant_id' => $first->id, 'rank' => 1]);
    }
}
