<?php

use App\Http\Controllers\AuthController;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Route;

// Herkese açık kurumsal vitrin anasayfası
Route::get('/', function () {
    return view('home');
})->name('home');

Route::get('/login', [AuthController::class, 'showLogin'])->name('login');
Route::post('/login', [AuthController::class, 'login']);
Route::post('/logout', [AuthController::class, 'logout'])->middleware('auth')->name('logout');

Route::middleware('auth')->group(function () {
    Route::get('/panel', function () {
        $path = base_path('frontend/index.html');
        abort_unless(File::exists($path), 404);

        $html = File::get($path);
        $csrfMeta = '<meta name="csrf-token" content="' . e(csrf_token()) . '" />';
        $userScript = '<script>window.__AUTH_USER__ = ' . json_encode([
            'name' => auth()->user()?->name,
            'email' => auth()->user()?->email,
        ], JSON_UNESCAPED_UNICODE) . ';</script>';

        $html = str_replace('</head>', "  {$csrfMeta}\n  {$userScript}\n</head>", $html);

        return response($html, 200, [
            'Content-Type' => 'text/html; charset=UTF-8',
            'Cache-Control' => 'no-store, no-cache, must-revalidate',
        ]);
    })->name('panel');

    Route::get('/dist/{path}', function (string $path) {
        $baseDir = realpath(base_path('frontend/dist'));
        $target = realpath($baseDir . DIRECTORY_SEPARATOR . $path);

        if (!$baseDir || !$target || !str_starts_with($target, $baseDir) || !is_file($target)) {
            abort(404);
        }

        return response()->file($target, [
            'Content-Type' => 'application/javascript; charset=UTF-8',
            'Cache-Control' => 'public, max-age=31536000, immutable',
        ]);
    })->where('path', '.*');

    Route::get('/js/{path}', function (string $path) {
        $baseDir = realpath(base_path('frontend/js'));
        $target = realpath($baseDir . DIRECTORY_SEPARATOR . $path);

        if (!$baseDir || !$target || !str_starts_with($target, $baseDir) || !is_file($target)) {
            abort(404);
        }

        return response()->file($target, [
            'Content-Type' => 'application/javascript; charset=UTF-8',
            'Cache-Control' => 'no-cache',
        ]);
    })->where('path', '.*');
});
