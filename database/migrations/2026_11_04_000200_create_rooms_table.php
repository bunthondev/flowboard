<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Shared rooms: anyone with the edit code can edit, anyone with the view token can watch.
 * The owner is the signed-in creator (owner_id) or whoever holds the owner key (only its hash is stored).
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('rooms', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignId('owner_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('name', 80);
            $table->string('edit_code', 16)->unique();
            $table->string('view_token', 64)->unique();
            $table->char('owner_key_hash', 64);
            $table->unsignedBigInteger('version')->default(1);
            $table->timestampsTz(3);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('rooms');
    }
};
