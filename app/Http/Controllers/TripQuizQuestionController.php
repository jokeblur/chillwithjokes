<?php

namespace App\Http\Controllers;

use App\Models\Trip;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\ValidationException;
use PhpOffice\PhpSpreadsheet\IOFactory;
use PhpOffice\PhpSpreadsheet\Reader\Exception;
use PhpOffice\PhpSpreadsheet\Spreadsheet;
use PhpOffice\PhpSpreadsheet\Writer\Xlsx;
use Symfony\Component\HttpFoundation\StreamedResponse;

class TripQuizQuestionController extends Controller
{
    public function template(): StreamedResponse
    {
        Gate::authorize('manage-trip');

        $spreadsheet = new Spreadsheet;
        $questionsSheet = $spreadsheet->getActiveSheet();
        $questionsSheet->setTitle('Pertanyaan');
        $questionsSheet->fromArray([[
            'Pertanyaan',
            'Jenis',
            'Tingkat Kesulitan',
            'Jawaban',
            'A',
            'B',
            'C',
        ]]);
        $questionsSheet->getStyle('A1:G1')->getFont()->setBold(true);
        $questionsSheet->freezePane('A2');
        $questionsSheet->getAutoFilter()->setRange('A1:G1');

        $instructionsSheet = $spreadsheet->createSheet();
        $instructionsSheet->setTitle('Petunjuk');
        $instructionsSheet->fromArray([
            ['Panduan template pertanyaan kuis'],
            ['Isi soal di sheet Pertanyaan dan jangan ubah judul kolomnya.'],
            ['Jenis soal', 'Kolom Jawaban', 'Kolom A, B, dan C'],
            ['Esai', 'Isi teks jawaban benar', 'Kosongkan'],
            ['Pilihan Ganda', 'Isi huruf A/B/C yang benar', 'Isi semua pilihan'],
            ['Tingkat Kesulitan', 'Gampang / Sedang / Sulit', 'Kosongkan = Gampang'],
            ['Contoh esai', 'Sebutkan warna langit cerah.', 'Biru'],
            ['Contoh pilihan ganda', 'Ibu kota Indonesia?', 'B', 'Jakarta', 'Bandung', 'Surabaya'],
            ['Contoh pada sheet ini hanya panduan dan tidak ikut diimpor.'],
        ]);
        $instructionsSheet->getStyle('A1:F1')->getFont()->setBold(true);
        $instructionsSheet->getColumnDimension('A')->setWidth(28);
        foreach (['B', 'C', 'D', 'E', 'F', 'G'] as $column) {
            $instructionsSheet->getColumnDimension($column)->setWidth(32);
        }
        $spreadsheet->setActiveSheetIndex(0);

        return response()->streamDownload(
            static fn () => (new Xlsx($spreadsheet))->save('php://output'),
            'template-pertanyaan-kuis.xlsx',
            ['Content-Type' => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
        );
    }

    public function store(Request $request): RedirectResponse
    {
        Gate::authorize('manage-trip');
        $data = $request->validate([
            'question' => ['required', 'string', 'max:255'],
            'answer' => ['required', 'string', 'max:200', 'regex:/[^\s\p{Z}]/u'],
            'type' => ['sometimes', 'required', 'in:essay,multiple_choice'],
            'difficulty' => ['sometimes', 'required', 'in:easy,medium,hard'],
            'options' => ['required_if:type,multiple_choice', 'array'],
            'options.A' => ['required_if:type,multiple_choice', 'nullable', 'string', 'max:200'],
            'options.B' => ['required_if:type,multiple_choice', 'nullable', 'string', 'max:200'],
            'options.C' => ['required_if:type,multiple_choice', 'nullable', 'string', 'max:200'],
        ]);

        $trip = Trip::where('slug', 'trip-awal-tahun-2027')->firstOrFail();
        $type = $data['type'] ?? 'essay';
        $difficulty = $data['difficulty'] ?? 'easy';
        $options = $type === 'multiple_choice' ? ($data['options'] ?? null) : null;
        if (! is_string($data['question']) || ! is_string($data['answer']) || ! is_string($type)
            || ($options !== null && ! is_array($options))) {
            throw ValidationException::withMessages(['question' => 'Data pertanyaan tidak valid.']);
        }
        $this->createQuestion($trip, $data['question'], $data['answer'], $type, $options, $difficulty);

        return to_route('dashboard');
    }

    public function update(Request $request, int $question): RedirectResponse
    {
        Gate::authorize('manage-trip');
        $data = $request->validate([
            'question' => ['required', 'string', 'max:255'],
            'answer' => ['nullable', 'required_if:type,multiple_choice', 'string', 'max:200', 'regex:/[^\s\p{Z}]/u'],
            'is_active' => ['required', 'boolean'],
            'type' => ['sometimes', 'required', 'in:essay,multiple_choice'],
            'difficulty' => ['sometimes', 'required', 'in:easy,medium,hard'],
            'options' => ['required_if:type,multiple_choice', 'array'],
            'options.A' => ['required_if:type,multiple_choice', 'nullable', 'string', 'max:200'],
            'options.B' => ['required_if:type,multiple_choice', 'nullable', 'string', 'max:200'],
            'options.C' => ['required_if:type,multiple_choice', 'nullable', 'string', 'max:200'],
        ]);

        $trip = Trip::where('slug', 'trip-awal-tahun-2027')->firstOrFail();
        $record = $trip->quizQuestions()
            ->whereNull('submitted_by_user_id')
            ->findOrFail($question);
        if (isset($data['type']) && $data['type'] !== $record->type && ! isset($data['answer'])) {
            throw ValidationException::withMessages([
                'answer' => 'Isi jawaban benar saat mengganti jenis pertanyaan.',
            ]);
        }
        $record->question = $data['question'];
        $record->is_active = $data['is_active'];
        $type = $data['type'] ?? $record->type;
        if (isset($data['difficulty'])) {
            $record->difficulty = $data['difficulty'];
        }
        if (isset($data['type'])) {
            $record->type = $type;
            $record->options = $type === 'multiple_choice' ? $data['options'] : null;
        }
        if (isset($data['answer'])) {
            $answer = $data['answer'];
            if ($type === 'multiple_choice') {
                $options = $data['options'] ?? $record->options ?? [];
                $answer = $this->correctOptionKey($answer, $options);
                if ($answer === null) {
                    throw ValidationException::withMessages([
                        'answer' => 'Pilih jawaban benar A, B, atau C.',
                    ]);
                }
            }
            $record->answer_hash = Hash::make($this->normalizeAnswer($answer));
            $record->correct_answer = $answer;
        }
        if ($record->type === 'multiple_choice' && ! $this->optionsAreValid($record->options ?? [])) {
            throw ValidationException::withMessages([
                'options' => 'Pilihan A, B, dan C harus berbeda dan tidak boleh kosong.',
            ]);
        }
        $record->save();

        return to_route('dashboard');
    }

    public function destroy(int $question): RedirectResponse
    {
        Gate::authorize('manage-trip');

        $trip = Trip::where('slug', 'trip-awal-tahun-2027')->firstOrFail();
        $record = $trip->quizQuestions()->findOrFail($question);
        if (
            $record->dailyAssignments()->exists()
            || $record->userDailyAssignments()->exists()
            || $record->attempts()->exists()
        ) {
            return to_route('dashboard')->withErrors([
                'question' => 'Pertanyaan sudah pernah dipakai. Nonaktifkan saja agar riwayat dan skor tetap aman.',
            ]);
        }

        $record->delete();

        return to_route('dashboard');
    }

    public function import(Request $request): RedirectResponse
    {
        Gate::authorize('manage-trip');
        $data = $request->validate([
            'file' => ['required', 'file', 'mimes:xlsx,xls,csv', 'max:5120'],
        ]);

        try {
            $sheet = IOFactory::load($data['file']->getRealPath())->getActiveSheet();
            $rows = $sheet->toArray(null, true, true, true);
        } catch (Exception|\InvalidArgumentException|\ValueError $exception) {
            throw ValidationException::withMessages([
                'file' => 'File Excel tidak dapat dibaca. Pastikan formatnya .xlsx, .xls, atau .csv.',
            ]);
        }

        $headerRow = array_shift($rows);
        if (! is_array($headerRow)) {
            throw ValidationException::withMessages(['file' => 'File tidak berisi baris judul kolom.']);
        }
        $headers = [];
        foreach ($headerRow as $column => $value) {
            $header = mb_strtolower(trim((string) $value));
            $headers[$column] = match ($header) {
                'pertanyaan', 'question' => 'question',
                'jenis', 'type' => 'type',
                'tingkat kesulitan', 'tingkat', 'difficulty', 'level' => 'difficulty',
                'jawaban', 'jawaban benar', 'answer' => 'answer',
                'a', 'opsi a', 'option a' => 'A',
                'b', 'opsi b', 'option b' => 'B',
                'c', 'opsi c', 'option c' => 'C',
                default => null,
            };
        }
        if (! in_array('question', $headers, true) || ! in_array('answer', $headers, true)) {
            throw ValidationException::withMessages([
                'file' => 'Kolom wajib: Pertanyaan dan Jawaban. Untuk pilihan ganda sertakan kolom Jenis, A, B, dan C.',
            ]);
        }

        $questionColumn = array_search('question', $headers, true);
        $typeColumn = array_search('type', $headers, true);
        $swappedQuestionTypeColumns = false;
        if ($questionColumn !== false && $typeColumn !== false) {
            foreach ($rows as $candidateRow) {
                if (collect($candidateRow)->every(fn ($value) => trim((string) $value) === '')) {
                    continue;
                }

                $questionValue = trim((string) ($candidateRow[$questionColumn] ?? ''));
                $typeValue = trim((string) ($candidateRow[$typeColumn] ?? ''));
                $swappedQuestionTypeColumns = $this->normalizeQuestionType($questionValue) !== null
                    && $this->normalizeQuestionType($typeValue) === null;
                break;
            }
        }

        $questions = [];
        foreach ($rows as $index => $row) {
            if (collect($row)->every(fn ($value) => trim((string) $value) === '')) {
                continue;
            }
            if (count($questions) >= 500) {
                throw ValidationException::withMessages(['file' => 'Maksimal 500 pertanyaan dapat diimpor sekaligus.']);
            }

            $values = [];
            foreach ($headers as $column => $key) {
                if ($key !== null) {
                    $values[$key] = trim((string) ($row[$column] ?? ''));
                }
            }
            if ($swappedQuestionTypeColumns) {
                $questionValue = $values['question'] ?? '';
                $values['question'] = $values['type'] ?? '';
                $values['type'] = $questionValue;
            }
            $rowNumber = $index + 2;
            $type = $this->normalizeQuestionType($values['type'] ?? 'esai');
            if ($type === null) {
                throw ValidationException::withMessages(['file' => "Jenis soal di baris {$rowNumber} harus Esai atau Pilihan Ganda."]);
            }
            $difficulty = $this->normalizeDifficulty($values['difficulty'] ?? '');
            if ($difficulty === null) {
                throw ValidationException::withMessages(['file' => "Tingkat kesulitan di baris {$rowNumber} harus Gampang, Sedang, atau Sulit."]);
            }

            $question = $values['question'] ?? '';
            $answer = $values['answer'] ?? '';
            $options = $type === 'multiple_choice' ? [
                'A' => $values['A'] ?? '',
                'B' => $values['B'] ?? '',
                'C' => $values['C'] ?? '',
            ] : null;
            if ($question === '' || mb_strlen($question) > 255 || $answer === '' || mb_strlen($answer) > 200) {
                throw ValidationException::withMessages(['file' => "Pertanyaan dan jawaban wajib diisi (maks. 255/200 karakter) pada baris {$rowNumber}."]);
            }
            if ($type === 'multiple_choice') {
                if (in_array('', $options, true) || max(array_map('mb_strlen', $options)) > 200) {
                    throw ValidationException::withMessages(['file' => "Pilihan A, B, dan C wajib diisi (maks. 200 karakter) pada baris {$rowNumber}."]);
                }
                if (! $this->optionsAreValid($options)) {
                    throw ValidationException::withMessages(['file' => "Pilihan A, B, dan C harus berbeda pada baris {$rowNumber}."]);
                }
                $correctKey = $this->correctOptionKey($answer, $options);
                if ($correctKey === null) {
                    throw ValidationException::withMessages(['file' => "Jawaban baris {$rowNumber} harus berupa A, B, atau C (atau teks pilihan yang sesuai)."]);
                }
                $answer = $correctKey;
            }
            $questions[] = [
                'question' => $question,
                'answer' => $answer,
                'type' => $type,
                'options' => $options,
                'difficulty' => $difficulty,
            ];
        }

        if ($questions === []) {
            throw ValidationException::withMessages(['file' => 'Tidak ada pertanyaan yang dapat diimpor.']);
        }

        $trip = Trip::where('slug', 'trip-awal-tahun-2027')->firstOrFail();
        DB::transaction(function () use ($questions, $trip) {
            foreach ($questions as $question) {
                $this->createQuestion(
                    $trip,
                    $question['question'],
                    $question['answer'],
                    $question['type'],
                    $question['options'],
                    $question['difficulty'],
                );
            }
        });

        return to_route('dashboard')->with('quiz_import_message', count($questions).' pertanyaan berhasil diimpor.');
    }

    /** @param array<array-key, mixed>|null $options */
    private function createQuestion(Trip $trip, string $question, string $answer, string $type, ?array $options, string $difficulty = 'easy'): void
    {
        if ($type === 'multiple_choice') {
            if ($options === null) {
                throw ValidationException::withMessages(['options' => 'Pilihan A, B, dan C wajib diisi.']);
            }
            $correctKey = $this->correctOptionKey($answer, $options);
            if ($correctKey === null) {
                throw ValidationException::withMessages(['answer' => 'Pilih jawaban benar A, B, atau C.']);
            }
            $answer = $correctKey;
        }
        $trip->quizQuestions()->create([
            'question' => $question,
            'answer_hash' => Hash::make($this->normalizeAnswer($answer)),
            'correct_answer' => $answer,
            'is_active' => true,
            'type' => $type,
            'options' => $options,
            'difficulty' => $difficulty,
        ]);
    }

    /** @param array<array-key, mixed> $options */
    private function correctOptionKey(string $answer, array $options): ?string
    {
        if (! $this->optionsAreValid($options)) {
            return null;
        }
        $normalized = $this->normalizeText($answer);
        if (in_array($normalized, ['a', 'b', 'c'], true)) {
            return strtoupper($normalized);
        }
        foreach ($options as $key => $option) {
            if (is_string($option) && $normalized === $this->normalizeText($option)) {
                return (string) $key;
            }
        }

        return null;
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
            $normalized[] = $this->normalizeText($option);
        }

        return ! in_array('', $normalized, true) && count(array_unique($normalized)) === 3;
    }

    private function normalizeAnswer(string $answer): string
    {
        return hash('sha256', $this->normalizeText($answer));
    }

    private function normalizeText(string $answer): string
    {
        $normalized = preg_replace('/[\s\p{Z}]+/u', '', mb_strtolower($answer));
        if ($normalized === null) {
            throw new \InvalidArgumentException('Jawaban harus berupa teks UTF-8 yang valid.');
        }

        return $normalized;
    }

    private function normalizeQuestionType(string $type): ?string
    {
        return match (mb_strtolower(trim($type))) {
            'esai', 'essay' => 'essay',
            'pilihan ganda', 'pilihan_ganda', 'multiple choice', 'multiple_choice', 'pg' => 'multiple_choice',
            default => null,
        };
    }

    private function normalizeDifficulty(string $difficulty): ?string
    {
        $difficulty = mb_strtolower(trim($difficulty));
        if ($difficulty === '') {
            return 'easy';
        }

        return match ($difficulty) {
            'gampang', 'mudah', 'easy' => 'easy',
            'sedang', 'medium', 'intermediate' => 'medium',
            'sulit', 'hard', 'susah' => 'hard',
            default => null,
        };
    }
}
