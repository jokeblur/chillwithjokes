<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('gallery_images', function (Blueprint $table) {
            $table->id();
            $table->foreignId('gallery_id')->constrained()->cascadeOnDelete();
            $table->string('path')->unique();
            $table->unsignedSmallInteger('position');
            $table->timestamps();
            $table->unique(['gallery_id', 'position']);
        });

        Schema::create('gallery_likes', function (Blueprint $table) {
            $table->id();
            $table->foreignId('gallery_id')->constrained()->cascadeOnDelete();
            $table->foreignId('user_id')->nullable()->constrained()->cascadeOnDelete();
            $table->string('visitor_hash', 64)->nullable();
            $table->timestamps();
            $table->unique(['gallery_id', 'user_id']);
            $table->unique(['gallery_id', 'visitor_hash']);
        });

        Schema::create('gallery_comments', function (Blueprint $table) {
            $table->id();
            $table->foreignId('gallery_id')->constrained()->cascadeOnDelete();
            $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $table->string('visitor_hash', 64)->nullable();
            $table->string('author_name');
            $table->string('body', 1000);
            $table->timestamps();
            $table->index(['gallery_id', 'id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('gallery_comments');
        Schema::dropIfExists('gallery_likes');
        Schema::dropIfExists('gallery_images');
    }
};
