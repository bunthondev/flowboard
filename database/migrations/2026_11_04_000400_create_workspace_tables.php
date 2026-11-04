<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * A signed-in user's workspace content: saved templates, docs and meeting notes, tasks with acceptance criteria,
 * and the attachments listed on them. `uid` columns hold the client-generated ids, unique per user.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('templates', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('uid', 100);
            $table->string('name', 80);
            $table->json('elements');
            $table->unsignedInteger('position')->default(0);
            $table->timestampTz('updated_at', 3)->nullable();

            $table->unique(['user_id', 'uid']);
        });

        Schema::create('documents', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->foreignId('project_id')->nullable()->constrained()->nullOnDelete();
            $table->string('uid', 100);
            $table->string('kind', 16); // App\Enums\DocumentKind
            $table->string('title', 120);
            $table->text('body');
            $table->date('meeting_date')->nullable();
            $table->unsignedInteger('position')->default(0);
            $table->timestampsTz(3);

            $table->unique(['user_id', 'uid']);
            $table->index(['user_id', 'kind']);
        });

        Schema::create('tasks', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->foreignId('project_id')->nullable()->constrained()->nullOnDelete();
            $table->string('uid', 100);
            $table->string('title', 200);
            $table->text('description');
            $table->string('status', 16); // App\Enums\TaskStatus
            $table->unsignedInteger('position')->default(0);
            $table->timestampsTz(3);

            $table->unique(['user_id', 'uid']);
            $table->index(['user_id', 'status']);
        });

        Schema::create('task_criteria', function (Blueprint $table) {
            $table->id();
            $table->foreignId('task_id')->constrained()->cascadeOnDelete();
            $table->string('uid', 100);
            $table->text('text');
            $table->boolean('done')->default(false);
            $table->unsignedInteger('position')->default(0);
        });

        // An attachment listed on a doc, meeting note or task. The bytes are in user_files (they may arrive in either order).
        Schema::create('attachments', function (Blueprint $table) {
            $table->id();
            $table->morphs('attachable');
            $table->string('uid', 100);
            $table->string('name', 200);
            $table->string('mime', 100);
            $table->unsignedBigInteger('size')->default(0);
            $table->unsignedInteger('position')->default(0);
            $table->timestampTz('created_at', 3)->nullable();

            $table->index('uid');
        });

        Schema::create('user_files', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('uid', 100);
            $table->string('name', 200);
            $table->string('mime', 100);
            $table->unsignedBigInteger('size');
            $table->string('disk', 32);
            $table->string('path');
            $table->timestampsTz(3);

            $table->unique(['user_id', 'uid']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('user_files');
        Schema::dropIfExists('attachments');
        Schema::dropIfExists('task_criteria');
        Schema::dropIfExists('tasks');
        Schema::dropIfExists('documents');
        Schema::dropIfExists('templates');
    }
};
