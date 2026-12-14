<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('participants', function (Blueprint $table) {
            $table->string('photo_path')->nullable();
        });

        Schema::table('trip_award_certificates', function (Blueprint $table) {
            $table->foreignId('participant_id')->nullable()->constrained()->nullOnDelete();
            $table->string('photo_path')->nullable();
        });

        $matches = DB::table('trip_award_certificates as certificates')
            ->join('trip_award_announcements as announcements', 'announcements.id', '=', 'certificates.announcement_id')
            ->join('participants', function ($join) {
                $join->on('participants.trip_id', '=', 'announcements.trip_id')
                    ->on('participants.name', '=', 'certificates.participant_name');
            })
            ->select('certificates.id', 'participants.id as participant_id', 'participants.photo_path')
            ->get()
            ->groupBy('id');

        foreach ($matches as $certificateId => $participants) {
            if ($participants->count() !== 1) {
                continue;
            }

            DB::table('trip_award_certificates')
                ->where('id', $certificateId)
                ->update([
                    'participant_id' => $participants->first()->participant_id,
                    'photo_path' => $participants->first()->photo_path,
                ]);
        }
    }

    public function down(): void
    {
        Schema::table('trip_award_certificates', function (Blueprint $table) {
            $table->dropConstrainedForeignId('participant_id');
            $table->dropColumn('photo_path');
        });

        Schema::table('participants', function (Blueprint $table) {
            $table->dropColumn('photo_path');
        });
    }
};
