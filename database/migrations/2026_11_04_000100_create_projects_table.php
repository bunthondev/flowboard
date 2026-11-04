<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Workspace projects: docs, tasks and meeting notes are grouped by project.
 * `uid` is the client-generated id (`prj-…`), unique per user.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('projects', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('uid', 100);
            $table->string('name', 80);
            $table->unsignedInteger('position')->default(0);
            $table->timestampsTz(3);

            $table->unique(['user_id', 'uid']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('projects');
    }
};
