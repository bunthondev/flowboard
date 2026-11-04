<?php

use Illuminate\Support\Facades\Route;

/*
| The whiteboard works for guests (saved in the browser) and signed-in users (synced to the account).
| One page serves the local board and room links; the workspace pages are Docs, Tasks and Meeting notes.
*/

Route::inertia('/', 'flowboard/board')->name('home');
Route::inertia('r/{code}', 'flowboard/board')->where('code', '[^/]+')->name('rooms.edit');
Route::inertia('s/{token}', 'flowboard/board')->where('token', '[^/]+')->name('rooms.view');

Route::inertia('docs', 'flowboard/workspace', ['section' => 'docs'])->name('workspace.docs');
Route::inertia('tasks', 'flowboard/workspace', ['section' => 'tasks'])->name('workspace.tasks');
Route::inertia('meetings', 'flowboard/workspace', ['section' => 'meetings'])->name('workspace.meetings');

require __DIR__.'/settings.php';
