<?php

use App\Http\Controllers\Api\AccountDataController;
use App\Http\Controllers\Api\FileController;
use App\Http\Controllers\Api\NetworkInfoController;
use App\Http\Controllers\Api\RoomController;
use App\Http\Controllers\Api\RoomOpsController;
use Illuminate\Support\Facades\Route;

/*
| Flowboard JSON API, used by the whiteboard client. Registered with the `web` middleware group on purpose:
| it authenticates with the same session cookie as the pages (and is CSRF-protected the same way).
*/

Route::prefix('api')->name('api.')->group(function () {
    Route::get('network-info', NetworkInfoController::class)->name('network-info');

    Route::middleware('auth')->group(function () {
        Route::get('account/data', [AccountDataController::class, 'show'])->name('account.data.show');
        Route::put('account/data', [AccountDataController::class, 'update'])->name('account.data.update');

        Route::get('files/{id}', [FileController::class, 'show'])->name('files.show');
        Route::put('files/{id}', [FileController::class, 'update'])->name('files.update');
    });

    Route::post('rooms', [RoomController::class, 'store'])->middleware('throttle:flowboard-room-create')->name('rooms.store');
    Route::get('rooms/by-code/{code}', [RoomController::class, 'showByCode'])->name('rooms.by-code');
    Route::get('rooms/by-view/{token}', [RoomController::class, 'showByView'])->name('rooms.by-view');

    Route::whereUuid('room')->group(function () {
        Route::get('rooms/{room}/snapshot', [RoomController::class, 'snapshot'])->name('rooms.snapshot');
        Route::post('rooms/{room}/rotate', [RoomController::class, 'rotate'])->name('rooms.rotate');
        Route::delete('rooms/{room}', [RoomController::class, 'destroy'])->name('rooms.destroy');

        Route::post('rooms/{room}/ops', [RoomOpsController::class, 'store'])->name('rooms.ops.store');
        Route::get('rooms/{room}/ops/{version}', [RoomOpsController::class, 'show'])->whereNumber('version')->name('rooms.ops.show');
    });
});
