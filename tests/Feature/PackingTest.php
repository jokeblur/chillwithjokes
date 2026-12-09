<?php

namespace Tests\Feature;

use App\Models\PackingCategory;
use App\Models\PackingChecklist;
use App\Models\PackingItem;
use App\Models\Trip;
use App\Models\User;
use Database\Seeders\PackingSeeder;
use Database\Seeders\TripSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class PackingTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed([TripSeeder::class, PackingSeeder::class]);
    }

    public function test_seeded_packing_items_are_shared_and_reseeding_preserves_edits(): void
    {
        $trip = Trip::firstOrFail();
        $category = $trip->packingCategories()->where('seed_key', 'pakaian')->firstOrFail();
        $destination = $trip->packingCategories()->where('seed_key', 'pribadi')->firstOrFail();
        $item = $category->items()->firstOrFail();
        $item->update(['name' => 'Outfit revisi', 'packing_category_id' => $destination->id]);
        $this->seed(PackingSeeder::class);
        $this->assertSame(3, PackingCategory::count());
        $this->assertSame(21, PackingItem::count());
        $this->assertDatabaseHas('packing_items', ['id' => $item->id, 'name' => 'Outfit revisi', 'packing_category_id' => $destination->id]);
        $this->actingAs(User::factory()->create(['role' => 'admin']))->get(route('packing.index'))->assertOk()->assertInertia(fn (Assert $page) => $page
            ->component('packing')->where('trip.canCheck', true)->has('trip.categories', 3)
            ->has('trip.categories.0.items', 7)->has('trip.categories.1.items', 8)->has('trip.categories.2.items', 6)->etc());
    }

    public function test_approved_participants_can_check_a_shared_item_and_changes_are_idempotent(): void
    {
        $item = PackingItem::firstOrFail();
        $first = User::factory()->unverified()->create();
        $second = User::factory()->create();
        $this->assertFalse($first->fresh()->can_check_activities);
        $url = route('packing.checklist', $item);
        $this->patchJson($url, ['is_checked' => true])->assertUnauthorized();
        $this->actingAs(User::factory()->create(['is_approved' => false]))->patchJson($url, ['is_checked' => true])->assertForbidden();
        $this->actingAs($first)->patchJson($url, ['is_checked' => true])->assertOk();
        $checklist = $item->checklist()->firstOrFail();
        $this->assertDatabaseHas('packing_checklists', ['packing_item_id' => $item->id, 'is_checked' => true, 'changed_by' => $first->id]);
        $this->travel(1)->minute();
        $this->actingAs($second)->patchJson($url, ['is_checked' => true])->assertOk();
        $this->assertSame(1, PackingChecklist::count());
        $this->assertSame($first->id, $checklist->fresh()->changed_by);
        $this->assertTrue($checklist->changed_at->equalTo($checklist->fresh()->changed_at));
        $this->actingAs(User::factory()->create(['role' => 'admin']))->get(route('packing.index'))->assertInertia(fn (Assert $page) => $page
            ->where('trip.categories.0.items.0.checked', true)->where('trip.categories.0.items.0.changedBy', $first->name)->etc());
        $this->actingAs($second)->patchJson($url, ['is_checked' => false])->assertOk();
        $this->assertDatabaseHas('packing_checklists', ['packing_item_id' => $item->id, 'is_checked' => false, 'changed_by' => $second->id]);
        $this->actingAs($second)->patchJson($url, ['is_checked' => 'invalid'])->assertUnprocessable();
    }

    public function test_participant_packing_menu_opens_personal_list_instead_of_shared_list(): void
    {
        $participant = User::factory()->create(['role' => 'peserta']);
        $this->actingAs($participant)->get(route('packing.index'))->assertRedirect(route('packing.personal'));
        $this->get(route('packing.personal'))->assertOk()->assertInertia(fn (Assert $page) => $page
            ->component('personal-packing')->has('categories', 3)->etc());
    }

    public function test_only_admin_can_manage_items_and_categories_must_belong_to_trip(): void
    {
        $category = PackingCategory::firstOrFail();
        $item = PackingItem::firstOrFail();
        $data = ['name' => 'Topi', 'packing_category_id' => $category->id];
        $participant = User::factory()->create();
        $this->actingAs($participant)->post(route('admin.packing.store'), $data)->assertForbidden();
        $this->actingAs($participant)->put(route('admin.packing.update', $item), $data)->assertForbidden();
        $this->actingAs($participant)->delete(route('admin.packing.destroy', $item))->assertForbidden();

        $admin = User::factory()->create();
        $admin->forceFill(['role' => 'admin'])->save();
        $otherTrip = Trip::create(['slug' => 'other', 'name' => 'Other', 'start_date' => '2027-01-01', 'end_date' => '2027-01-02']);
        $otherCategory = $otherTrip->packingCategories()->create(['name' => 'Other']);
        $otherItem = $otherCategory->items()->create(['name' => 'Other item']);
        $this->actingAs($admin)->post(route('admin.packing.store'), [...$data, 'packing_category_id' => $otherCategory->id])->assertSessionHasErrors('packing_category_id');
        $this->actingAs($admin)->post(route('admin.packing.store'), [...$data, 'name' => ''])->assertSessionHasErrors('name');
        $this->actingAs($admin)->put(route('admin.packing.update', $otherItem), $data)->assertNotFound();
        $this->actingAs($admin)->delete(route('admin.packing.destroy', $otherItem))->assertNotFound();
        $this->actingAs($admin)->patchJson(route('packing.checklist', $otherItem), ['is_checked' => true])->assertNotFound();
        $this->actingAs($admin)->post(route('admin.packing.store'), $data)->assertRedirect(route('packing.index'));
        $created = PackingItem::where('name', 'Topi')->firstOrFail();
        $this->actingAs($admin)->put(route('admin.packing.update', $created), [...$data, 'name' => 'Topi baru'])->assertRedirect();
        $this->actingAs($admin)->patchJson(route('packing.checklist', $created), ['is_checked' => true])->assertOk();
        $this->actingAs($admin)->delete(route('admin.packing.destroy', $created))->assertRedirect();
        $this->assertDatabaseMissing('packing_items', ['id' => $created->id]);
        $this->assertDatabaseMissing('packing_checklists', ['packing_item_id' => $created->id]);
    }

    public function test_peek_visitors_can_view_but_not_modify_the_packing_list(): void
    {
        $trip = Trip::firstOrFail();
        $this->addPeekQuestion($trip);
        $this->get(route('packing.index'))->assertRedirect(route('home'));
        $this->post(route('peek.enter'), ['answer' => 'jawaban', 'challenge' => $this->peekChallenge()])->assertRedirect();
        $this->get(route('packing.index'))->assertOk()->assertInertia(fn (Assert $page) => $page
            ->where('trip.canCheck', false)->has('trip.categories.0.items', 8)->etc());
        $this->patchJson(route('packing.checklist', PackingItem::firstOrFail()), ['is_checked' => true])->assertUnauthorized();
    }
}
