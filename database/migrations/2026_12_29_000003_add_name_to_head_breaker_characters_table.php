<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('head_breaker_characters', function (Blueprint $table) {
            $table->string('name')->default('Karakter')->after('id');
        });

        DB::table('head_breaker_characters')
            ->select('id')
            ->orderBy('id')
            ->get()
            ->each(fn (object $character) => DB::table('head_breaker_characters')
                ->where('id', $character->id)
                ->update(['name' => 'Karakter '.$character->id]));
    }

    public function down(): void
    {
        Schema::table('head_breaker_characters', function (Blueprint $table) {
            $table->dropColumn('name');
        });
    }
};
