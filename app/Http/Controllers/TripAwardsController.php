<?php

namespace App\Http\Controllers;

use App\Models\PackingItem;
use App\Models\Trip;
use App\Models\User;
use App\Services\TripAwards;
use App\Services\UserRank;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\URL;
use Inertia\Inertia;
use Inertia\Response;

class TripAwardsController extends Controller
{
    public function index(TripAwards $awards): Response
    {
        $trip = Trip::where('slug', 'trip-awal-tahun-2027')->firstOrFail();
        $announcement = DB::table('trip_award_announcements')->where('trip_id', $trip->id)->first();
        $certificates = $announcement
            ? DB::table('trip_award_certificates')->where('announcement_id', $announcement->id)->orderBy('participant_name')->orderBy('id')->get()->map(fn ($row) => [
                'id' => $row->id, 'name' => $row->participant_name, 'awards' => json_decode($row->awards, true, flags: JSON_THROW_ON_ERROR),
            ])
            : [];

        return Inertia::render('awards', [
            'announcement' => $announcement ? ['tripName' => $trip->name, 'startDate' => $announcement->start_date, 'endDate' => $announcement->end_date] : null,
            'certificates' => $certificates,
            'deadline' => $awards->deadline($trip)?->toIso8601String(),
        ]);
    }

    public function certificate(int $id): Response
    {
        return $this->renderCertificate($id);
    }

    public function sharedCertificate(int $id): Response
    {
        return $this->renderCertificate($id);
    }

    public function preview(): Response
    {
        $trip = Trip::where('slug', 'trip-awal-tahun-2027')->firstOrFail();

        return Inertia::render('certificate', [
            'certificate' => [
                'name' => 'Contoh Nama Peserta',
                'awards' => ['Si Paling Kompak', 'Peserta Family Gathering'],
                'tripName' => $trip->name,
                'startDate' => $trip->start_date->toDateString(),
                'endDate' => $trip->end_date->toDateString(),
                'shareUrl' => '',
                'photoUrl' => null,
            ],
            'preview' => true,
        ]);
    }

    private function renderCertificate(int $id): Response
    {
        $trip = Trip::where('slug', 'trip-awal-tahun-2027')->firstOrFail();
        $certificate = DB::table('trip_award_certificates')->join('trip_award_announcements', 'trip_award_announcements.id', '=', 'trip_award_certificates.announcement_id')
            ->where('trip_award_announcements.trip_id', $trip->id)->where('trip_award_certificates.id', $id)
            ->select('trip_award_certificates.*', 'trip_award_announcements.start_date', 'trip_award_announcements.end_date')->first();
        abort_if($certificate === null, 404);

        return Inertia::render('certificate', ['certificate' => [
            'name' => $certificate->participant_name,
            'awards' => json_decode($certificate->awards, true, flags: JSON_THROW_ON_ERROR),
            'tripName' => $trip->name,
            'startDate' => $certificate->start_date,
            'endDate' => $certificate->end_date,
            'shareUrl' => URL::signedRoute('awards.certificate.share', ['id' => $certificate->id]),
            'photoUrl' => $certificate->photo_path !== null
                ? Storage::disk('public')->url($certificate->photo_path)
                : null,
        ]]);
    }

    public function packing(Request $request, UserRank $rank): Response
    {
        $trip = Trip::where('slug', 'trip-awal-tahun-2027')->firstOrFail();
        $user = $request->user();
        abort_unless($user instanceof User, 401);
        $rank->recordPackingProgress($user, CarbonImmutable::now('Asia/Jakarta'));
        $checked = DB::table('personal_packing_checks')->where('user_id', $user->id)
            ->where('is_checked', true)->pluck('packing_item_id')->all();
        $categories = $trip->packingCategories()->with(['items' => fn ($q) => $q->orderBy('sort_order')->orderBy('id')])
            ->orderBy('sort_order')->orderBy('id')->get()->map(fn ($category) => [
                'id' => $category->id, 'name' => $category->name,
                'items' => $category->items->map(fn ($item) => ['id' => $item->id, 'name' => $item->name, 'checked' => in_array($item->id, $checked)]),
            ]);

        return Inertia::render('personal-packing', ['categories' => $categories]);
    }

    public function check(Request $request, PackingItem $item, UserRank $rank): JsonResponse
    {
        $trip = Trip::where('slug', 'trip-awal-tahun-2027')->firstOrFail();
        abort_unless($item->category->trip_id === $trip->id, 404);
        $data = $request->validate(['is_checked' => ['required', 'boolean']]);
        DB::table('personal_packing_checks')->updateOrInsert(
            ['packing_item_id' => $item->id, 'user_id' => $request->user()->id],
            ['is_checked' => $data['is_checked'], 'updated_at' => now(), 'created_at' => now()],
        );
        $user = $request->user();
        abort_unless($user instanceof User, 401);
        $rank->recordPackingProgress($user, CarbonImmutable::now('Asia/Jakarta'));

        return response()->json(['message' => 'Packing pribadi disimpan.']);
    }
}
