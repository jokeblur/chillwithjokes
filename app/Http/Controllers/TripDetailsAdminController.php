<?php

namespace App\Http\Controllers;

use App\Events\TripDetailsChanged;
use App\Models\Accommodation;
use App\Models\Competition;
use App\Models\CompetitionResult;
use App\Models\Participant;
use App\Models\PicAssignment;
use App\Models\Supply;
use App\Models\Trip;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use RuntimeException;
use Throwable;

class TripDetailsAdminController extends Controller
{
    public function save(Request $request, string $kind, ?int $id = null): RedirectResponse
    {
        Gate::authorize('manage-trip');
        $trip = $this->trip();
        $model = $this->record($trip, $kind, $id);
        $data = $this->validateRecord($request, $trip, $kind, $id);
        $oldPhotoPath = $model instanceof Accommodation || $model instanceof Participant
            ? $model->photo_path
            : null;
        $newPhotoPath = null;
        $photoChanged = ($model instanceof Accommodation || $model instanceof Participant)
            && $request->hasFile('photo');
        if (($model instanceof Accommodation || $model instanceof Participant) && $request->hasFile('photo')) {
            $directory = $model instanceof Participant ? 'certificate-participants' : 'accommodations';
            $storedPath = $request->file('photo')->store($directory, 'public');
            if (! is_string($storedPath)) {
                throw new RuntimeException($model instanceof Participant
                    ? 'Foto peserta gagal disimpan.'
                    : 'Foto penginapan gagal disimpan.');
            }
            $newPhotoPath = $storedPath;
            $data['photo_path'] = $newPhotoPath;
        }
        if ($model instanceof Participant && $request->boolean('remove_photo') && ! $request->hasFile('photo')) {
            $photoChanged = true;
            $data['photo_path'] = null;
        }
        unset($data['photo'], $data['remove_photo']);

        try {
            DB::transaction(function () use ($model, $data, $trip) {
                if ($model->exists) {
                    $model = $model->newQuery()->where('trip_id', $trip->id)->whereKey($model->getKey())->lockForUpdate()->firstOrFail();
                }
                $participants = [];
                if ($model instanceof Competition) {
                    $participants = $data['participants'] ?? [];
                    if ($model->exists && $model->results()->whereNotIn('participant_id', $participants)->exists()) {
                        throw ValidationException::withMessages(['participants' => 'Hapus hasil lomba peserta terlebih dahulu sebelum mengeluarkannya dari lomba.']);
                    }
                    unset($data['participants']);
                }
                $model->fill($data);
                $model->setAttribute('trip_id', $trip->id);
                $model->save();
                if ($model instanceof Participant) {
                    DB::table('trip_award_certificates')
                        ->where('participant_id', $model->id)
                        ->update([
                            'photo_path' => $model->photo_path,
                            'updated_at' => now(),
                        ]);
                }
                if ($model instanceof Competition) {
                    $model->participants()->sync($participants);
                }
                TripDetailsChanged::dispatch($trip->id);
            });
        } catch (Throwable $exception) {
            if ($newPhotoPath !== null && ! Storage::disk('public')->delete($newPhotoPath)) {
                Log::warning('Foto baru gagal dibersihkan setelah penyimpanan gagal.', [
                    'path' => $newPhotoPath,
                ]);
            }

            throw $exception;
        }

        if ($photoChanged && $oldPhotoPath !== null && $oldPhotoPath !== $newPhotoPath) {
            $this->deletePhotoIfUnused(
                $oldPhotoPath,
                $model instanceof Participant
                    ? 'Foto sertifikat peserta lama gagal dihapus setelah diganti.'
                    : 'Foto penginapan lama gagal dihapus setelah diganti.',
            );
        }

        return to_route('trip-info.index');
    }

    public function destroy(string $kind, int $id): RedirectResponse
    {
        Gate::authorize('manage-trip');
        $trip = $this->trip();
        $model = $this->record($trip, $kind, $id);
        $photoPath = $model instanceof Accommodation || $model instanceof Participant
            ? $model->photo_path
            : null;
        DB::transaction(function () use ($model, $trip) {
            $model = $model->newQuery()->where('trip_id', $trip->id)->whereKey($model->getKey())->lockForUpdate()->firstOrFail();
            if ($model instanceof Participant && CompetitionResult::where('participant_id', $model->id)->exists()) {
                throw ValidationException::withMessages(['participant' => 'Hapus hasil lomba peserta terlebih dahulu sebelum menghapus peserta.']);
            }
            $model->delete();
            TripDetailsChanged::dispatch($trip->id);
        });

        if ($photoPath !== null) {
            $this->deletePhotoIfUnused($photoPath, 'Foto gagal dihapus setelah data dihapus.');
        }

        return to_route('trip-info.index');
    }

