<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Per-user sync bookkeeping for the local-first client: the optimistic-lock version, editor preferences,
 * deletion tombstones (id → deleted at, ms) and room owner keys created on any of the user's devices.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('account_sync_states', function (Blueprint $table) {
            $table->foreignId('user_id')->primary()->constrained()->cascadeOnDelete();
            $table->unsignedBigInteger('version')->default(0);
            $table->json('prefs')->nullable();
            $table->timestampTz('prefs_updated_at', 3)->nullable();
            $table->json('tombstones');
            $table->json('owner_keys');
            $table->timestampsTz();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('account_sync_states');
    }
};
