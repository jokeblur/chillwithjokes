<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Password;
use Inertia\Inertia;
use Inertia\Response;

class ParticipantManagementController extends Controller
{
    public function index(Request $request): Response
    {
        Gate::authorize('manage-trip');
        $filters = $request->validate(['search' => ['nullable', 'string', 'max:100']]);
        $search = trim($filters['search'] ?? '');

        $participants = User::query()
            ->where('role', 'peserta')
            ->when($search !== '', fn ($query) => $query->where(function ($query) use ($search) {
                $query->where('name', 'like', "%{$search}%")
                    ->orWhere('email', 'like', "%{$search}%");
            }))
            ->orderBy('name')
            ->paginate(15)
            ->withQueryString()
            ->through(fn (User $user) => [
                'id' => $user->id,
                'name' => $user->name,
                'email' => $user->email,
                'isApproved' => $user->is_approved,
                'isActive' => $user->is_active,
                'canSubmitQuizQuestions' => $user->can_submit_quiz_questions,
                'createdAt' => $user->created_at?->format('d/m/Y'),
            ]);

        return Inertia::render('admin/participants', [
            'participants' => $participants,
            'filters' => ['search' => $search],
            'participantStatus' => $request->session()->get('participant_status'),
        ]);
    }

    public function sendPasswordReset(User $user): RedirectResponse
    {
        $this->authorizeParticipant($user);

        $status = Password::sendResetLink(['email' => $user->email]);
        $sent = $status === Password::RESET_LINK_SENT;

        return to_route('admin.participants.index')->with('participant_status', [
            'type' => $sent ? 'success' : 'error',
            'message' => $sent
                ? "Tautan reset password dikirim ke {$user->email}."
                : 'Tautan reset password tidak dapat dikirim. Coba beberapa saat lagi.',
        ]);
    }

    public function updateStatus(Request $request, User $user): RedirectResponse
    {
        $this->authorizeParticipant($user);
        $data = $request->validate(['is_active' => ['required', 'boolean']]);
        $isActive = (bool) $data['is_active'];

        $user->forceFill(['is_active' => $isActive])->save();

        return to_route('admin.participants.index')->with('participant_status', [
            'type' => 'success',
            'message' => $isActive
                ? "Akun {$user->name} berhasil diaktifkan."
                : "Akun {$user->name} dinonaktifkan. Sesi yang ada akan ditolak saat digunakan kembali.",
        ]);
    }

    public function updateQuizQuestionAccess(Request $request, User $user): RedirectResponse
    {
        $this->authorizeParticipant($user);
        $data = $request->validate([
            'can_submit_quiz_questions' => ['required', 'boolean'],
        ]);
        $allowed = (bool) $data['can_submit_quiz_questions'];

        $user->forceFill(['can_submit_quiz_questions' => $allowed])->save();

        return to_route('admin.participants.index')->with('participant_status', [
            'type' => 'success',
            'message' => $allowed
                ? "Akses mengajukan pertanyaan kuis diberikan kepada {$user->name}."
                : "Akses mengajukan pertanyaan kuis dicabut dari {$user->name}.",
        ]);
    }

    public function destroy(User $user): RedirectResponse
    {
        $this->authorizeParticipant($user);
        $email = $user->email;

        DB::transaction(function () use ($user, $email) {
            DB::table('password_reset_tokens')->where('email', $email)->delete();
            DB::table('sessions')->where('user_id', $user->id)->delete();
            $user->passkeys()->delete();
            $user->forceFill([
                'email' => "deleted-{$user->id}@deleted.invalid",
                'is_active' => false,
                'remember_token' => null,
                'two_factor_secret' => null,
                'two_factor_recovery_codes' => null,
                'two_factor_confirmed_at' => null,
            ])->save();
            $user->delete();
        });

        return to_route('admin.participants.index')->with('participant_status', [
            'type' => 'success',
            'message' => "Akun {$user->name} dihapus. Konten dan riwayat trip tetap dipertahankan.",
        ]);
    }

    private function authorizeParticipant(User $user): void
    {
        Gate::authorize('manage-trip');
        abort_unless($user->hasRole('peserta'), 404);
    }
}
