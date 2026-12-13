<?php

namespace Tests\Feature;

use App\Models\Gallery;
use App\Models\GoogleDriveConnection;
use App\Models\Trip;
use App\Models\User;
use App\Services\GoogleDriveGallery;
use Database\Seeders\TripSeeder;
use GuzzleHttp\Client as HttpClient;
use GuzzleHttp\Handler\MockHandler;
use GuzzleHttp\HandlerStack;
use GuzzleHttp\Middleware;
use GuzzleHttp\Psr7\Response;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Mockery;
use RuntimeException;
use Tests\TestCase;

class GoogleDriveGalleryTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(TripSeeder::class);
        Storage::fake('local');
    }

    private function admin(): User
    {
        $user = User::factory()->create();
        $user->forceFill(['role' => 'admin'])->save();

        return $user;
    }

    private function connection(): void
    {
        $connection = new GoogleDriveConnection;
        $connection->id = 1;
        $connection->fill(['account_email' => 'owner@example.test', 'folder_id' => 'folder', 'refresh_token' => 'test-refresh-secret']);
        $connection->save();
    }

    public function test_new_photos_use_drive_and_deleting_the_post_keeps_drive_files(): void
    {
        $this->connection();
        $this->assertNotSame('test-refresh-secret', DB::table('google_drive_connections')->value('refresh_token'));
        $drive = Mockery::mock(GoogleDriveGallery::class);
        $drive->shouldReceive('configured')->andReturn(true);
        $drive->shouldReceive('upload')->twice()->andReturn('drive:one', 'drive:two');
        $drive->shouldReceive('download')->once()->with('drive:one')->andReturn(new Response(200, ['Content-Type' => 'image/png'], 'image-bytes'));
        $drive->shouldNotReceive('removeFailedUpload');
        $this->app->instance(GoogleDriveGallery::class, $drive);
        $day = Trip::firstOrFail()->days()->where('day_number', '>', 0)->firstOrFail();
        $this->actingAs($this->admin())->post(route('gallery.store'), [
            'photos' => [UploadedFile::fake()->image('one.png'), UploadedFile::fake()->image('two.png')],
            'trip_day_id' => $day->id,
        ])->assertRedirect();
        $post = Gallery::firstOrFail();
        $this->assertSame('drive:one', $post->path);
        $this->assertSame('drive:two', $post->images()->firstOrFail()->path);
        Storage::disk('local')->assertDirectoryEmpty('gallery');
        $this->get(route('gallery.file', $post))->assertOk()->assertStreamedContent('image-bytes');
        $this->delete(route('admin.gallery.destroy', $post))->assertRedirect();
        $this->assertDatabaseCount('galleries', 0);
    }

    public function test_shortening_trip_dates_deletes_drive_files_from_truncated_days(): void
    {
        $drive = Mockery::mock(GoogleDriveGallery::class);
        $drive->shouldReceive('delete')->once()->with('drive:main');
        $drive->shouldReceive('delete')->once()->with('drive:extra');
        $this->app->instance(GoogleDriveGallery::class, $drive);

        $trip = Trip::firstOrFail();
        $lastDay = $trip->days()->where('day_number', 4)->firstOrFail();
        $photo = $lastDay->galleries()->create(['uploader_name' => 'Admin', 'path' => 'drive:main']);
        $photo->images()->create(['path' => 'drive:extra', 'position' => 1]);

        $this->actingAs($this->admin())
            ->patch(route('admin.trip-dates.update'), [
                'start_date' => '2027-01-01',
                'end_date' => '2027-01-02',
            ])->assertRedirect();

        $this->assertDatabaseMissing('galleries', ['id' => $photo->id]);
        $this->assertDatabaseCount('gallery_images', 0);
    }

    public function test_oauth_routes_are_admin_only_and_reject_invalid_state(): void
    {
        $this->get(route('admin.google-drive.connect'))->assertRedirect(route('login'));
        $this->actingAs(User::factory()->create())->get(route('admin.google-drive.connect'))->assertForbidden();
        config(['services.google_drive.client_id' => 'test-id', 'services.google_drive.client_secret' => 'test-secret', 'services.google_drive.account_email' => 'owner@example.test']);
        $this->actingAs($this->admin())->get(route('admin.google-drive.connect'))->assertRedirect();
        $this->get(route('admin.google-drive.callback', ['state' => 'invalid', 'code' => 'test']))->assertForbidden();
    }

    public function test_oauth_callback_is_single_use(): void
    {
        config(['services.google_drive.client_id' => 'test-id', 'services.google_drive.client_secret' => 'test-secret', 'services.google_drive.account_email' => 'owner@example.test']);
        $this->actingAs($this->admin())->get(route('admin.google-drive.connect'))->assertRedirect();
        $oauth = session('drive_oauth');
        $drive = Mockery::mock(GoogleDriveGallery::class);
        $drive->shouldReceive('connect')->once()->with('test-code', $oauth['verifier'], $oauth['nonce']);
        $this->app->instance(GoogleDriveGallery::class, $drive);
        $url = route('admin.google-drive.callback', ['state' => $oauth['state'], 'code' => 'test-code']);
        $this->get($url)->assertRedirect(route('gallery.index'));
        $this->get($url)->assertForbidden();
    }

    public function test_failed_drive_upload_cleans_up_and_does_not_fall_back_to_local(): void
    {
        $this->connection();
        $drive = Mockery::mock(GoogleDriveGallery::class);
        $drive->shouldReceive('upload')->once()->ordered()->andReturn('drive:one');
        $drive->shouldReceive('upload')->once()->ordered()->andThrow(new RuntimeException('provider failure'));
        $drive->shouldReceive('removeFailedUpload')->once()->with('drive:one');
        $this->app->instance(GoogleDriveGallery::class, $drive);
        $day = Trip::firstOrFail()->days()->where('day_number', '>', 0)->firstOrFail();
        $this->actingAs($this->admin())->from(route('gallery.index'))->post(route('gallery.store'), [
            'photos' => [UploadedFile::fake()->image('one.png'), UploadedFile::fake()->image('two.png')],
            'trip_day_id' => $day->id,
        ])->assertRedirect(route('gallery.index'))->assertSessionHasErrors('photos');
        $this->assertDatabaseCount('galleries', 0);
        Storage::disk('local')->assertDirectoryEmpty('gallery');
    }

    public function test_access_token_is_encrypted_and_reused_for_drive_downloads(): void
    {
        $this->connection();
        config(['services.google_drive.client_id' => 'test-id', 'services.google_drive.client_secret' => 'test-secret', 'services.google_drive.account_email' => 'owner@example.test']);
        $requests = [];
        $handler = new MockHandler([
            new Response(200, ['Content-Type' => 'application/json'], json_encode(['access_token' => 'test-access-secret', 'expires_in' => 3600, 'token_type' => 'Bearer'])),
            new Response(200, ['Content-Type' => 'image/png'], 'first'),
            new Response(200, ['Content-Type' => 'image/png'], 'second'),
        ]);
        $stack = HandlerStack::create($handler);
        $stack->push(Middleware::history($requests));
        $client = (new GoogleDriveGallery)->client();
        $client->setHttpClient(new HttpClient(['handler' => $stack]));
        $drive = Mockery::mock(GoogleDriveGallery::class)->makePartial();
        $drive->shouldReceive('client')->twice()->andReturn($client);

        $this->assertSame('first', (string) $drive->download('drive:one')->getBody());
        $this->assertSame('second', (string) $drive->download('drive:two')->getBody());
        $this->assertCount(3, $requests);
        $cached = Cache::get('google-drive-access:'.hash('sha256', 'test-refresh-secrettest-id'));
        $this->assertIsString($cached);
        $this->assertStringNotContainsString('test-access-secret', $cached);
        $this->assertSame(['access_token', 'created', 'expires_in'], array_keys(Crypt::decrypt($cached)));
    }

    public function test_drive_upload_creates_the_photo_in_the_folder_and_makes_it_public(): void
    {
        $this->connection();
        config(['services.google_drive.client_id' => 'test-id', 'services.google_drive.client_secret' => 'test-secret', 'services.google_drive.account_email' => 'owner@example.test']);
        $requests = [];
        $handler = new MockHandler([
            new Response(200, ['Content-Type' => 'application/json'], json_encode(['access_token' => 'test-access-secret', 'expires_in' => 3600, 'token_type' => 'Bearer'])),
            new Response(200, ['Content-Type' => 'application/json'], '{"id":"photo-id"}'),
            new Response(200, ['Content-Type' => 'application/json'], '{"id":"permission-id"}'),
        ]);
        $stack = HandlerStack::create($handler);
        $stack->push(Middleware::history($requests));
        $client = (new GoogleDriveGallery)->client();
        $client->setHttpClient(new HttpClient(['handler' => $stack]));
        $drive = Mockery::mock(GoogleDriveGallery::class)->makePartial();
        $drive->shouldReceive('client')->once()->andReturn($client);

        $this->assertSame('drive:photo-id', $drive->upload(UploadedFile::fake()->image('photo.png')));
        $this->assertCount(3, $requests);
        $this->assertStringContainsString('"parents":["folder"]', (string) $requests[1]['request']->getBody());
        $this->assertEquals(['type' => 'anyone', 'role' => 'reader'], json_decode((string) $requests[2]['request']->getBody(), true));
    }
}
