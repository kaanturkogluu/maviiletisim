<!DOCTYPE html>
<html lang="tr">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="csrf-token" content="{{ csrf_token() }}" />
  <meta name="robots" content="noindex, nofollow" />
  <title>Giriş Yap — Mavi İletişim Yönetim Paneli</title>
  <link rel="icon" type="image/svg+xml" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Cdefs%3E%3ClinearGradient id='g' x1='0' y1='0' x2='1' y2='1'%3E%3Cstop offset='0%25' stop-color='%230f2557'/%3E%3Cstop offset='100%25' stop-color='%232563eb'/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect width='64' height='64' rx='16' fill='url(%23g)'/%3E%3Cpath d='M16 44V20h6l10 14 10-14h6v24h-6V30l-10 13-10-13v14h-6z' fill='%23ffffff'/%3E%3Ccircle cx='49' cy='15' r='5' fill='%2338bdf8'/%3E%3C/svg%3E" />
  <script src="https://cdn.tailwindcss.com"></script>
  <script>
    tailwind.config = {
      theme: {
        extend: {
          colors: {
            brand: {
              50: '#eff6ff',
              100: '#dbeafe',
              200: '#bfdbfe',
              500: '#2563eb',
              600: '#1d4ed8',
              700: '#1e40af',
              800: '#1e3a8a',
              900: '#0f2557',
            },
          },
        },
      },
    };
  </script>
</head>
<body class="min-h-screen bg-gradient-to-br from-slate-100 via-blue-50/60 to-slate-100 flex items-center justify-center p-4 font-sans text-slate-800">
  <div class="w-full max-w-md space-y-5">
    <!-- Brand Header -->
    <div class="text-center space-y-2">
      <div class="mx-auto w-14 h-14 rounded-2xl bg-brand-800 text-white flex items-center justify-center font-extrabold text-xl shadow-lg shadow-brand-900/20">
        Mİ
      </div>
      <div>
        <h1 class="text-2xl font-extrabold text-slate-900 tracking-tight">Mavi İletişim</h1>
        <p class="text-xs sm:text-sm text-slate-500 font-medium">Telefoncu Stok, Satış &amp; Cari Yönetim Paneli</p>
      </div>
    </div>

    <!-- Login Card -->
    <div class="bg-white rounded-3xl border border-slate-200/90 shadow-xl shadow-slate-200/60 p-6 sm:p-8 space-y-5">
      <div>
        <h2 class="text-base font-bold text-slate-900">Yönetici Girişi</h2>
        <p class="text-xs text-slate-500 mt-0.5">Devam etmek için yönetici hesabınızla oturum açın.</p>
      </div>

      @if (session('status'))
        <div class="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs font-semibold text-emerald-800">
          ✓ {{ session('status') }}
        </div>
      @endif

      @if ($errors->any())
        <div class="rounded-xl bg-rose-50 border border-rose-300 px-3.5 py-2.5 text-xs font-semibold text-rose-700 space-y-1">
          @foreach ($errors->all() as $error)
            <div>⚠ {{ $error }}</div>
          @endforeach
        </div>
      @endif

      <form method="POST" action="{{ url('/login') }}" class="space-y-4" autocomplete="on">
        @csrf

        <div>
          <label for="email" class="block text-xs font-semibold text-slate-700 mb-1.5">E-posta Adresi</label>
          <input
            id="email"
            name="email"
            type="email"
            required
            autofocus
            autocomplete="username"
            value="{{ old('email', 'admin@maviiletisim.com') }}"
            placeholder="admin@maviiletisim.com"
            class="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-brand-500 transition"
          />
        </div>

        <div>
          <label for="password" class="block text-xs font-semibold text-slate-700 mb-1.5">Şifre</label>
          <div class="relative">
            <input
              id="password"
              name="password"
              type="password"
              required
              autocomplete="current-password"
              placeholder="••••••••"
              class="w-full pl-3.5 pr-11 py-2.5 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-brand-500 transition"
            />
            <button
              type="button"
              id="togglePwd"
              aria-label="Şifreyi göster veya gizle"
              class="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-700 rounded-lg"
            >
              <svg id="eyeIcon" class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7-11-7-11-7z"/>
                <circle cx="12" cy="12" r="3"/>
              </svg>
            </button>
          </div>
        </div>

        <label class="flex items-start gap-2.5 cursor-pointer select-none bg-brand-50/60 border border-brand-100 rounded-xl p-3">
          <input
            type="checkbox"
            name="remember"
            value="1"
            {{ old('remember', '1') ? 'checked' : '' }}
            class="mt-0.5 w-4 h-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
          />
          <span class="text-xs">
            <span class="font-bold text-brand-900 block">Oturumu sürekli açık tut</span>
            <span class="text-[11px] text-slate-500">Çıkış yapmadığınız sürece bu cihazda oturumunuz zaman aşımına uğramadan açık kalır.</span>
          </span>
        </label>

        <button
          type="submit"
          class="w-full py-3 px-4 rounded-xl bg-brand-700 hover:bg-brand-800 active:scale-[0.99] text-white text-sm font-bold shadow-md shadow-brand-700/20 transition"
        >
          Güvenli Giriş Yap
        </button>
      </form>
    </div>

    <!-- Security Footer -->
    <div class="text-center text-[11px] text-slate-500 space-y-1">
      <div class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/80 border border-slate-200 font-semibold text-slate-600">
        <span class="w-2 h-2 rounded-full bg-emerald-500"></span>
        <span>CSRF • Bcrypt Şifreleme • Brute-Force Koruması Aktif</span>
      </div>
    </div>
  </div>

  <script>
    document.getElementById('togglePwd').addEventListener('click', function () {
      var input = document.getElementById('password');
      input.type = input.type === 'password' ? 'text' : 'password';
    });
  </script>
</body>
</html>
