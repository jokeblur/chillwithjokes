<?php

namespace Tests\Feature;

use App\Models\Gallery;
use App\Models\GalleryComment;
use App\Models\Trip;
use App\Models\User;
use Database\Seeders\TripSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class GalleryTest extends TestCase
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
        $admin = User::factory()->create();
        $admin->forceFill(['role' => 'admin'])->save();

        return $admin;
    }

    public function test_gallery_is_public_and_admin_can_upload_and_delete_files(): void
    {
        $day = Trip::firstOrFail()->days()->where('day_number', '>', 0)->orderBy('day_number')->firstOrFail();
        $this->get(route('gallery.index'))->assertOk()->assertInertia(fn (Assert $page) => $page->component('gallery')->where('canUpload', false)->has('photos.data', 0)->etc());
        $this->post(route('gallery.store'))->assertRedirect(route('login'));
        $admin = $this->admin();
        $this->actingAs($admin)->post(route('gallery.store'), [
            'photo' => UploadedFile::fake()->image('perjalanan.png'),
            'trip_day_id' => $day->id,
            'caption' => 'Kenangan hari pertama',
        ])->assertRedirect(route('gallery.index'));
        $photo = Gallery::firstOrFail();
        Storage::disk('local')->assertExists($photo->path);
        auth()->logout();
        $this->get(route('gallery.index'))->assertInertia(fn (Assert $page) => $page
            ->where('photos.data.0.caption', 'Kenangan hari pertama')->where('photos.data.0.uploader', $admin->name)->where('photos.data.0.day', 1)->etc());
        $this->get(route('gallery.file', $photo))->assertOk()->assertHeader('X-Content-Type-Options', 'nosniff');
        $download = $this->get(route('gallery.file', ['gallery' => $photo, 'download' => 1]))->assertOk();
        $this->assertStringContainsString('attachment', $download->headers->get('content-disposition'));
        $this->assertStringContainsString("foto-galeri-{$photo->id}.png", $download->headers->get('content-disposition'));
        $this->actingAs(User::factory()->create())->delete(route('admin.gallery.destroy', $photo))->assertForbidden();
        $this->actingAs($admin)->delete(route('admin.gallery.destroy', $photo))->assertRedirect(route('gallery.index'));
        Storage::disk('local')->assertMissing($photo->path);
        $this->assertDatabaseMissing('galleries', ['id' => $photo->id]);
    }

    public function test_gallery_shows_each_uploader_rank_badge_and_counts_individual_photos(): void
    {
        $day = Trip::firstOrFail()->days()->where('day_number', '>', 0)->firstOrFail();
        $user = User::factory()->create();
        $post = Gallery::create([
            'trip_day_id' => $day->id,
            'user_id' => $user->id,
            'uploader_name' => $user->name,
            'path' => 'gallery/ranked-main.jpg',
        ]);
        foreach (range(1, 3) as $position) {
            $post->images()->create([
                'path' => "gallery/ranked-{$position}.jpg",
                'position' => $position,
            ]);
        }

        $this->get(route('gallery.index'))->assertInertia(fn (Assert $page) => $page
            ->where('photos.data.0.uploaderRank.titles.0', 'Si Paling Eksis')
            ->where('photos.data.0.uploaderRank.stars', 3)
            ->etc());
    }

    public function test_gallery_offers_and_filters_the_preparation_day(): void
    {
        $day = Trip::firstOrFail()->days()->where('day_number', 0)->firstOrFail();
        $this->get(route('gallery.index'))->assertInertia(fn (Assert $page) => $page
            ->where('days.0.label', 'Hari Persiapan')
            ->where('days.0.date', '2026-12-31')
            ->etc());

        $this->actingAs($this->admin())->post(route('gallery.store'), [
            'photo' => UploadedFile::fake()->image('persiapan.png'),
            'trip_day_id' => $day->id,
        ])->assertRedirect(route('gallery.index'));

        $this->get(route('gallery.index', ['day' => $day->id]))->assertInertia(fn (Assert $page) => $page
            ->where('selectedDay', $day->id)
            ->where('photos.data.0.day', 0)
            ->where('photos.data.0.dayLabel', 'Hari Persiapan')
            ->etc());

        $this->get(route('rundown.index'))->assertInertia(fn (Assert $page) => $page
            ->where('trip.days.0.number', 1)
            ->has('trip.days', 4)
            ->etc());
    }

    public function test_gallery_profile_counts_posts_and_registered_trip_users_across_day_filters(): void
    {
        $trip = Trip::firstOrFail();
        $activeUser = User::factory()->create(['role' => 'peserta', 'is_approved' => true]);
        User::factory()->create(['role' => 'peserta', 'is_approved' => true]);
        $pendingUser = User::factory()->create(['role' => 'peserta', 'is_approved' => false]);
        $trip->participants()->create(['name' => 'Peserta aktif', 'user_id' => $activeUser->id]);
        $trip->participants()->create(['name' => 'Menunggu akun', 'user_id' => $pendingUser->id]);
        $trip->participants()->create(['name' => 'Peserta tanpa akun']);
        $days = $trip->days()->where('day_number', '>', 0)->orderBy('day_number')->take(2)->get();
        Gallery::create(['trip_day_id' => $days[0]->id, 'uploader_name' => 'A', 'path' => 'gallery/one.jpg']);
        Gallery::create(['trip_day_id' => $days[1]->id, 'uploader_name' => 'B', 'path' => 'gallery/two.jpg']);

        $this->get(route('gallery.index', ['day' => $days[0]->id]))
            ->assertInertia(fn (Assert $page) => $page
                ->where('stats.posts', 2)
                ->where('stats.registeredParticipants', 3)
                ->where('stats.activeUsers', 2)
                ->where('selectedDay', $days[0]->id)
                ->etc());
    }

    public function test_approved_participant_can_upload_without_answering_peek(): void
    {
        $day = Trip::firstOrFail()->days()->where('day_number', '>', 0)->firstOrFail();
        $data = ['photo' => UploadedFile::fake()->image('test.png'), 'trip_day_id' => $day->id];
        $unapproved = User::factory()->unverified()->create(['is_approved' => false]);
        $this->actingAs($unapproved)->post(route('gallery.store'), $data)->assertRedirect(route('approval.pending'));
        $participant = User::factory()->create(['role' => 'peserta', 'is_approved' => true]);
        $this->actingAs($participant)->get(route('gallery.index'))
            ->assertInertia(fn (Assert $page) => $page->where('canUpload', true)->etc());
        $this->post(route('gallery.store'), $data)->assertRedirect(route('gallery.index'));
        Trip::firstOrFail()->increment('peek_version');
        $this->get(route('gallery.index'))
            ->assertInertia(fn (Assert $page) => $page->where('canUpload', true)->etc());
        $this->post(route('gallery.store'), [
            'photo' => UploadedFile::fake()->image('another.png'),
            'trip_day_id' => $day->id,
        ])->assertRedirect(route('gallery.index'));
        $this->assertSame(2, Gallery::count());
    }

    public function test_upload_validates_image_size_and_trip_day(): void
    {
        $trip = Trip::firstOrFail();
        $day = $trip->days()->where('day_number', '>', 0)->firstOrFail();
        $other = Trip::create(['slug' => 'other', 'name' => 'Other', 'start_date' => '2027-01-01', 'end_date' => '2027-01-02']);
        $foreignDay = $other->days()->create(['day_number' => 1, 'date' => '2027-01-01']);
        $this->actingAs($this->admin());
        $this->post(route('gallery.store'), ['photo' => UploadedFile::fake()->createWithContent('fake.jpg', 'not an image')->mimeType('text/plain'), 'trip_day_id' => $day->id])->assertSessionHasErrors('photo');
        $this->post(route('gallery.store'), ['photo' => UploadedFile::fake()->createWithContent('fake.png', 'not an image')->mimeType('image/png'), 'trip_day_id' => $day->id])->assertSessionHasErrors('photo');
        $this->post(route('gallery.store'), ['photo' => UploadedFile::fake()->image('big.png')->size(5121), 'trip_day_id' => $day->id])->assertSessionHasErrors('photo');
        $this->post(route('gallery.store'), ['photo' => UploadedFile::fake()->image('ok.png'), 'trip_day_id' => $foreignDay->id])->assertSessionHasErrors('trip_day_id');
        $this->post(route('gallery.store'), ['photo' => UploadedFile::fake()->image('ok.png'), 'trip_day_id' => $day->id, 'caption' => str_repeat('a', 501)])->assertSessionHasErrors('caption');
        $this->assertSame(0, Gallery::count());
    }

    public function test_gallery_filters_by_day_and_paginates(): void
    {
        $days = Trip::firstOrFail()->days()->where('day_number', '>', 0)->orderBy('day_number')->get();
        foreach (range(1, 19) as $index) {
            Gallery::create(['trip_day_id' => $days[0]->id, 'uploader_name' => 'Admin', 'path' => 'gallery/'.$index.'.jpg']);
        }
        Gallery::create(['trip_day_id' => $days[1]->id, 'uploader_name' => 'Admin', 'path' => 'gallery/other.jpg']);
        $this->get(route('gallery.index', ['day' => $days[0]->id]))->assertInertia(fn (Assert $page) => $page
            ->where('selectedDay', $days[0]->id)->has('photos.data', 18)->where('photos.last_page', 2)->etc());
        $this->get(route('gallery.index', ['day' => $days[0]->id, 'page' => 2]))->assertInertia(fn (Assert $page) => $page->has('photos.data', 1)->etc());
        $this->get(route('gallery.index', ['day' => $days[1]->id]))->assertInertia(fn (Assert $page) => $page->has('photos.data', 1)->where('photos.data.0.day', 2)->etc());
    }

    public function test_multiple_images_are_ordered_and_removed_with_the_post(): void
    {
        $day = Trip::firstOrFail()->days()->where('day_number', '>', 0)->firstOrFail();
        $admin = $this->admin();
        $this->actingAs($admin)->post(route('gallery.store'), [
            'photos' => [UploadedFile::fake()->image('first.png'), UploadedFile::fake()->image('second.png'), UploadedFile::fake()->image('third.png')],
            'trip_day_id' => $day->id,
            'caption' => 'Tiga momen',
        ])->assertRedirect(route('gallery.index'));
        $post = Gallery::firstOrFail();
        $images = $post->images()->get();
        $this->assertCount(2, $images);
        $this->assertSame([1, 2], $images->pluck('position')->all());
        $this->get(route('gallery.index'))->assertInertia(fn (Assert $page) => $page->has('photos.data.0.images', 3)->etc());
        $this->get(route('gallery.image', ['gallery' => $post, 'image' => $images[0]]))->assertOk();
        $download = $this->get(route('gallery.image', ['gallery' => $post, 'image' => $images[0], 'download' => 1]))->assertOk();
        $this->assertStringContainsString('attachment', $download->headers->get('content-disposition'));
        $this->assertStringContainsString("foto-galeri-{$post->id}-1.png", $download->headers->get('content-disposition'));
        $paths = [$post->path, ...$images->pluck('path')->all()];
        $this->delete(route('admin.gallery.destroy', $post))->assertRedirect();
        foreach ($paths as $path) {
            Storage::disk('local')->assertMissing($path);
        }
        $this->assertDatabaseCount('gallery_images', 0);
    }

    public function test_post_rejects_too_many_or_invalid_images(): void
    {
        $day = Trip::firstOrFail()->days()->where('day_number', '>', 0)->firstOrFail();
        $this->actingAs($this->admin());
        $files = array_map(fn (int $number) => UploadedFile::fake()->image($number.'.png'), range(1, 11));
        $this->post(route('gallery.store'), ['photos' => $files, 'trip_day_id' => $day->id])->assertSessionHasErrors('photos');
        $this->post(route('gallery.store'), ['photos' => [UploadedFile::fake()->image('ok.png'), UploadedFile::fake()->createWithContent('fake.png', 'bad')->mimeType('image/png')], 'trip_day_id' => $day->id])->assertSessionHasErrors('photos.1');
        $this->assertDatabaseCount('galleries', 0);
        $allowed = array_map(fn (int $number) => UploadedFile::fake()->image($number.'.png'), range(1, 10));
        $this->post(route('gallery.store'), ['photos' => $allowed, 'trip_day_id' => $day->id])->assertRedirect();
        $this->assertSame(9, Gallery::firstOrFail()->images()->count());
    }

    public function test_public_likes_and_anonymous_comments_are_scoped_to_the_session(): void
    {
        $day = Trip::firstOrFail()->days()->where('day_number', '>', 0)->firstOrFail();
        $post = Gallery::create(['trip_day_id' => $day->id, 'uploader_name' => 'Admin', 'path' => 'gallery/old.png']);
        $this->postJson(route('gallery.like', $post))->assertOk()->assertJson(['liked' => true, 'count' => 1]);
        $this->get(route('gallery.index'))->assertInertia(fn (Assert $page) => $page->where('photos.data.0.liked', true)->where('photos.data.0.likesCount', 1)->etc());
        $this->postJson(route('gallery.like', $post))->assertOk()->assertJson(['liked' => false, 'count' => 0]);
        $this->postJson(route('gallery.like', $post))->assertOk()->assertJson(['liked' => true, 'count' => 1]);
        $commentId = $this->postJson(route('gallery.comments.store', $post), ['body' => 'Seru sekali'])->assertCreated()->assertJson(['author' => 'Tamu', 'canDelete' => true])->json('id');
        $this->getJson(route('gallery.comments', $post))->assertOk()->assertJsonPath('data.0.canDelete', true);
        $this->postJson(route('gallery.comments.store', $post), ['body' => str_repeat('a', 1001)])->assertUnprocessable();
        $this->flushSession();
        $this->getJson(route('gallery.comments', $post))->assertJsonPath('data.0.canDelete', false);
        $this->deleteJson(route('gallery.comments.destroy', ['gallery' => $post, 'comment' => $commentId]))->assertForbidden();
        $this->postJson(route('gallery.like', $post))->assertOk()->assertJson(['liked' => true, 'count' => 2]);
        $this->actingAs($this->admin())->deleteJson(route('gallery.comments.destroy', ['gallery' => $post, 'comment' => $commentId]))->assertOk();
        $this->assertDatabaseMissing('gallery_comments', ['id' => $commentId]);
    }

    public function test_logged_in_comment_owner_can_delete_and_other_users_cannot(): void
    {
        $day = Trip::firstOrFail()->days()->where('day_number', '>', 0)->firstOrFail();
        $post = Gallery::create(['trip_day_id' => $day->id, 'uploader_name' => 'Admin', 'path' => 'gallery/old.png']);
        $author = User::factory()->create();
        $this->actingAs($author)->postJson(route('gallery.comments.store', $post), ['body' => 'Halo'])->assertCreated()->assertJson(['author' => $author->name]);
        $comment = GalleryComment::firstOrFail();
        $this->actingAs(User::factory()->create())->deleteJson(route('gallery.comments.destroy', ['gallery' => $post, 'comment' => $comment]))->assertForbidden();
        $this->actingAs($author)->deleteJson(route('gallery.comments.destroy', ['gallery' => $post, 'comment' => $comment]))->assertOk();
    }

    public function test_logged_in_likes_survive_session_changes_and_cross_trip_posts_are_rejected(): void
    {
        $trip = Trip::firstOrFail();
        $post = Gallery::create(['trip_day_id' => $trip->days()->where('day_number', '>', 0)->firstOrFail()->id, 'uploader_name' => 'Admin', 'path' => 'gallery/local.png']);
        $other = Trip::create(['slug' => 'other', 'name' => 'Other', 'start_date' => '2027-01-01', 'end_date' => '2027-01-02']);
        $foreignDay = $other->days()->create(['day_number' => 1, 'date' => '2027-01-01']);
        $foreignPost = Gallery::create(['trip_day_id' => $foreignDay->id, 'uploader_name' => 'Other', 'path' => 'gallery/foreign.png']);
        $author = User::factory()->create();
        $this->actingAs($author)->postJson(route('gallery.like', $post))->assertJson(['liked' => true, 'count' => 1]);
        $this->flushSession();
        $this->actingAs($author)->postJson(route('gallery.like', $post))->assertJson(['liked' => false, 'count' => 0]);
        $this->postJson(route('gallery.like', $foreignPost))->assertNotFound();
        $this->postJson(route('gallery.comments.store', $foreignPost), ['body' => 'Test'])->assertNotFound();
        $this->getJson(route('gallery.comments', $foreignPost))->assertNotFound();
    }

    public function test_comments_are_paginated_and_do_not_expose_visitor_tokens(): void
    {
        $post = Gallery::create(['trip_day_id' => Trip::firstOrFail()->days()->where('day_number', '>', 0)->firstOrFail()->id, 'uploader_name' => 'Admin', 'path' => 'gallery/local.png']);
        foreach (range(1, 21) as $number) {
            $post->comments()->create(['author_name' => 'Tamu', 'body' => 'Komentar '.$number, 'visitor_hash' => hash('sha256', 'secret-'.$number)]);
        }
        $this->getJson(route('gallery.comments', $post))->assertOk()->assertJsonCount(20, 'data')
            ->assertJsonPath('last_page', 2)->assertJsonMissingPath('data.0.visitor_hash');
        $this->getJson(route('gallery.comments', ['gallery' => $post, 'page' => 2]))->assertOk()->assertJsonCount(1, 'data');
    }
}
