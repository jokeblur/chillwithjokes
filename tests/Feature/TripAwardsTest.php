<?php

namespace Tests\Feature;

use App\Models\Trip;
use App\Models\User;
use App\Services\TripAwards;
use Carbon\CarbonImmutable;
use Database\Seeders\PackingSeeder;
use Database\Seeders\TripSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\URL;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class TripAwardsTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->travelTo(CarbonImmutable::parse('2026-12-30 10:00', 'Asia/Jakarta'));
        $this->seed([TripSeeder::class, PackingSeeder::class]);
    }

    public function test_awards_publish_at_return_time_with_ties_certificates_and_frozen_results(): void
    {
        $trip = Trip::firstOrFail();
        $day = $trip->days()->where('day_number', 4)->firstOrFail();
        $day->activities()->where('name', 'Berangkat pulang')->firstOrFail()->update(['start_time' => '09:00']);
        $one = User::factory()->create(['name' => 'Satu']);
        $two = User::factory()->create(['name' => 'Dua']);
        $trip->participants()->create(['name' => 'Satu', 'user_id' => $one->id]);
        $trip->participants()->create(['name' => 'Dua', 'user_id' => $two->id]);
        $trip->participants()->create(['name' => 'Tanpa akun']);
        $item = $trip->packingCategories()->firstOrFail()->items()->firstOrFail();

        foreach ([$one, $two] as $user) {
            $this->actingAs($user)->get(route('dashboard'))->assertOk();
            $this->patchJson(route('packing.personal.check', $item), ['is_checked' => true])->assertOk();
            for ($i = 1; $i <= 4; $i++) {
                $day->galleries()->create(['user_id' => $user->id, 'uploader_name' => $user->name, 'path' => "{$user->id}-{$i}.jpg"]);
            }
        }
        $this->travelTo(CarbonImmutable::parse('2027-01-04 08:59:59', 'Asia/Jakarta'));
        app(TripAwards::class)->publishIfDue($trip);
        $this->assertDatabaseCount('trip_award_announcements', 0);
        $this->travelTo(CarbonImmutable::parse('2027-01-04 09:00:00', 'Asia/Jakarta'));
        app(TripAwards::class)->publishIfDue($trip);
        $this->assertDatabaseCount('trip_award_announcements', 1);
        $this->assertDatabaseCount('trip_award_certificates', 3);
        $first = DB::table('trip_award_certificates')->where('participant_name', 'Satu')->first();
        $second = DB::table('trip_award_certificates')->where('participant_name', 'Dua')->first();
        $ordinary = DB::table('trip_award_certificates')->where('participant_name', 'Tanpa akun')->first();
        $this->assertSame(5, $first->active_score);
        $this->assertSame(1, $first->packing_score);
        $this->assertSame(3, $first->gallery_score);
        $this->assertSame(['Si Paling Aktif', 'Si Paling Siap', 'Si Paling Eksis'], json_decode($first->awards, true));
        $this->assertSame($first->awards, $second->awards);
        $this->assertSame(['Si Paling Biasa'], json_decode($ordinary->awards, true));

        $this->actingAs($one)->patchJson(route('packing.personal.check', $item), ['is_checked' => false])->assertOk();
        $trip->participants()->where('name', 'Satu')->firstOrFail()->update(['name' => 'Diubah']);
        app(TripAwards::class)->publishIfDue($trip);
        $this->assertSame($first->awards, DB::table('trip_award_certificates')->where('id', $first->id)->value('awards'));
        $this->assertDatabaseHas('trip_award_certificates', ['id' => $first->id, 'participant_name' => 'Satu', 'packing_score' => 1]);
        $this->get(route('awards.certificate', $first->id))->assertInertia(fn (Assert $page) => $page->where('certificate.name', 'Satu')->where('certificate.awards.0', 'Si Paling Aktif')->etc());
        $this->get(route('dashboard'))->assertInertia(fn (Assert $page) => $page
            ->where('trip.awardWinners.Si Paling Aktif', ['Dua', 'Satu'])
            ->where('trip.awardWinners.Si Paling Siap', ['Dua', 'Satu'])->etc());

        auth()->logout();
        $this->addPeekQuestion($trip);
        $this->post(route('peek.enter'), ['answer' => 'jawaban', 'challenge' => $this->peekChallenge()])->assertRedirect();
        $this->get(route('awards.index'))->assertInertia(fn (Assert $page) => $page->has('certificates', 3)->etc());
        $this->get(route('awards.certificate', $first->id))->assertOk();
    }

    public function test_missing_or_ambiguous_return_time_does_not_publish(): void
    {
        $trip = Trip::firstOrFail();
        $this->travelTo(CarbonImmutable::parse('2027-01-04 15:00', 'Asia/Jakarta'));
        app(TripAwards::class)->publishIfDue($trip);
        $this->assertDatabaseCount('trip_award_announcements', 0);
        $day = $trip->days()->where('day_number', 4)->firstOrFail();
        $day->activities()->where('name', 'Berangkat pulang')->update(['start_time' => '09:00']);
        $day->activities()->create(['name' => 'Berangkat pulang', 'start_time' => '10:00', 'sort_order' => 100, 'status' => 'belum']);
        app(TripAwards::class)->publishIfDue($trip);
        $this->assertDatabaseCount('trip_award_announcements', 0);
    }

    public function test_signed_certificate_link_is_public_and_protected_from_tampering(): void
    {
        $trip = Trip::firstOrFail();
        $trip->participants()->create(['name' => 'Peserta Story']);
        $trip->days()->where('day_number', 4)->firstOrFail()->activities()
            ->where('name', 'Berangkat pulang')->update(['start_time' => '09:00']);
        $this->travelTo(CarbonImmutable::parse('2027-01-04 09:00', 'Asia/Jakarta'));
        app(TripAwards::class)->publishIfDue($trip);
        $certificate = DB::table('trip_award_certificates')->firstOrFail();
        $shareUrl = URL::signedRoute('awards.certificate.share', ['id' => $certificate->id]);

        $this->actingAs(User::factory()->create())->get(route('awards.certificate', $certificate->id))
            ->assertInertia(fn (Assert $page) => $page
                ->where('certificate.name', 'Peserta Story')
                ->where('certificate.shareUrl', $shareUrl)
                ->etc());
        auth()->logout();

        $this->get($shareUrl)->assertOk()->assertInertia(fn (Assert $page) => $page
            ->where('certificate.name', 'Peserta Story')
            ->etc());
        $this->get(route('awards.certificate.share', ['id' => $certificate->id]))
            ->assertForbidden();
        $tamperedUrl = str_replace(
            "/{$certificate->id}/bagikan?",
            '/'.($certificate->id + 1).'/bagikan?',
            $shareUrl,
        );
        $this->get($tamperedUrl)->assertForbidden();
    }

    public function test_personal_packing_and_account_linking_are_scoped_and_approved(): void
    {
        $trip = Trip::firstOrFail();
        $item = $trip->packingCategories()->firstOrFail()->items()->firstOrFail();
        $admin = User::factory()->create(['role' => 'admin']);
        $user = User::factory()->create();
        $other = User::factory()->create(['is_approved' => false]);
        $this->patchJson(route('packing.personal.check', $item), ['is_checked' => true])->assertUnauthorized();
        $this->actingAs($user)->patchJson(route('packing.personal.check', $item), ['is_checked' => true])->assertOk();
        $this->assertDatabaseHas('personal_packing_checks', ['packing_item_id' => $item->id, 'user_id' => $user->id, 'is_checked' => true]);
        $this->assertDatabaseCount('packing_checklists', 0);
        $this->actingAs($admin)->post(route('admin.trip-details.store', 'participants'), ['name' => 'A', 'user_id' => $other->id])->assertSessionHasErrors('user_id');
        $this->post(route('admin.trip-details.store', 'participants'), ['name' => 'A', 'user_id' => $user->id])->assertRedirect();
        $this->post(route('admin.trip-details.store', 'participants'), ['name' => 'B', 'user_id' => $user->id])->assertSessionHasErrors('user_id');
    }

    public function test_active_days_are_unique_and_scheduled_publication_needs_no_visitor(): void
    {
        $trip = Trip::firstOrFail();
        $user = User::factory()->create();
        $trip->participants()->create(['name' => 'Peserta', 'user_id' => $user->id]);
        $this->actingAs($user)->get(route('dashboard'))->assertOk();
        $this->get(route('rundown.index'))->assertOk();
        $this->assertDatabaseCount('trip_active_days', 1);
        $day = $trip->days()->where('day_number', 4)->firstOrFail();
        $day->activities()->where('name', 'Berangkat pulang')->update(['start_time' => '09:00']);
        $this->travelTo(CarbonImmutable::parse('2027-01-04 09:00', 'Asia/Jakarta'));
        $this->artisan('schedule:run')->assertSuccessful();
        $this->assertDatabaseCount('trip_award_announcements', 1);
        $this->assertDatabaseHas('trip_award_certificates', ['participant_name' => 'Peserta', 'active_score' => 1]);
    }

    public function test_only_admin_can_rename_the_hero_and_existing_certificates_use_the_latest_name(): void
    {
        $trip = Trip::firstOrFail();
        $trip->participants()->create(['name' => 'Peserta']);
        $trip->days()->where('day_number', 4)->firstOrFail()->activities()
            ->where('name', 'Berangkat pulang')->update(['start_time' => '09:00']);
        $url = route('admin.trip-name.update');

        $this->patchJson($url, ['name' => 'Nama baru'])->assertUnauthorized();
        $this->actingAs(User::factory()->create())->patch($url, ['name' => 'Nama baru'])->assertForbidden();
        $this->actingAs(User::factory()->create(['role' => 'admin', 'is_approved' => false]))
            ->patchJson($url, ['name' => 'Nama baru'])->assertForbidden();
        $this->actingAs(User::factory()->create(['role' => 'admin']))
            ->patch($url, ['name' => '   '])->assertSessionHasErrors('name');
        $this->patch($url, ['name' => str_repeat('a', 256)])->assertSessionHasErrors('name');
        $this->patch($url, ['name' => 'Gathering Baru'])->assertRedirect(route('dashboard'));
        $this->get(route('dashboard'))->assertInertia(fn (Assert $page) => $page->where('trip.name', 'Gathering Baru')->etc());
        $this->get(route('home'))->assertInertia(fn (Assert $page) => $page->where('trip.name', 'Gathering Baru')->etc());

        $this->travelTo(CarbonImmutable::parse('2027-01-04 09:00', 'Asia/Jakarta'));
        app(TripAwards::class)->publishIfDue($trip);
        $certificate = DB::table('trip_award_certificates')->where('participant_name', 'Peserta')->first();
        $this->get(route('awards.certificate', $certificate->id))
            ->assertInertia(fn (Assert $page) => $page->where('certificate.tripName', 'Gathering Baru')->etc());

        $this->patch($url, ['name' => 'Gathering Terbaru'])->assertRedirect(route('dashboard'));
        $this->get(route('awards.certificate', $certificate->id))->assertInertia(fn (Assert $page) => $page
            ->where('certificate.tripName', 'Gathering Terbaru')
            ->where('certificate.name', 'Peserta')
            ->where('certificate.awards.0', 'Si Paling Biasa')->etc());
        $this->get(route('awards.index'))->assertInertia(fn (Assert $page) => $page
            ->where('announcement.tripName', 'Gathering Terbaru')->etc());
    }

    public function test_only_admin_can_preview_the_default_certificate_before_publication(): void
    {
        $admin = User::factory()->create(['role' => 'admin']);
        $this->actingAs($admin)
            ->get(route('admin.certificates.preview'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('preview', true)
                ->where('certificate.name', 'Contoh Nama Peserta')
                ->where('certificate.tripName', 'TRIP AWAL TAHUN 2027')
                ->has('certificate.awards', 2)
                ->etc());
        $this->assertDatabaseCount('trip_award_announcements', 0);

        $participant = User::factory()->create();
        $this->actingAs($participant)
            ->get(route('admin.certificates.preview'))
            ->assertForbidden();
    }

    public function test_certificate_photo_tracks_admin_edits_to_the_participant_profile(): void
    {
        Storage::fake('public');
        $trip = Trip::firstOrFail();
        $participant = $trip->participants()->create(['name' => 'Peserta Berfoto']);
        $day = $trip->days()->where('day_number', 4)->firstOrFail();
        $day->activities()->where('name', 'Berangkat pulang')->firstOrFail()
            ->update(['start_time' => '09:00']);
        $photoContent = base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/r4sAAAAASUVORK5CYII=', true);
        $photo = fn (string $name) => UploadedFile::fake()->createWithContent($name, $photoContent);
        $admin = User::factory()->create(['role' => 'admin']);
        $url = route('admin.trip-details.update', ['kind' => 'participants', 'id' => $participant->id]);

        $this->actingAs($admin)->put($url, [
            'name' => $participant->name,
            'photo' => $photo('peserta.png'),
        ])->assertRedirect(route('trip-info.index'));
        $firstPhotoPath = $participant->fresh()->photo_path;
        $this->assertNotNull($firstPhotoPath);

        $this->travelTo(CarbonImmutable::parse('2027-01-04 09:00', 'Asia/Jakarta'));
        app(TripAwards::class)->publishIfDue($trip);
        $certificate = DB::table('trip_award_certificates')->where('participant_id', $participant->id)->firstOrFail();
        $this->assertSame($firstPhotoPath, $certificate->photo_path);
        $this->get(route('awards.certificate', $certificate->id))
            ->assertInertia(fn (Assert $page) => $page
                ->where('certificate.photoUrl', Storage::disk('public')->url($firstPhotoPath))
                ->etc());

        $this->put($url, [
            'name' => $participant->name,
            'photo' => $photo('peserta-baru.png'),
        ])->assertRedirect(route('trip-info.index'));
        $newPhotoPath = $participant->fresh()->photo_path;
        $this->assertNotSame($firstPhotoPath, $newPhotoPath);
        $this->assertSame($newPhotoPath, DB::table('trip_award_certificates')->where('id', $certificate->id)->value('photo_path'));
        Storage::disk('public')->assertMissing($firstPhotoPath);

        $this->put($url, [
            'name' => $participant->name,
            'remove_photo' => true,
        ])->assertRedirect(route('trip-info.index'));
        $this->assertNull(DB::table('trip_award_certificates')->where('id', $certificate->id)->value('photo_path'));
        Storage::disk('public')->assertMissing($newPhotoPath);
        $this->get(route('awards.certificate', $certificate->id))
            ->assertInertia(fn (Assert $page) => $page
                ->where('certificate.photoUrl', null)
                ->etc());
    }
}
