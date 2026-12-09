<?php

namespace Tests;

use App\Models\PeekQuestion;
use App\Models\Trip;
use Illuminate\Foundation\Testing\TestCase as BaseTestCase;
use Illuminate\Support\Facades\Hash;
use Laravel\Fortify\Features;

abstract class TestCase extends BaseTestCase
{
    protected function addPeekQuestion(Trip $trip, string $question = 'Tebakan?', string $answer = 'jawaban'): PeekQuestion
    {
        return $trip->peekQuestions()->create([
            'question' => $question,
            'answer_hash' => Hash::make(hash('sha256', mb_strtolower(trim($answer)))),
        ]);
    }

    protected function peekChallenge(): string
    {
        return $this->getJson(route('peek.question'))->assertOk()->json('challenge');
    }

    protected function skipUnlessFortifyHas(string $feature, ?string $message = null): void
    {
        if (! Features::enabled($feature)) {
            $this->markTestSkipped($message ?? "Fortify feature [{$feature}] is not enabled.");
        }
    }
}