    public function saveResult(Request $request, Competition $competition, ?CompetitionResult $result = null): RedirectResponse
    {
        Gate::authorize('manage-trip');
        $trip = $this->trip();
        abort_unless($competition->trip_id === $trip->id, 404);
        if ($result !== null) {
            abort_unless($result->competition_id === $competition->id, 404);
        }

        DB::transaction(function () use ($request, $trip, $competition, $result) {
            $competition = Competition::where('trip_id', $trip->id)->lockForUpdate()->findOrFail($competition->id);
            $data = $request->validate([
                'participant_id' => ['required', 'integer', Rule::exists('competition_participants', 'participant_id')->where('competition_id', $competition->id),
                    Rule::unique('competition_results', 'participant_id')->where('competition_id', $competition->id)->ignore($result?->id)],
                'rank' => ['required', 'integer', 'min:1', 'max:65535', Rule::unique('competition_results', 'rank')->where('competition_id', $competition->id)->ignore($result?->id)],
                'prize' => ['nullable', 'string', 'max:255'],
                'notes' => ['nullable', 'string', 'max:5000'],
            ]);
            if ($result === null) {
                $competition->results()->create($data);
            } else {
                $competition->results()->findOrFail($result->id)->update($data);
            }
            TripDetailsChanged::dispatch($trip->id);
        });

        return to_route('trip-info.index');
    }

    public function destroyResult(Competition $competition, CompetitionResult $result): RedirectResponse
    {
        Gate::authorize('manage-trip');
        $trip = $this->trip();
        abort_unless($competition->trip_id === $trip->id && $result->competition_id === $competition->id, 404);
        DB::transaction(function () use ($competition, $result, $trip) {
            $competition = Competition::where('trip_id', $trip->id)->lockForUpdate()->findOrFail($competition->id);
            $competition->results()->findOrFail($result->id)->delete();
            TripDetailsChanged::dispatch($trip->id);
        });

        return to_route('trip-info.index');
    }

    private function trip(): Trip
    {
        return Trip::where('slug', 'trip-awal-tahun-2027')->firstOrFail();
    }

    private function deletePhotoIfUnused(string $path, string $failureMessage): void
    {
        if (
            DB::table('participants')->where('photo_path', $path)->exists()
            || DB::table('trip_award_certificates')->where('photo_path', $path)->exists()
        ) {
            return;
        }

        if (! Storage::disk('public')->delete($path)) {
            Log::warning($failureMessage, ['path' => $path]);
        }
    }

    private function record(Trip $trip, string $kind, ?int $id): Model
    {
        $model = match ($kind) {
            'participants' => new Participant,
            'pics' => new PicAssignment,
            'accommodations' => new Accommodation,
            'competitions' => new Competition,
            'supplies' => new Supply,
            default => abort(404),
        };

        return $id === null ? $model : $model->newQuery()->where('trip_id', $trip->id)->findOrFail($id);
    }

    /** @return array<string, mixed> */
    private function validateRecord(Request $request, Trip $trip, string $kind, ?int $id = null): array
    {
        $participant = Rule::exists('participants', 'id')->where('trip_id', $trip->id);
        $text = ['nullable', 'string', 'max:5000'];
        $rules = match ($kind) {
            'participants' => [
                'name' => ['required', 'string', 'max:255'],
                'user_id' => ['nullable', 'integer',
                    Rule::exists('users', 'id')->where('is_approved', true),
                    Rule::unique('participants', 'user_id')->where('trip_id', $trip->id)->ignore($id)],
                'photo' => ['nullable', 'image', 'mimes:jpg,jpeg,png,webp', 'max:5120', 'dimensions:min_width=1,min_height=1,max_width=12000,max_height=12000'],
                'remove_photo' => ['nullable', 'boolean'],
                'phone' => ['nullable', 'string', 'max:40'],
                'vehicle' => ['nullable', 'string', 'max:255'],
                'notes' => $text,
            ],
            'pics' => [
                'participant_id' => ['required', 'integer', $participant],
                'responsibility' => ['required', Rule::in(PicAssignment::RESPONSIBILITIES)],
                'description' => $text,
            ],
            'accommodations' => [
                'name' => ['required', 'string', 'max:255'],
                'photo' => ['nullable', 'image', 'mimes:jpg,jpeg,png,webp', 'max:5120', 'dimensions:min_width=1,min_height=1,max_width=12000,max_height=12000'],
                'address' => ['nullable', 'string', 'max:255'],
                'phone' => ['nullable', 'string', 'max:40'],
                'check_in' => ['nullable', 'date_format:Y-m-d'],
                'check_out' => ['nullable', 'date_format:Y-m-d', Rule::when($request->filled('check_in'), ['after_or_equal:check_in'])],
                'booking_info' => $text,
                'price' => ['nullable', 'numeric', 'min:0', 'max:999999999999.99', 'decimal:0,2'],
                'notes' => $text,
            ],
            'competitions' => [
                'name' => ['required', 'string', 'max:255'],
                'description' => $text,
                'scheduled_date' => ['nullable', 'date_format:Y-m-d', 'required_with:scheduled_time'],
                'scheduled_time' => ['nullable', 'date_format:H:i'],
                'notes' => $text,
                'participants' => ['present', 'array', 'max:500'],
                'participants.*' => ['integer', 'distinct', $participant],
            ],
            'supplies' => [
                'name' => ['required', 'string', 'max:255'],
                'quantity' => ['nullable', 'numeric', 'min:0', 'max:99999999.99', 'decimal:0,2'],
                'unit' => ['nullable', 'string', 'max:50'],
                'participant_id' => ['nullable', 'integer', $participant],
                'status' => ['required', Rule::in(['belum', 'dibeli'])],
                'notes' => $text,
            ],
            default => abort(404),
        };

        return $request->validate($rules);
    }
}
