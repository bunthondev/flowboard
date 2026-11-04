<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Whiteboards and their elements. A board belongs to exactly one owner: a user's synced workspace or a shared room.
 * Element payloads are `json` (not `jsonb`) on purpose: the client compares serialized elements, so key order must survive.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('boards', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->nullable()->constrained()->cascadeOnDelete();
            $table->foreignUuid('room_id')->nullable()->constrained()->cascadeOnDelete();
            $table->string('uid', 100);
            $table->string('name', 80);
            $table->unsignedInteger('position')->default(0);
            $table->char('content_hash', 40)->nullable();
            $table->timestampsTz(3);

            $table->unique(['user_id', 'uid']);
            $table->unique(['room_id', 'uid']);
        });

        if (DB::getDriverName() === 'pgsql') {
            DB::statement('ALTER TABLE boards ADD CONSTRAINT boards_single_owner CHECK (num_nonnulls(user_id, room_id) = 1)');
        }

        Schema::create('board_elements', function (Blueprint $table) {
            $table->id();
            $table->foreignId('board_id')->constrained()->cascadeOnDelete();
            $table->string('uid', 100);
            $table->string('type', 16);
            $table->unsignedInteger('position');
            $table->json('data');

            $table->unique(['board_id', 'uid']);
            $table->index(['board_id', 'position']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('board_elements');
        Schema::dropIfExists('boards');
    }
};
