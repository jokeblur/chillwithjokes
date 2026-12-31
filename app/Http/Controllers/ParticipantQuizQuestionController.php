<?php

namespace App\Http\Controllers;

use App\Models\Trip;
use App\Models\TripQuizQuestion;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\ValidationException;

class ParticipantQuizQuestionController extends Controller
{
    public function store(Request $request): RedirectResponse
    {
        $data = $request->validate([
            'question' => ['required', 'string', 'max:255', 'regex:/[^\s\p{Z}]/u'],
            'answer' => ['required', 'string', 'max:200', 'regex:/[^\s\p{Z}]/u'],
            'type' => ['sometimes', 'required', 'in:essay,multiple_choice'],
            'difficulty' => ['sometimes', 'required', 'in:easy,medium,hard'],
            'options' => ['required_if:type,multiple_choice', 'array'],
            'options.A' => ['required_if:type,multiple_choice', 'nullable', 'string', 'max:200'],
            'options.B' => ['required_if:type,multiple_choice', 'nullable', 'string', 'max:200'],
            'options.C' => ['required_if:type,multiple_choice', 'nullable', 'string', 'max:200'],
        ]);
        $type = $data['type'] ?? 'essay';
        $difficulty = $data['difficulty'] ?? 'easy';
        $options = $type === 'multiple_choice' ? ($data['options'] ?? null) : null;
        if ($type === 'multiple_choice') {
            if (! is_array($options) || ! $this->optionsAreValid($options)) {
                throw ValidationException::withMessages([
                    'options' => 'Pilihan A, B, dan C harus berbeda dan tidak boleh kosong.',
                ]);
            }
            if (! in_array($data['answer'], ['A', 'B', 'C'], true)) {
                throw ValidationException::withMessages([
                    'answer' => 'Pilih jawaban benar A, B, atau C.',
                ]);
            }
        }

        $user = $request->user();
        abort_unless($user instanceof User && $user->hasRole('peserta'), 403);

        DB::transaction(function () use ($user, $data, $type, $difficulty, $options): void {
            $lockedUser = User::query()->whereKey($user->id)->lockForUpdate()->firstOrFail();
            $trip = Trip::query()->where('slug', 'trip-awal-tahun-2027')->firstOrFail();

            if (! $lockedUser->can_submit_quiz_questions) {
                throw ValidationException::withMessages([
                    'question' => 'Akses mengajukan pertanyaan kuis belum diberikan oleh admin.',
                ]);
            }

            if (CarbonImmutable::now('Asia/Jakarta')->toDateString() >= $trip->start_date->toDateString()) {
                throw ValidationException::withMessages([
                    'question' => 'Pengajuan pertanyaan kuis ditutup pada hari keberangkatan.',
                ]);
            }

            $count = TripQuizQuestion::query()
                ->where('trip_id', $trip->id)
                ->where('submitted_by_user_id', $lockedUser->id)
                ->count();

            if ($count >= 2) {
                throw ValidationException::withMessages([
                    'question' => 'Jatah pengajuan pertanyaan kuis kamu sudah habis.',
                ]);
            }

            $trip->quizQuestions()->create([
                'question' => trim($data['question']),
                'answer_hash' => Hash::make($this->normalizeAnswer($data['answer'])),
                'correct_answer' => trim($data['answer']),
                'type' => $type,
                'difficulty' => $difficulty,
                'options' => $options,
                'is_active' => true,
                'submitted_by_user_id' => $lockedUser->id,
            ]);
        });

        return to_route('dashboard')
            ->with('quiz_question_status', 'Pertanyaan kuis berhasil diajukan. Jawabanmu disimpan secara rahasia.');
    }

    private function normalizeAnswer(string $answer): string
    {
        $normalized = preg_replace('/[\s\p{Z}]+/u', '', mb_strtolower($answer));
        if ($normalized === null) {
            throw new \UnexpectedValueException('Jawaban kuis tidak dapat dinormalisasi.');
        }

        return hash('sha256', $normalized);
    }

    /** @param array<array-key, mixed> $options */
    private function optionsAreValid(array $options): bool
    {
        $keys = array_keys($options);
        sort($keys);
        if ($keys !== ['A', 'B', 'C']) {
            return false;
        }

        $normalized = [];
        foreach ($options as $option) {
            if (! is_string($option)) {
                return false;
            }
            $normalized[] = $this->normalizeAnswer($option);
        }

        return ! in_array($this->normalizeAnswer(''), $normalized, true)
            && count(array_unique($normalized)) === 3;
    }
}
