<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('trip_active_days', function (Blueprint $table) {
            $table->id();
            $table->foreignId('trip_id')->constrained()->cascadeOnDelete();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->date('active_date');
            $table->timestamps();
            $table->unique(['trip_id', 'user_id', 'active_date']);
        });
        Schema::create('personal_packing_checks', function (Blueprint $table) {
            $table->id();
            $table->foreignId('packing_item_id')->constrained()->cascadeOnDelete();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->boolean('is_checked')->default(false);
            $table->timestamps();
            $table->unique(['packing_item_id', 'user_id']);
        });
        Schema::create('trip_award_announcements', function (Blueprint $table) {
            $table->id();
            $table->foreignId('trip_id')->unique()->constrained()->cascadeOnDelete();
            $table->string('trip_name');
            $table->date('start_date');
            $table->date('end_date');
            $table->timestamp('announced_at');
            $table->timestamps();
        });
        Schema::create('trip_award_certificates', function (Blueprint $table) {
            $table->id();
            $table->foreignId('announcement_id')->constrained('trip_award_announcements')->cascadeOnDelete();
            $table->string('participant_name');
            $table->json('awards');
            $table->unsignedInteger('active_score');
            $table->unsignedInteger('packing_score');
            $table->unsignedInteger('gallery_score');
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('trip_award_certificates');
        Schema::dropIfExists('trip_award_announcements');
        Schema::dropIfExists('personal_packing_checks');
        Schema::dropIfExists('trip_active_days');
    }
};
