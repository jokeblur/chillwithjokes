import { router, useForm, usePage } from '@inertiajs/react';
import { CircleHelp } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import {
    Dialog,
    DialogContent,
    DialogTitle,
    DialogTrigger,
} from '@/components/ui/dialog';
import '../../css/quiz-question-submission.css';

export function QuizQuestionSubmissionButton() {
    const { auth, quizQuestionSubmission } = usePage().props;
    const { allowed, submitted, limit, questions } = quizQuestionSubmission;
    const [open, setOpen] = useState(false);
    const [status, setStatus] = useState('');
    const form = useForm({
        question: '',
        answer: '',
        type: 'essay' as 'essay' | 'multiple_choice',
        difficulty: 'easy' as 'easy' | 'medium' | 'hard',
        options: { A: '', B: '', C: '' },
    });

    if (auth.user?.role !== 'peserta' || (!allowed && questions.length === 0)) {
        return null;
    }

    const canSubmit = allowed && submitted < limit;
    function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        setStatus('');
        form.post('/kuis/pertanyaan-peserta', {
            preserveScroll: true,
            onSuccess: (page) => {
                const { submitted: updatedCount, limit: questionLimit } =
                    page.props.quizQuestionSubmission;
                const remaining = questionLimit - updatedCount;
                setStatus(
                    remaining > 0
                        ? `Pertanyaan berhasil diajukan. Kamu masih bisa mengajukan ${remaining} pertanyaan lagi.`
                        : 'Pertanyaan berhasil diajukan. Jatah dua pertanyaanmu sudah habis.',
                );
                form.reset();
            },
        });
    }

    return (
        <Dialog
            open={open}
            onOpenChange={(nextOpen) => {
                setOpen(nextOpen);
                if (nextOpen) {
                    router.reload({
                        only: ['quizQuestionSubmission'],
                    });
                }
            }}
        >
            <DialogTrigger asChild>
                <button
                    className="trip-music-quiz-trigger"
                    type="button"
                    aria-label={
                        canSubmit
                            ? 'Ajukan pertanyaan kuis'
                            : 'Lihat hasil pertanyaan kuis'
                    }
                    title={
                        canSubmit
                            ? 'Ajukan pertanyaan kuis'
                            : 'Lihat hasil pertanyaan kuis'
                    }
                >
                    <CircleHelp size={18} aria-hidden="true" />
                </button>
            </DialogTrigger>
            <DialogContent
                className="quiz-question-submission-dialog"
                overlayClassName="quiz-question-submission-overlay"
            >
                <DialogTitle>
                    {submitted > 0
                        ? 'Demage Pertanyaanmu'
                        : 'Ayoo.. Berpartisipasi untuk pertanyaan kuis isuak Kolam !'}
                </DialogTitle>
                {questions.length > 0 && (
                    <section className="quiz-submitted-question-results">
                        <h3>Pertanyaan yang kamu ajukan</h3>
                        <ul>
                            {questions.map((question) => (
                                <li key={question.id}>
                                    <span>{question.question}</span>
                                    <div className="quiz-submitted-question-answer">
                                        <small>Jawaban kamu</small>
                                        <strong>
                                            {question.answer ??
                                                'Jawaban tidak tersimpan untuk pertanyaan lama.'}
                                        </strong>
                                    </div>
                                    <div className="quiz-submitted-question-counts">
                                        <p>
                                            <strong>
                                                {question.correctRespondents}
                                            </strong>
                                            <span>peserta menjawab benar</span>
                                        </p>
                                        <p>
                                            <strong>
                                                {question.incorrectRespondents}
                                            </strong>
                                            <span>peserta menjawab salah</span>
                                        </p>
                                    </div>
                                </li>
                            ))}
                        </ul>
                    </section>
                )}
                {canSubmit && (
                    <form
                        className="quiz-question-submission-form"
                        onSubmit={submit}
                    >
                        <label htmlFor="participant-quiz-question">
                            Pertanyaan
                        </label>
                        <input
                            id="participant-quiz-question"
                            type="text"
                            maxLength={255}
                            value={form.data.question}
                            onChange={(event) =>
                                form.setData('question', event.target.value)
                            }
                            disabled={form.processing}
                            required
                        />
                        {form.errors.question && (
                            <p
                                className="quiz-question-submission-error"
                                role="alert"
                            >
                                {form.errors.question}
                            </p>
                        )}
                        <label htmlFor="participant-quiz-question-type">
                            Jenis pertanyaan
                        </label>
                        <select
                            id="participant-quiz-question-type"
                            value={form.data.type}
                            onChange={(event) =>
                                form.setData(
                                    'type',
                                    event.target.value as
                                        | 'essay'
                                        | 'multiple_choice',
                                )
                            }
                            disabled={form.processing}
                        >
                            <option value="essay">Esai</option>
                            <option value="multiple_choice">
                                Pilihan ganda (A, B, C)
                            </option>
                        </select>
                        <label htmlFor="participant-quiz-question-difficulty">
                            Tingkat kesulitan
                        </label>
                        <select
                            id="participant-quiz-question-difficulty"
                            value={form.data.difficulty}
                            onChange={(event) =>
                                form.setData(
                                    'difficulty',
                                    event.target.value as
                                        | 'easy'
                                        | 'medium'
                                        | 'hard',
                                )
                            }
                            disabled={form.processing}
                        >
                            <option value="easy">Gampang — 50 poin</option>
                            <option value="medium">Sedang — 100 poin</option>
                            <option value="hard">Sulit — 150 poin</option>
                        </select>
                        {form.data.type === 'multiple_choice' && (
                            <>
                                {(['A', 'B', 'C'] as const).map((key) => (
                                    <div key={key}>
                                        <label
                                            htmlFor={`participant-quiz-option-${key}`}
                                        >
                                            Pilihan {key}
                                        </label>
                                        <input
                                            id={`participant-quiz-option-${key}`}
                                            type="text"
                                            maxLength={200}
                                            value={form.data.options[key]}
                                            onChange={(event) =>
                                                form.setData('options', {
                                                    ...form.data.options,
                                                    [key]: event.target.value,
                                                })
                                            }
                                            disabled={form.processing}
                                            required
                                        />
                                    </div>
                                ))}
                                {form.errors.options && (
                                    <p
                                        className="quiz-question-submission-error"
                                        role="alert"
                                    >
                                        {form.errors.options}
                                    </p>
                                )}
                            </>
                        )}
                        <label htmlFor="participant-quiz-answer">
                            Jawaban yang benar
                        </label>
                        {form.data.type === 'multiple_choice' ? (
                            <select
                                id="participant-quiz-answer"
                                value={form.data.answer}
                                onChange={(event) =>
                                    form.setData('answer', event.target.value)
                                }
                                disabled={form.processing}
                                required
                            >
                                <option value="">Pilih jawaban benar</option>
                                {(['A', 'B', 'C'] as const).map((key) => (
                                    <option key={key} value={key}>
                                        {key} —{' '}
                                        {form.data.options[key] || '(kosong)'}
                                    </option>
                                ))}
                            </select>
                        ) : (
                            <input
                                id="participant-quiz-answer"
                                type="text"
                                autoComplete="off"
                                maxLength={200}
                                value={form.data.answer}
                                onChange={(event) =>
                                    form.setData('answer', event.target.value)
                                }
                                disabled={form.processing}
                                required
                            />
                        )}
                        {form.errors.answer && (
                            <p
                                className="quiz-question-submission-error"
                                role="alert"
                            >
                                {form.errors.answer}
                            </p>
                        )}
                        {status && (
                            <p
                                className="quiz-question-submission-status"
                                role="status"
                            >
                                {status}
                            </p>
                        )}
                        <button
                            className="quiz-submit"
                            type="submit"
                            disabled={
                                form.processing ||
                                !form.data.question.trim() ||
                                !form.data.answer.trim() ||
                                (form.data.type === 'multiple_choice' &&
                                    !Object.values(form.data.options).every(
                                        (option) => option.trim(),
                                    ))
                            }
                        >
                            {form.processing ? 'Mengirim…' : 'Kirim pertanyaan'}
                        </button>
                    </form>
                )}
            </DialogContent>
        </Dialog>
    );
}
