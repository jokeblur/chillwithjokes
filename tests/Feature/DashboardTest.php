<?php

namespace Tests\Feature;

use App\Events\TripDetailsChanged;
use App\Models\Activity;
use App\Models\Trip;
use App\Models\User;
use Carbon\CarbonImmutable;
use Database\Seeders\TripSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class DashboardTest extends TestCase
{
    use RefreshDatabase;

    public function test_guests_without_peek_access_are_redirected_to_the_public_page()
    {
        $response = $this->get(route('dashboard'));
        $response->assertRedirect(route('home'));
    }

    public function test_authenticated_users_can_visit_the_dashboard()
    {
        $user = User::factory()->create();
        $this->actingAs($user);

        $response = $this->get(route('dashboard'));
        $response->assertOk()->assertInertia(fn (Assert $page) => $page->component('dashboard')->where('trip', null));
    }

    public function test_dashboard_shows_saved_progress_and_upcoming_activities(): void
    {
        $this->travelTo(CarbonImmutable::parse('2026-12-30 23:30:00', 'Asia/Jakarta'));
        $this->seed(TripSeeder::class);
        $trip = Trip::where('slug', 'trip-awal-tahun-2027')->firstOrFail();
        $participant = $trip->participants()->create(['name' => 'Ayu', 'phone' => '081234']);
        $trip->picAssignments()->create(['participant_id' => $participant->id, 'responsibility' => 'Transportasi']);
        Activity::where('name', 'Berkumpul di rumah Bapak Iwan')->update(['status' => 'selesai']);
        Activity::where('name', 'Pengecekan peserta dan barang bawaan')->update(['status' => 'berlangsung']);

        $this->actingAs(User::factory()->create())->get(route('dashboard'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('dashboard')
                ->where('trip.name', 'TRIP AWAL TAHUN 2027')
                ->where('trip.countdownDays', 2)
                ->where('trip.period', 'upcoming')
                ->where('trip.durationDays', 4)
                ->where('trip.participantsCount', 1)
                ->where('trip.activitiesCount', 51)
                ->where('trip.completedCount', 1)
                ->where('trip.remainingCount', 50)
                ->where('trip.progress', 2)
                ->has('trip.days', 4)
                ->has('trip.upcoming', 15)
                ->where('trip.upcoming.0.name', 'Berkumpul di rumah Bapak Iwan')
                ->where('trip.upcoming.0.status', 'selesai')
                ->where('trip.upcoming.1.startTime', null)
                ->where('trip.pics.0.name', 'Ayu')
                ->where('trip.pics.0.phone', '081234')
            );
    }

    public function test_dashboard_handles_current_and_finished_trips(): void
    {
        $this->seed(TripSeeder::class);
        $user = User::factory()->create();
        $this->travelTo(CarbonImmutable::parse('2027-01-03 09:00:00', 'Asia/Jakarta'));

        $this->actingAs($user)->get(route('dashboard'))
            ->assertInertia(fn (Assert $page) => $page
                ->where('trip.period', 'ongoing')
                ->where('trip.countdownDays', null)
                ->where('trip.upcoming.3.name', 'Kegiatan off-road')
                ->etc()
            );

        Activity::where('name', 'Kegiatan off-road')->update(['status' => 'berlangsung']);
        $this->actingAs($user)->get(route('dashboard'))
            ->assertInertia(fn (Assert $page) => $page
                ->where('trip.upcoming.3.name', 'Kegiatan off-road')
                ->etc()
            );

        $this->travelTo(CarbonImmutable::parse('2027-01-05 00:00:00', 'Asia/Jakarta'));
        $this->actingAs($user)->get(route('dashboard'))
            ->assertInertia(fn (Assert $page) => $page
                ->where('trip.period', 'finished')
                ->where('trip.countdownDays', null)
                ->has('trip.upcoming', 9)
                ->where('trip.upcoming.0.date', '2027-01-04')
                ->etc()
            );
    }

    public function test_daily_agenda_keeps_automatically_completed_activities_visible_to_every_viewer(): void
    {
        $this->seed(TripSeeder::class);
        $trip = Trip::firstOrFail();
        $activity = $trip->days()->where('day_number', 1)->firstOrFail()->activities()->orderBy('sort_order')->firstOrFail();
        $activity->update(['end_time' => '06:30']);
        $this->travelTo(CarbonImmutable::parse('2027-01-01 06:29:59', 'Asia/Jakarta'));
        $this->artisan('trip:complete-due')->assertSuccessful();
        $this->assertSame('belum', $activity->fresh()->status);

        $this->travelTo(CarbonImmutable::parse('2027-01-01 06:30:00', 'Asia/Jakarta'));
        $this->artisan('trip:complete-due')->assertSuccessful();
        $this->assertDatabaseHas('activity_checklists', ['activity_id' => $activity->id, 'is_checked' => true, 'change_source' => 'system']);
        $this->addPeekQuestion($trip);
        $this->post(route('peek.enter'), ['answer' => 'jawaban', 'challenge' => $this->peekChallenge()])->assertRedirect();
        $this->get(route('dashboard'))->assertInertia(fn (Assert $page) => $page
            ->where('trip.upcoming.0.name', $activity->name)
            ->where('trip.upcoming.0.status', 'selesai')
            ->where('trip.upcoming.1.status', 'belum')
            ->has('trip.upcoming', 15)->etc());
        foreach (['peserta', 'admin'] as $role) {
            $this->actingAs(User::factory()->create(['role' => $role]))->get(route('dashboard'))
                ->assertInertia(fn (Assert $page) => $page
                    ->where('trip.upcoming.0.status', 'selesai')
                    ->where('trip.completedCount', 1)
                    ->has('trip.upcoming', 15)->etc());
        }
    }

    public function test_current_activities_follow_wib_boundaries_and_include_overlaps(): void
    {
        $this->seed(TripSeeder::class);
        $trip = Trip::firstOrFail();
        Activity::query()->update(['start_time' => null, 'end_time' => null]);
        $day = $trip->days()->where('day_number', 1)->firstOrFail();
        $first = $day->activities()->create(['name' => 'Pertama', 'sort_order' => 101, 'start_time' => '08:00', 'status' => 'belum']);
        $same = $day->activities()->create(['name' => 'Bersamaan', 'sort_order' => 102, 'start_time' => '08:00', 'end_time' => '10:30', 'status' => 'belum']);
        $next = $day->activities()->create(['name' => 'Berikutnya', 'sort_order' => 103, 'start_time' => '09:00', 'end_time' => '10:00', 'status' => 'belum']);
        $last = $day->activities()->create(['name' => 'Terakhir', 'sort_order' => 104, 'start_time' => '11:00', 'status' => 'selesai']);
        $day->activities()->create(['name' => 'Tanpa jam', 'sort_order' => 105, 'status' => 'belum']);
        $this->actingAs(User::factory()->create(['role' => 'peserta']));

        foreach ([
            '2027-01-01 07:59:59' => [],
            '2027-01-01 08:00:00' => [$first->id, $same->id],
            '2027-01-01 09:00:00' => [$same->id, $next->id],
            '2027-01-01 10:00:00' => [$same->id],
            '2027-01-01 10:30:00' => [],
            '2027-01-01 23:59:59' => [$last->id],
            '2027-01-02 00:00:00' => [],
        ] as $time => $expected) {
            $this->travelTo(CarbonImmutable::parse($time, 'Asia/Jakarta'));
            $response = $this->getJson(route('activities.current'))->assertOk();
            $this->assertSame($expected, array_column($response->json(), 'id'), $time);
            $response->assertHeader('Cache-Control', 'no-store, private');
        }

        $this->assertSame('belum', $first->fresh()->status);
        $this->assertSame('selesai', $last->fresh()->status);
    }

    public function test_current_activities_are_only_available_to_approved_participants(): void
    {
        $this->seed(TripSeeder::class);
        $this->getJson(route('activities.current'))->assertUnauthorized();
        $this->actingAs(User::factory()->create(['role' => 'admin']))
            ->getJson(route('activities.current'))->assertForbidden();
        $this->actingAs(User::factory()->create(['role' => 'peserta', 'is_approved' => false]))
            ->getJson(route('activities.current'))->assertForbidden();
        $this->actingAs(User::factory()->create(['role' => 'peserta']))
            ->getJson(route('activities.current'))->assertOk();
    }

    public function test_admin_can_change_dates_and_preserve_rundown_data(): void
    {
        $this->seed(TripSeeder::class);
        Event::fake([TripDetailsChanged::class]);
        $trip = Trip::firstOrFail();
        $day = $trip->days()->where('day_number', 1)->firstOrFail();
        $activity = $day->activities()->firstOrFail();
        $activity->checklist()->create(['is_checked' => true]);
        $stay = $trip->accommodations()->create(['name' => 'Hotel', 'check_in' => '2027-01-02']);
        $competition = $trip->competitions()->create(['name' => 'Lomba', 'scheduled_date' => '2027-01-02']);
        $admin = User::factory()->create(['role' => 'admin']);

        $this->actingAs($admin)->patch(route('admin.trip-dates.update'), [
            'start_date' => '2027-01-02', 'end_date' => '2027-01-08',
        ])->assertRedirect(route('dashboard'));
        $this->assertSame(
            ['2027-01-02', '2027-01-03', '2027-01-04', '2027-01-05', '2027-01-06', '2027-01-07', '2027-01-08'],
            $trip->days()->where('day_number', '>', 0)->orderBy('day_number')->get()->map(fn ($item) => $item->date->toDateString())->all(),
        );
        $this->assertSame('2027-01-01', $trip->days()->where('day_number', 0)->firstOrFail()->date->toDateString());
        $this->assertSame($day->id, $activity->fresh()->trip_day_id);
        $this->assertTrue($activity->checklist->is_checked);
        $this->assertSame('2027-01-02', $stay->fresh()->check_in->toDateString());
        $this->assertSame('2027-01-02', $competition->fresh()->scheduled_date->toDateString());
        Event::assertDispatched(TripDetailsChanged::class);
        $this->get(route('dashboard'))->assertInertia(fn (Assert $page) => $page->where('trip.startDate', '2027-01-02')->where('trip.endDate', '2027-01-08')->where('trip.durationDays', 7)->etc());
        $this->get(route('home'))->assertInertia(fn (Assert $page) => $page->where('trip.startDate', '2027-01-02')->where('trip.endDate', '2027-01-08')->etc());

        $this->patch(route('admin.trip-dates.update'), [
            'start_date' => '2026-12-31', 'end_date' => '2027-01-06',
        ])->assertRedirect();
        $this->assertSame(
            ['2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03', '2027-01-04', '2027-01-05', '2027-01-06'],
            $trip->days()->where('day_number', '>', 0)->orderBy('day_number')->get()->map(fn ($item) => $item->date->toDateString())->all(),
        );
        $this->assertSame('2026-12-30', $trip->days()->where('day_number', 0)->firstOrFail()->date->toDateString());
        $this->seed(TripSeeder::class);
        $this->assertSame(7, $trip->days()->where('day_number', '>', 0)->count());
    }

    public function test_dates_cannot_be_changed_by_guests_or_participants_or_to_invalid_ranges(): void
    {
        $this->seed(TripSeeder::class);
        $data = ['start_date' => '2027-02-01', 'end_date' => '2027-02-04'];
        $this->patch(route('admin.trip-dates.update'), $data)->assertRedirect(route('login'));
        $this->actingAs(User::factory()->create())->patch(route('admin.trip-dates.update'), $data)->assertForbidden();
        $this->actingAs(User::factory()->create(['role' => 'admin', 'is_approved' => false]))->patch(route('admin.trip-dates.update'), $data)->assertRedirect(route('approval.pending'));
        $this->actingAs(User::factory()->create(['role' => 'admin']));
        $this->patch(route('admin.trip-dates.update'), ['start_date' => '2027-02-02', 'end_date' => '2027-02-01'])->assertSessionHasErrors('end_date');
        $this->patch(route('admin.trip-dates.update'), ['start_date' => '2027-02-01', 'end_date' => '2027-02-08'])->assertSessionHasErrors('end_date');
        $this->patch(route('admin.trip-dates.update'), ['start_date' => '1999-12-31', 'end_date' => '2000-01-01'])->assertSessionHasErrors('start_date');
        $this->patch(route('admin.trip-dates.update'), ['start_date' => '2099-12-31', 'end_date' => '2100-01-01'])->assertSessionHasErrors('end_date');
        $this->patch(route('admin.trip-dates.update'), ['start_date' => 'invalid', 'end_date' => '2027-02-04'])->assertSessionHasErrors('start_date');
        $this->assertSame('2027-01-01', Trip::firstOrFail()->start_date->toDateString());
    }

    public function test_shortening_removes_activities_and_gallery_from_truncated_days(): void
    {
        $this->seed(TripSeeder::class);
        Storage::fake('local');
        $trip = Trip::firstOrFail();
        $admin = User::factory()->create(['role' => 'admin']);
        $this->actingAs($admin);
        $trip->update(['end_date' => '2027-01-08']);
        foreach (range(5, 8) as $number) {
            $trip->days()->create(['day_number' => $number, 'date' => "2027-01-0{$number}"]);
        }
        $lastDay = $trip->days()->where('day_number', 8)->firstOrFail();
        $activity = $lastDay->activities()->create(['name' => 'Kegiatan hari terakhir', 'sort_order' => 1, 'status' => 'belum']);
        $dates = ['start_date' => '2027-02-01', 'end_date' => '2027-02-07'];
        Storage::disk('local')->put('gallery/test.jpg', 'photo');
        $photo = $lastDay->galleries()->create(['uploader_name' => 'Admin', 'path' => 'gallery/test.jpg']);
        $comment = $photo->comments()->create(['author_name' => 'Tamu', 'body' => 'Komentar']);
        $like = $photo->likes()->create(['visitor_hash' => str_repeat('a', 64)]);

        $this->patch(route('admin.trip-dates.update'), $dates)->assertRedirect();
        $this->assertDatabaseMissing('activities', ['id' => $activity->id]);
        $this->assertDatabaseMissing('galleries', ['id' => $photo->id]);
        $this->assertDatabaseMissing('gallery_comments', ['id' => $comment->id]);
        $this->assertDatabaseMissing('gallery_likes', ['id' => $like->id]);
        Storage::disk('local')->assertMissing('gallery/test.jpg');
        $this->seed(TripSeeder::class);
        $this->assertSame(7, $trip->days()->where('day_number', '>', 0)->count());
        $this->assertSame('2027-02-07', $trip->days()->orderByDesc('day_number')->firstOrFail()->date->toDateString());
    }

    public function test_auth_pages_show_current_dates(): void
    {
        $this->seed(TripSeeder::class);
        Trip::firstOrFail()->update(['start_date' => '2027-02-01', 'end_date' => '2027-02-04']);
        foreach (['login', 'register'] as $route) {
            $this->get(route($route))->assertInertia(fn (Assert $page) => $page
                ->where('tripDates.start', '2027-02-01')->where('tripDates.end', '2027-02-04')->etc());
        }
    }

    public function test_one_day_trip_is_allowed_when_other_days_are_empty(): void
    {
        $this->seed(TripSeeder::class);
        $trip = Trip::firstOrFail();
        foreach ($trip->days()->where('day_number', '>', 1)->get() as $day) {
            $day->activities()->delete();
        }
        $this->actingAs(User::factory()->create(['role' => 'admin']))
            ->patch(route('admin.trip-dates.update'), [
                'start_date' => '2027-01-01', 'end_date' => '2027-01-01',
            ])->assertRedirect();
        $this->assertSame(1, $trip->days()->where('day_number', '>', 0)->count());
        $this->assertSame('2027-01-01', $trip->fresh()->end_date->toDateString());
    }
}
