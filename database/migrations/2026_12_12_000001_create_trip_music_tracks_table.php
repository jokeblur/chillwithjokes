<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('trip_music_tracks', function (Blueprint $table) {
            $table->id();
            $table->foreignId('trip_id')->constrained()->cascadeOnDelete();
            $table->string('title');
            $table->string('path');
            $table->string('mime_type', 100);
            $table->timestamps();
            $table->index(['trip_id', 'id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('trip_music_tracks');
    }
};
