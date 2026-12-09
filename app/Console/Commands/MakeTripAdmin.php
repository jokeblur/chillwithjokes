<?php

namespace App\Console\Commands;

use App\Models\User;
use Illuminate\Console\Command;
use Illuminate\Support\Str;

class MakeTripAdmin extends Command
{
    protected $signature = 'trip:make-admin {email : Email akun yang akan dijadikan admin}';

    protected $description = 'Menetapkan akun yang sudah ada sebagai admin trip';

    public function handle(): int
    {
        $email = Str::lower(trim((string) $this->argument('email')));
        $user = User::where('email', $email)->first();

        if ($user === null) {
            $this->error('Akun tidak ditemukan. Daftarkan akun terlebih dahulu.');

            return self::FAILURE;
        }

        if ($user->hasRole('admin') && $user->is_approved) {
            $this->info('Akun tersebut sudah menjadi admin.');

            return self::SUCCESS;
        }

        $user->forceFill(['role' => 'admin', 'is_approved' => true])->save();
        $this->info('Role admin berhasil ditetapkan.');

        return self::SUCCESS;
    }
}
