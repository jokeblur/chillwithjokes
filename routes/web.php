<?php

use App\Http\Controllers\Admin\ActivityReportController;
use App\Http\Controllers\Admin\ParticipantManagementController;
use App\Http\Controllers\ChecklistAccessController;
use App\Http\Controllers\DashboardController;
use App\Http\Controllers\GalleryController;
use App\Http\Controllers\GalleryInteractionController;
use App\Http\Controllers\GoogleDriveConnectionController;
use App\Http\Controllers\HeadBreakerController;
use App\Http\Controllers\PackingController;
use App\Http\Controllers\ParticipantQuizQuestionController;
use App\Http\Controllers\PeekController;
use App\Http\Controllers\RundownController;
use App\Http\Controllers\TripAwardsController;
use App\Http\Controllers\TripDatesController;
use App\Http\Controllers\TripDetailsAdminController;
use App\Http\Controllers\TripDetailsController;
use App\Http\Controllers\TripMusicController;
use App\Http\Controllers\TripMusicTrackController;
use App\Http\Controllers\TripNameController;
use App\Http\Controllers\TripQuizController;
use App\Http\Controllers\TripQuizQuestionController;
use App\Http\Controllers\UsageHeartbeatController;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;

Route::get('/', [PeekController::class, 'home'])->name('home');
Route::get('trip-music', TripMusicController::class)->name('trip.music');
Route::get('trip-music/playlist', [TripMusicTrackController::class, 'playlist'])->name('trip.music.playlist');
Route::get('trip-music/tracks/{track}', [TripMusicTrackController::class, 'show'])->whereNumber('track')->name('trip.music.track');
Route::get('galeri', [GalleryController::class, 'index'])->name('gallery.index');
Route::get('rundown-sopir', [RundownController::class, 'busDriver'])->name('rundown.bus-driver');
Route::get('galeri/{gallery}/foto', [GalleryController::class, 'file'])->name('gallery.file');
Route::get('galeri/{gallery}/foto/{image}', [GalleryController::class, 'image'])->name('gallery.image');
Route::get('galeri/{gallery}/komentar', [GalleryInteractionController::class, 'comments'])->name('gallery.comments');
Route::get('penghargaan/sertifikat/{id}/bagikan', [TripAwardsController::class, 'sharedCertificate'])
    ->whereNumber('id')->middleware('signed')->name('awards.certificate.share');
Route::middleware('throttle:30,1')->group(function () {
    Route::post('galeri/{gallery}/like', [GalleryInteractionController::class, 'toggleLike'])->name('gallery.like');
    Route::post('galeri/{gallery}/komentar', [GalleryInteractionController::class, 'storeComment'])->name('gallery.comments.store');
    Route::delete('galeri/{gallery}/komentar/{comment}', [GalleryInteractionController::class, 'destroyComment'])->name('gallery.comments.destroy');
});
Route::post('intip', [PeekController::class, 'enter'])->middleware('throttle:peek-answer')->name('peek.enter');
Route::get('intip/pertanyaan', [PeekController::class, 'question'])->middleware('throttle:peek-question')->name('peek.question');
Route::middleware('trip.viewer')->group(function () {
    Route::get('dashboard', DashboardController::class)->name('dashboard');
    Route::get('leaderboard/kuis', [TripQuizController::class, 'leaderboard'])
        ->name('quiz.leaderboard');
    Route::get('rundown', [RundownController::class, 'index'])->name('rundown.index');
    Route::get('packing', [PackingController::class, 'index'])->name('packing.index');
    Route::get('info-trip', TripDetailsController::class)->name('trip-info.index');
    Route::get('penghargaan', [TripAwardsController::class, 'index'])->name('awards.index');
    Route::get('penghargaan/sertifikat/{id}', [TripAwardsController::class, 'certificate'])->whereNumber('id')->name('awards.certificate');
});

Route::middleware('auth')->group(function () {
    Route::redirect('kuis', '/dashboard')->name('quiz.index');
    Route::get('kuis/data', [TripQuizController::class, 'state'])->name('quiz.state');
    Route::post('kuis/jawab', [TripQuizController::class, 'answer'])
        ->middleware('throttle:10,1')->name('quiz.answer');
    Route::post('kuis/pertanyaan-peserta', [ParticipantQuizQuestionController::class, 'store'])
        ->middleware(['trip.approved', 'role:peserta', 'throttle:5,1'])
        ->name('quiz.participant-questions.store');
});

Route::redirect('email/verify', '/dashboard')->middleware('auth')->name('verification.notice');

Route::middleware('auth')->get('menunggu-persetujuan', function (Request $request) {
    if ($request->user()->is_approved) {
        return to_route('dashboard');
    }

    return inertia('auth/approval-pending');
})->name('approval.pending');

