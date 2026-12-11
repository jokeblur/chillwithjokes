<?php

namespace App\Http\Controllers;

use App\Models\Trip;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Hash;

class TripQuizQuestionController extends Controller
{
    public function store(Request $request): RedirectResponse
    {
        Gate::authorize('manage-trip');
        $data = $request->validate([
            'question' => ['required', 'string', 'max:255'],
            'answer' => ['required', 'string', 'max:200', 'regex:/[^\s\p{Z}]/u'],
        ]);

        $trip = Trip::where('slug', 'trip-awal-tahun-2027')->firstOrFail();
        $trip->quizQuestions()->create([
            'question' => $data['question'],
            'answer_hash' => Hash::make($this->normalizeAnswer($data['answer'])),
            'is_active' => true,
        ]);

        return to_route('dashboard');
    }

    public function update(Request $request, int $question): RedirectResponse
    {
        Gate::authorize('manage-trip');
        $data = $request->validate([
            'question' => ['required', 'string', 'max:255'],
            'answer' => ['nullable', 'string', 'max:200', 'regex:/[^\s\p{Z}]/u'],
            'is_active' => ['required', 'boolean'],
        ]);

        $trip = Trip::where('slug', 'trip-awal-tahun-2027')->firstOrFail();
        $record = $trip->quizQuestions()->findOrFail($question);
        $record->question = $data['question'];
        $record->is_active = $data['is_active'];
        if (isset($data['answer'])) {
            $record->answer_hash = Hash::make($this->normalizeAnswer($data['answer']));
        }
        $record->save();

        return to_route('dashboard');
    }

    private function normalizeAnswer(string $answer): string
    {
        $normalized = preg_replace('/[\s\p{Z}]+/u', '', mb_strtolower($answer));
        if ($normalized === null) {
            throw new \InvalidArgumentException('Jawaban harus berupa teks UTF-8 yang valid.');
        }

        return hash('sha256', $normalized);
    }
}
