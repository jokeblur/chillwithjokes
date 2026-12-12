<?php

namespace App\Http\Controllers;

use App\Models\Trip;
use App\Models\User;
use App\Services\TripQuiz;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class TripQuizController extends Controller
{
    public function state(Request $request, TripQuiz $quiz): JsonResponse
    {
        $trip = Trip::where('slug', 'trip-awal-tahun-2027')->firstOrFail();

        return response()->json($quiz->snapshot($trip, $this->user($request)))
            ->header('Cache-Control', 'no-store');
    }

    public function answer(Request $request, TripQuiz $quiz): JsonResponse
    {
        $data = $request->validate([
            'question_id' => ['required', 'integer', 'min:1'],
            'answer' => ['required', 'string', 'max:200', 'regex:/[^\s\p{Z}]/u'],
        ]);
        $trip = Trip::where('slug', 'trip-awal-tahun-2027')->firstOrFail();
        $user = $this->user($request);
        $result = $quiz->answer($trip, $user, (int) $data['question_id'], $data['answer']);

        return response()->json([
            ...$result,
        ])->header('Cache-Control', 'no-store');
    }

    public function leaderboard(TripQuiz $quiz): JsonResponse
    {
        $trip = Trip::where('slug', 'trip-awal-tahun-2027')->firstOrFail();

        return response()->json($quiz->leaderboard($trip))
            ->header('Cache-Control', 'no-store');
    }

    private function user(Request $request): User
    {
        $user = $request->user();
        abort_unless($user instanceof User, 401);

        return $user;
    }
}