Route::middleware(['auth', 'trip.approved'])->group(function () {
    Route::post('aktivitas/heartbeat', UsageHeartbeatController::class)
        ->middleware('role:peserta')->name('usage.heartbeat');
    Route::get('head-breaker', [HeadBreakerController::class, 'index'])->name('head-breaker.index');
    Route::post('head-breaker/selesai', [HeadBreakerController::class, 'completeGame'])
        ->middleware('throttle:5,1')->name('head-breaker.complete');
    Route::post('head-breaker/level-3/dicapai', [HeadBreakerController::class, 'recordLevelThreeReached'])
        ->middleware(['role:peserta', 'throttle:10,1'])->name('head-breaker.level-three.reached');
    Route::post('head-breaker/level/dicapai', [HeadBreakerController::class, 'recordLevelReached'])
        ->middleware(['role:peserta', 'throttle:10,1'])->name('head-breaker.level.reached');
    Route::post('head-breaker/pertanyaan-penyelamat', [HeadBreakerController::class, 'rescueQuestion'])
        ->middleware('throttle:10,1')->name('head-breaker.rescue-question');
    Route::post('head-breaker/pertanyaan-penyelamat/jawab', [HeadBreakerController::class, 'answerRescueQuestion'])
        ->middleware('throttle:10,1')->name('head-breaker.rescue-answer');
    Route::post('head-breaker/skor', [HeadBreakerController::class, 'saveScore'])
        ->middleware('throttle:10,1')->name('head-breaker.score');
    Route::post('head-breaker/hadiah', [HeadBreakerController::class, 'claimReward'])
        ->middleware('throttle:5,1')->name('head-breaker.reward.claim');
    Route::get('head-breaker/hadiah/{slot}/foto', [HeadBreakerController::class, 'rewardImage'])
        ->whereNumber('slot')->name('head-breaker.reward.image');
    Route::get('head-breaker/leaderboard', [HeadBreakerController::class, 'leaderboardData'])
        ->name('head-breaker.leaderboard');
    Route::get('head-breaker/aksesori/{accessory}', [HeadBreakerController::class, 'accessoryImage'])
        ->whereNumber('accessory')->name('head-breaker.accessory-image');
    Route::post('head-breaker/foto', [HeadBreakerController::class, 'saveHead'])
        ->middleware('throttle:5,1')->name('head-breaker.head');
    Route::delete('head-breaker/karakter/{character}', [HeadBreakerController::class, 'destroyCharacter'])
        ->whereNumber('character')->name('head-breaker.character.destroy');
    Route::post('head-breaker/karakter/pilih', [HeadBreakerController::class, 'selectCharacter'])
        ->middleware('throttle:20,1')->name('head-breaker.character.select');
    Route::post('head-breaker/karakter/aksesori', [HeadBreakerController::class, 'saveAccessories'])
        ->middleware('throttle:10,1')->name('head-breaker.character.accessories');
    Route::get('head-breaker/karakter/{character}', [HeadBreakerController::class, 'image'])
        ->name('head-breaker.character-image');
    Route::get('kegiatan-saat-ini', [DashboardController::class, 'currentActivities'])
        ->middleware('role:peserta')->name('activities.current');
    Route::post('galeri', [GalleryController::class, 'store'])->name('gallery.store');
    Route::patch('rundown/{activity}/checklist', [RundownController::class, 'checklist'])->name('rundown.checklist');
    Route::patch('packing/{item}/checklist', [PackingController::class, 'checklist'])->name('packing.checklist');
    Route::get('packing-pribadi', [TripAwardsController::class, 'packing'])->name('packing.personal');
    Route::patch('packing-pribadi/{item}', [TripAwardsController::class, 'check'])->name('packing.personal.check');

    Route::middleware('role:admin')->prefix('admin')->name('admin.')->group(function () {
        Route::redirect('/', '/dashboard')->name('home');
        Route::get('laporan-aktivitas', [ActivityReportController::class, 'index'])->name('activity-report.index');
        Route::get('laporan-aktivitas/data', [ActivityReportController::class, 'data'])->name('activity-report.data');
        Route::get('peserta', [ParticipantManagementController::class, 'index'])->name('participants.index');
        Route::post('peserta/{user}/reset-password', [ParticipantManagementController::class, 'sendPasswordReset'])
            ->middleware('throttle:10,1')->name('participants.password-reset');
        Route::patch('peserta/{user}/status', [ParticipantManagementController::class, 'updateStatus'])->name('participants.status');
        Route::patch('peserta/{user}/akses-pertanyaan-kuis', [ParticipantManagementController::class, 'updateQuizQuestionAccess'])
            ->name('participants.quiz-question-access');
        Route::delete('peserta/{user}', [ParticipantManagementController::class, 'destroy'])->name('participants.destroy');
        Route::post('head-breaker/hadiah/{slot}', [HeadBreakerController::class, 'updateRewardOption'])
            ->whereNumber('slot')->name('head-breaker.reward-options.update');
        Route::patch('head-breaker/cheat', [HeadBreakerController::class, 'updateCheatSetting'])
            ->name('head-breaker.cheat.update');
        Route::post('head-breaker/aksesori', [HeadBreakerController::class, 'storeAccessory'])
            ->middleware('throttle:10,1')->name('head-breaker.accessories.store');
        Route::post('head-breaker/pertanyaan-penyelamat', [HeadBreakerController::class, 'storeRescueQuestion'])
            ->name('head-breaker.rescue-questions.store');
        Route::patch('head-breaker/pertanyaan-penyelamat/{question}', [HeadBreakerController::class, 'updateRescueQuestion'])
            ->whereNumber('question')->name('head-breaker.rescue-questions.update');
        Route::patch('head-breaker/hadiah/{claim}/berikan', [HeadBreakerController::class, 'fulfillReward'])
            ->whereNumber('claim')->name('head-breaker.reward.fulfill');
        Route::patch('trip-dates', TripDatesController::class)->name('trip-dates.update');
        Route::patch('trip-name', TripNameController::class)->name('trip-name.update');
        Route::get('sertifikat/contoh', [TripAwardsController::class, 'preview'])->name('certificates.preview');
        Route::get('google-drive/connect', [GoogleDriveConnectionController::class, 'connect'])->name('google-drive.connect');
        Route::get('google-drive/callback', [GoogleDriveConnectionController::class, 'callback'])->name('google-drive.callback');
        Route::delete('galeri/{gallery}', [GalleryController::class, 'destroy'])->name('gallery.destroy');
        Route::post('peek-questions', [PeekController::class, 'store'])->name('peek.store');
        Route::put('peek-questions/{question}', [PeekController::class, 'update'])->whereNumber('question')->name('peek.update');
        Route::delete('peek-questions/{question}', [PeekController::class, 'destroy'])->whereNumber('question')->name('peek.destroy');
        Route::post('kuis/pertanyaan', [TripQuizQuestionController::class, 'store'])->name('quiz-questions.store');
        Route::get('kuis/pertanyaan/template', [TripQuizQuestionController::class, 'template'])->name('quiz-questions.template');
        Route::post('kuis/pertanyaan/import', [TripQuizQuestionController::class, 'import'])->name('quiz-questions.import');
        Route::put('kuis/pertanyaan/{question}', [TripQuizQuestionController::class, 'update'])->whereNumber('question')->name('quiz-questions.update');
        Route::delete('kuis/pertanyaan/{question}', [TripQuizQuestionController::class, 'destroy'])->whereNumber('question')->name('quiz-questions.destroy');
        Route::post('trip-music/tracks', [TripMusicTrackController::class, 'store'])->name('trip-music.store');
        Route::delete('trip-music/tracks/{track}', [TripMusicTrackController::class, 'destroy'])->whereNumber('track')->name('trip-music.destroy');
        Route::patch('checklist-access/{user}', ChecklistAccessController::class)->name('checklist-access.update');
        Route::patch('participant-approval/{user}', [ChecklistAccessController::class, 'approve'])->name('participant-approval.update');
        Route::post('packing', [PackingController::class, 'store'])->name('packing.store');
        Route::put('packing/{item}', [PackingController::class, 'update'])->name('packing.update');
        Route::delete('packing/{item}', [PackingController::class, 'destroy'])->name('packing.destroy');
        Route::post('trip-details/{kind}', [TripDetailsAdminController::class, 'save'])->name('trip-details.store');
        Route::put('trip-details/{kind}/{id}', [TripDetailsAdminController::class, 'save'])->whereNumber('id')->name('trip-details.update');
        Route::delete('trip-details/{kind}/{id}', [TripDetailsAdminController::class, 'destroy'])->whereNumber('id')->name('trip-details.destroy');
        Route::post('competitions/{competition}/results', [TripDetailsAdminController::class, 'saveResult'])->name('competition-results.store');
        Route::put('competitions/{competition}/results/{result}', [TripDetailsAdminController::class, 'saveResult'])->name('competition-results.update');
        Route::delete('competitions/{competition}/results/{result}', [TripDetailsAdminController::class, 'destroyResult'])->name('competition-results.destroy');
        Route::post('rundown', [RundownController::class, 'store'])->name('rundown.store');
        Route::put('rundown/{activity}', [RundownController::class, 'update'])->name('rundown.update');
        Route::delete('rundown/{activity}', [RundownController::class, 'destroy'])->name('rundown.destroy');
    });
});

require __DIR__.'/settings.php';
