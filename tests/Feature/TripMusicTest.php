<?php

namespace Tests\Feature;

use App\Models\TripMusicTrack;
use App\Models\User;
use Database\Seeders\TripSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class TripMusicTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(TripSeeder::class);
        Storage::fake('local');
    }

    public function test_admins_can_upload_songs_and_approved_users_can_play_them(): void
    {
        $admin = User::factory()->create(['role' => 'admin']);
        $this->actingAs($admin)
            ->post(route('admin.trip-music.store'), [
                'title' => 'Lagu perjalanan',
                'artist' => 'Band lokal',
                'file' => new UploadedFile(
                    resource_path('audio/trip-theme.mp3'),
                    'lagu.mp3',
                    'audio/mpeg',
                    null,
                    true,
                ),
            ])
            ->assertRedirect(route('dashboard'));

        $track = TripMusicTrack::query()->firstOrFail();
        $this->assertSame('Lagu perjalanan', $track->title);
        $this->assertSame('Band lokal', $track->artist);
        $this->assertSame('audio/mpeg', $track->mime_type);
        Storage::disk('local')->assertExists($track->path);

        $player = User::factory()->create(['role' => 'peserta']);
        $this->actingAs($player)
            ->getJson(route('trip.music.playlist'))
            ->assertOk()
            ->assertJsonPath('0.id', $track->id)
            ->assertJsonPath('0.title', 'Lagu perjalanan')
            ->assertJsonPath('0.artist', 'Band lokal');

        $this->get(route('trip.music.track', $track))
            ->assertOk()
            ->assertHeader('Content-Type', 'audio/mpeg');

        $unapproved = User::factory()->create(['is_approved' => false]);
        $this->actingAs($unapproved)
            ->getJson(route('trip.music.playlist'))
            ->assertForbidden();
        $this->get(route('trip.music.track', $track))->assertForbidden();

        $this->actingAs($admin)
            ->delete(route('admin.trip-music.destroy', $track))
            ->assertRedirect(route('dashboard'));
        $this->assertDatabaseMissing('trip_music_tracks', ['id' => $track->id]);
        Storage::disk('local')->assertMissing($track->path);
    }

    public function test_playlist_uses_the_bundled_theme_when_admin_has_not_uploaded_songs(): void
    {
        $player = User::factory()->create(['role' => 'peserta']);

        $this->actingAs($player)
            ->getJson(route('trip.music.playlist'))
            ->assertOk()
            ->assertJsonPath('0.id', 'theme')
            ->assertJsonPath('0.url', route('trip.music'));
    }
}
