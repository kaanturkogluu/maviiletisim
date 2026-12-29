<?php

use App\Http\Controllers\Api\PanelApiController;
use App\Http\Controllers\AuthController;
use Illuminate\Support\Facades\Route;

Route::middleware(['web', 'auth'])->group(function () {
    Route::get('/health', [PanelApiController::class, 'health']);
    Route::get('/bootstrap', [PanelApiController::class, 'bootstrap']);
    Route::post('/sync', [PanelApiController::class, 'sync']);
    Route::post('/backup/reset', [PanelApiController::class, 'reset']);
    Route::post('/backup/send-mail', [PanelApiController::class, 'sendBackupMail']);
    Route::post('/auth/change-password', [AuthController::class, 'changePassword']);
});
