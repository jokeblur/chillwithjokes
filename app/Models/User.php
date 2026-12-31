<?php

namespace App\Models;

use Database\Factories\UserFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Illuminate\Support\Carbon;
use Laravel\Fortify\Contracts\PasskeyUser;
use Laravel\Fortify\PasskeyAuthenticatable;
use Laravel\Fortify\TwoFactorAuthenticatable;

/**
 * @property int $id
 * @property string $name
 * @property string $email
 * @property Carbon|null $email_verified_at
 * @property string $password
 * @property string $role
 * @property bool $can_check_activities
 * @property bool $is_approved
 * @property bool $is_active
 * @property bool $can_submit_quiz_questions
 * @property Carbon|null $deleted_at
 * @property string|null $two_factor_secret
 * @property string|null $two_factor_recovery_codes
 * @property Carbon|null $two_factor_confirmed_at
 * @property string|null $remember_token
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 */
#[Fillable(['name', 'email', 'password'])]
#[Hidden(['password', 'two_factor_secret', 'two_factor_recovery_codes', 'remember_token'])]
class User extends Authenticatable implements PasskeyUser
{
    protected $attributes = [
        'is_active' => true,
    ];

    /** @use HasFactory<UserFactory> */
    use HasFactory, Notifiable, PasskeyAuthenticatable, SoftDeletes, TwoFactorAuthenticatable;

    public function hasRole(string $role): bool
    {
        return $this->role === $role;
    }

    /** @return HasMany<Participant, $this> */
    public function participations(): HasMany
    {
        return $this->hasMany(Participant::class);
    }

    /** @return HasMany<TripQuizAttempt, $this> */
    public function tripQuizAttempts(): HasMany
    {
        return $this->hasMany(TripQuizAttempt::class);
    }

    /** @return HasMany<ActivityChecklist, $this> */
    public function changedActivityChecklists(): HasMany
    {
        return $this->hasMany(ActivityChecklist::class, 'changed_by');
    }

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'password' => 'hashed',
            'can_check_activities' => 'boolean',
            'is_approved' => 'boolean',
            'is_active' => 'boolean',
            'can_submit_quiz_questions' => 'boolean',
            'two_factor_confirmed_at' => 'datetime',
        ];
    }
}
