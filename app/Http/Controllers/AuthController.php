<?php

namespace App\Http\Controllers;

use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Str;
use Illuminate\View\View;

class AuthController extends Controller
{
    public static function ensureDefaultAdmin(): void
    {
        if (User::count() === 0) {
            User::create([
                'name' => 'Yönetici (Mavi İletişim)',
                'email' => 'admin@maviiletisim.com',
                'password' => Hash::make('Mavi2026!'),
            ]);
        }
    }

    public function showLogin(): View|RedirectResponse
    {
        self::ensureDefaultAdmin();

        if (Auth::check()) {
            return redirect('/panel');
        }

        return view('auth.login');
    }

    public function login(Request $request): RedirectResponse
    {
        self::ensureDefaultAdmin();

        $validated = $request->validate([
            'email' => ['required', 'email'],
            'password' => ['required', 'string', 'min:4'],
        ], [
            'email.required' => 'E-posta adresi zorunludur.',
            'email.email' => 'Geçerli bir e-posta adresi girin.',
            'password.required' => 'Şifre zorunludur.',
        ]);

        $throttleKey = Str::transliterate(Str::lower($validated['email']) . '|' . $request->ip());

        if (RateLimiter::tooManyAttempts($throttleKey, 5)) {
            $seconds = RateLimiter::availableIn($throttleKey);
            return back()
                ->withInput($request->only('email', 'remember'))
                ->withErrors([
                    'email' => "Çok fazla hatalı giriş denemesi. Güvenlik nedeniyle {$seconds} saniye sonra tekrar deneyin.",
                ]);
        }

        $remember = $request->boolean('remember');

        if (!Auth::attempt(['email' => $validated['email'], 'password' => $validated['password']], $remember)) {
            RateLimiter::hit($throttleKey, 60);

            return back()
                ->withInput($request->only('email', 'remember'))
                ->withErrors([
                    'email' => 'E-posta adresi veya şifre hatalı.',
                ]);
        }

        RateLimiter::clear($throttleKey);
        $request->session()->regenerate();

        return redirect()->intended('/panel');
    }

    public function logout(Request $request): RedirectResponse
    {
        Auth::logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return redirect('/login')->with('status', 'Güvenli çıkış yapıldı.');
    }

    public function changePassword(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'current_password' => ['required', 'string'],
            'new_password' => ['required', 'string', 'min:6'],
        ]);

        /** @var User $user */
        $user = $request->user();

        if (!Hash::check($validated['current_password'], $user->password)) {
            return response()->json([
                'ok' => false,
                'message' => 'Mevcut giriş şifresi hatalı.',
            ], 422);
        }

        $user->password = Hash::make($validated['new_password']);
        $user->save();

        return response()->json([
            'ok' => true,
            'message' => 'Giriş şifresi başarıyla güncellendi.',
        ]);
    }
}
