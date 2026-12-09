<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('packing_categories', function (Blueprint $table) {
            $table->id();
            $table->foreignId('trip_id')->constrained()->cascadeOnDelete();
            $table->string('name');
            $table->string('seed_key')->nullable();
            $table->unsignedSmallInteger('sort_order')->default(0);
            $table->timestamps();
            $table->unique(['trip_id', 'seed_key']);
        });

        Schema::create('packing_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('packing_category_id')->constrained()->cascadeOnDelete();
            $table->string('name');
            $table->string('seed_key')->nullable();
            $table->unsignedSmallInteger('sort_order')->default(0);
            $table->timestamps();
            $table->unique(['packing_category_id', 'seed_key']);
            $table->index(['packing_category_id', 'sort_order']);
        });

        Schema::create('packing_checklists', function (Blueprint $table) {
            $table->id();
            $table->foreignId('packing_item_id')->unique()->constrained()->cascadeOnDelete();
            $table->boolean('is_checked')->default(false);
            $table->foreignId('changed_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('changed_at')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('packing_checklists');
        Schema::dropIfExists('packing_items');
        Schema::dropIfExists('packing_categories');
    }
};
