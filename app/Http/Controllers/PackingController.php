<?php

namespace App\Http\Controllers;

use App\Events\TripPackingChanged;
use App\Models\PackingCategory;
use App\Models\PackingItem;
use App\Models\Trip;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class PackingController extends Controller
{
    public function index(Request $request): Response|RedirectResponse
    {
        if ($request->user()?->hasRole('peserta')) {
            return to_route('packing.personal');
        }

        $trip = $this->trip();
        $categories = $trip->packingCategories()
            ->with(['items' => fn ($query) => $query->orderBy('sort_order')->orderBy('id'), 'items.checklist.changedBy'])
            ->orderBy('sort_order')->orderBy('id')->get();

        return Inertia::render('packing', [
            'trip' => [
                'id' => $trip->id,
                'name' => $trip->name,
                'canCheck' => $request->user() !== null,
                'categories' => $categories->map(fn (PackingCategory $category) => [
                    'id' => $category->id,
                    'name' => $category->name,
                    'items' => $category->items->map(fn (PackingItem $item) => [
                        'id' => $item->id,
                        'name' => $item->name,
                        'checked' => $item->checklist !== null && $item->checklist->is_checked,
                        'changedBy' => $item->checklist?->changedBy?->name,
                        'changedAt' => $item->checklist?->changed_at?->toIso8601String(),
                    ]),
                ]),
            ],
        ]);
    }

    public function checklist(Request $request, PackingItem $item): JsonResponse
    {
        $this->ensureCurrentTrip($item);
        $data = $request->validate(['is_checked' => ['required', 'boolean']]);
        $user = $request->user();
        abort_unless($user instanceof User, 403);
        DB::transaction(function () use ($item, $data, $user) {
            $item = PackingItem::whereKey($item->id)->lockForUpdate()->firstOrFail();
            $item->load('category', 'checklist');
            $this->ensureCurrentTrip($item);
            $checked = (bool) $data['is_checked'];
            if (($item->checklist !== null && $item->checklist->is_checked) === $checked) {
                return;
            }
            $item->checklist()->updateOrCreate([], [
                'is_checked' => $checked,
                'changed_by' => $user->id,
                'changed_at' => now(),
            ]);
            TripPackingChanged::dispatch($item->category->trip_id);
        });

        return response()->json(['message' => 'Checklist packing tersimpan.']);
    }

    public function store(Request $request): RedirectResponse
    {
        Gate::authorize('manage-trip');
        $data = $this->validated($request);
        $trip = $this->trip();
        DB::transaction(function () use ($data, $trip) {
            $category = PackingCategory::where('trip_id', $trip->id)->whereKey($data['packing_category_id'])->lockForUpdate()->firstOrFail();
            $category->items()->create([
                'name' => $data['name'],
                'sort_order' => min(65535, (int) $category->items()->max('sort_order') + 1),
            ]);
            TripPackingChanged::dispatch($trip->id);
        });

        return to_route('packing.index');
    }

    public function update(Request $request, PackingItem $item): RedirectResponse
    {
        Gate::authorize('manage-trip');
        $this->ensureCurrentTrip($item);
        $data = $this->validated($request);
        $trip = $this->trip();
        DB::transaction(function () use ($item, $data, $trip) {
            $item = PackingItem::whereKey($item->id)->lockForUpdate()->firstOrFail();
            $item->load('category');
            $this->ensureCurrentTrip($item);
            $item->update($data);
            TripPackingChanged::dispatch($trip->id);
        });

        return to_route('packing.index');
    }

    public function destroy(PackingItem $item): RedirectResponse
    {
        Gate::authorize('manage-trip');
        $this->ensureCurrentTrip($item);
        $trip = $this->trip();
        DB::transaction(function () use ($item, $trip) {
            $item = PackingItem::whereKey($item->id)->lockForUpdate()->firstOrFail();
            $item->load('category');
            $this->ensureCurrentTrip($item);
            $item->delete();
            TripPackingChanged::dispatch($trip->id);
        });

        return to_route('packing.index');
    }

    /** @return array<string, mixed> */
    private function validated(Request $request): array
    {
        return $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'packing_category_id' => ['required', 'integer', Rule::exists('packing_categories', 'id')->where('trip_id', $this->trip()->id)],
        ]);
    }

    private function trip(): Trip
    {
        return Trip::where('slug', 'trip-awal-tahun-2027')->firstOrFail();
    }

    private function ensureCurrentTrip(PackingItem $item): void
    {
        abort_unless($item->category->trip_id === $this->trip()->id, 404);
    }
}
