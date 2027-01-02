(function () {
  const { useState, useEffect, useRef } = React;
  const { CURRENCY_LABELS, formatTRY } = window.App.Utils;

  // Reusable Select2 React Wrapper (works cleanly inside modals & supports stock-code filtering)
  function Select2({ value, onChange, options = [], placeholder = 'Seçiniz...', disabled = false, required = false, searchPlaceholder = 'Ara...', syncKey = '' }) {
    const selectRef = useRef(null);
    const onChangeRef = useRef(onChange);
    onChangeRef.current = onChange;

    // Always pin "+ Özel ... Gir..." options to the very TOP of the dropdown
    const isCustomOpt = (o) => String(o?.value || '').startsWith('Özel ');
    const orderedOptions = [
      ...options.filter((o) => isCustomOpt(o)),
      ...options.filter((o) => !isCustomOpt(o)),
    ];

    const optionsKey = orderedOptions.map((o) => `${o.value}|${o.label}|${o.searchKey || ''}`).join(';;');

    useEffect(() => {
      const el = selectRef.current;
      if (!el || !window.$ || !window.$.fn.select2) return;

      const $el = window.$(el);
      const $modalParent = $el.closest('.modal-select2-root');

      $el.select2({
        width: '100%',
        placeholder,
        allowClear: false,
        dropdownParent: $modalParent.length ? $modalParent : window.$(document.body),
        language: {
          noResults: () => 'Sonuç bulunamadı',
          searching: () => 'Aranıyor...',
        },
        templateResult: function (data) {
          if (!data.id) return data.text;
          if (data.element && data.element.getAttribute('data-always-show') === '1') {
            const span = document.createElement('span');
            span.className = 'font-bold text-brand-700';
            span.textContent = data.text;
            return span;
          }
          return data.text;
        },
        matcher: function (params, data) {
          // Always keep "+ Özel ... Gir..." visible even when search yields no matches
          if (data.element && data.element.getAttribute('data-always-show') === '1') {
            return data;
          }
          if (!params.term || !params.term.trim()) return data;
          if (!data.text) return null;
          const term = params.term.toLowerCase().trim();
          const text = data.text.toLowerCase();
          const extra = data.element ? String(data.element.getAttribute('data-search') || '').toLowerCase() : '';
          if (text.includes(term) || extra.includes(term)) return data;
          return null;
        },
      });

      $el.on('select2:open', () => {
        const searchField = document.querySelector('.select2-container--open .select2-search__field');
        if (searchField) {
          searchField.placeholder = searchPlaceholder;
          setTimeout(() => searchField.focus(), 10);
        }
      });

      $el.on('change.s2react', function () {
        const val = window.$(this).val();
        if (onChangeRef.current) onChangeRef.current(val == null ? '' : String(val));
      });

      return () => {
        $el.off('change.s2react');
        $el.off('select2:open');
        if ($el.data('select2')) {
          $el.select2('destroy');
        }
      };
    }, [optionsKey, placeholder, disabled, searchPlaceholder]);

    useEffect(() => {
      const el = selectRef.current;
      if (!el || !window.$) return;
      const $el = window.$(el);
      $el.val(value ?? '').trigger('change.select2');
    }, [value, optionsKey, syncKey]);

    return (
      <select
        ref={selectRef}
        value={value ?? ''}
        disabled={disabled}
        required={required}
        onChange={(e) => onChange && onChange(e.target.value)}
        className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-xl"
      >
        <option value="">{placeholder}</option>
        {orderedOptions.map((opt) => (
          <option
            key={String(opt.value)}
            value={opt.value}
            data-search={opt.searchKey || ''}
            data-always-show={isCustomOpt(opt) ? '1' : '0'}
          >
            {opt.label}
          </option>
        ))}
      </select>
    );
  }

  const NAV_ITEMS = [
    { id: 'dashboard', label: 'Anasayfa', short: 'Anasayfa', icon: 'home' },
    { id: 'phones', label: 'Telefonlar', short: 'Telefon', icon: 'phone' },
    { id: 'tablets', label: 'Tabletler', short: 'Tablet', icon: 'tablet' },
    { id: 'accessories', label: 'Aksesuarlar', short: 'Aksesuar', icon: 'box' },
    { id: 'sales', label: 'Satışlar', short: 'Satışlar', icon: 'cart' },
    { id: 'returns', label: 'Geri Alınan Cihazlar', short: 'Geri Alım', icon: 'return' },
    { id: 'customers', label: 'Müşteriler', short: 'Müşteriler', icon: 'users' },
    { id: 'cari', label: 'Cari & Kasa / Virman', short: 'Cari', icon: 'wallet' },
    { id: 'reports', label: 'Raporlar', short: 'Rapor', icon: 'chart' },
    { id: 'datacenter', label: 'Veri Merkezi', short: 'Veri', icon: 'database' },
    { id: 'settings', label: 'Ayarlar', short: 'Ayarlar', icon: 'settings' },
    { id: 'logs', label: 'İşlem Geçmişi', short: 'Geçmiş', icon: 'history' },
  ];

  function Icon({ name, className = 'w-5 h-5' }) {
    const props = { className, fill: 'none', stroke: 'currentColor', strokeWidth: 1.9, strokeLinecap: 'round', strokeLinejoin: 'round', viewBox: '0 0 24 24' };
    switch (name) {
      case 'home': return <svg {...props}><path d="M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1v-9.5z" /></svg>;
      case 'phone': return <svg {...props}><rect x="6" y="2" width="12" height="20" rx="2.5" /><path d="M11 18h2" /></svg>;
      case 'tablet': return <svg {...props}><rect x="4" y="2" width="16" height="20" rx="2" /><path d="M12 18h.01" /></svg>;
      case 'box': return <svg {...props}><path d="M21 8l-9-5-9 5v8l9 5 9-5V8z" /><path d="M3.27 6.96L12 12l8.73-5.04M12 22V12" /></svg>;
      case 'cart': return <svg {...props}><circle cx="9" cy="20" r="1.5" /><circle cx="17" cy="20" r="1.5" /><path d="M3 4h2l2.4 11.2a1 1 0 0 0 1 .8h9.8a1 1 0 0 0 1-.8L21 8H6" /></svg>;
      case 'return': return <svg {...props}><path d="M9 14L4 9l5-5" /><path d="M20 20v-7a4 4 0 0 0-4-4H4" /></svg>;
      case 'users': return <svg {...props}><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M23 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></svg>;
      case 'wallet': return <svg {...props}><rect x="2" y="5" width="20" height="14" rx="2" /><path d="M2 10h20" /><circle cx="16.5" cy="14.5" r="1" /></svg>;
      case 'chart': return <svg {...props}><path d="M4 20V10m6 10V4m6 16v-7m6 7v-4" /></svg>;
      case 'database': return <svg {...props}><ellipse cx="12" cy="5" rx="9" ry="3" /><path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3" /><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5" /></svg>;
      case 'settings': return <svg {...props}><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.6a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" /></svg>;
      case 'history': return <svg {...props}><path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5" /><path d="M12 7v5l3 2" /></svg>;
      case 'menu': return <svg {...props}><path d="M4 6h16M4 12h16M4 18h16" /></svg>;
      case 'x': return <svg {...props}><path d="M18 6L6 18M6 6l12 12" /></svg>;
      case 'plus': return <svg {...props}><path d="M12 5v14M5 12h14" /></svg>;
      case 'search': return <svg {...props}><circle cx="11" cy="11" r="7" /><path d="M21 21l-4.35-4.35" /></svg>;
      case 'edit': return <svg {...props}><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" /><path d="M18.5 2.5a2.12 2.12 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" /></svg>;
      case 'arrow-right': return <svg {...props}><path d="M5 12h14M13 5l7 7-7 7" /></svg>;
      default: return null;
    }
  }

  function Spinner({ className = 'w-4 h-4' }) {
    return (
      <svg className={`animate-spin ${className}`} viewBox="0 0 24 24" fill="none">
        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3.5" />
        <path className="opacity-90" fill="currentColor" d="M4 12a8 8 0 018-8v3.5a4.5 4.5 0 00-4.5 4.5H4z" />
      </svg>
    );
  }

  function LoadingBanner({ text = 'Sorgulanıyor, lütfen bekleyin...' }) {
    return (
      <div className="flex items-center justify-center gap-2.5 py-8 px-4 text-sm font-semibold text-brand-700 bg-brand-50/50 rounded-2xl border border-brand-100">
        <Spinner className="w-5 h-5 text-brand-600" />
        <span>{text}</span>
      </div>
    );
  }

  function Modal({ open, onClose, title, subtitle, children, size = 'lg', dismissible = true }) {
    if (!open) return null;
    const widthClass = size === 'xl' ? 'max-w-4xl' : size === 'md' ? 'max-w-xl' : 'max-w-2xl';
    return (
      <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-[2px] p-0 sm:p-4">
        <div
          className={`modal-select2-root bg-white w-full ${widthClass} rounded-t-2xl sm:rounded-2xl shadow-2xl border border-slate-200 max-h-[92vh] flex flex-col overflow-hidden`}
        >
          <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-slate-100 bg-slate-50/70">
            <div>
              <h3 className="text-base sm:text-lg font-bold text-slate-900">{title}</h3>
              {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
            </div>
            {dismissible && (
              <button onClick={onClose} className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 transition">
                <Icon name="x" className="w-5 h-5" />
              </button>
            )}
          </div>
          <div className="p-5 overflow-y-auto flex-1">{children}</div>
        </div>
      </div>
    );
  }

  function PeriodFilter({ value, onChange }) {
    const isCustom = typeof value === 'object' && value?.type === 'custom';
    const activeId = isCustom ? 'custom' : value;
    const now = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const todayStr = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
    const monthStartStr = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-01`;
    const startVal = isCustom ? (value.start || '') : monthStartStr;
    const endVal = isCustom ? (value.end || '') : todayStr;

    const options = [
      { id: 'daily', label: 'Günlük' },
      { id: 'weekly', label: 'Haftalık' },
      { id: 'monthly', label: 'Aylık' },
      { id: 'all', label: 'Tümü' },
      { id: 'custom', label: 'Tarih Aralığı' },
    ];

    const handleSelect = (id) => {
      if (id === 'custom') {
        onChange({ type: 'custom', start: startVal, end: endVal });
      } else {
        onChange(id);
      }
    };

    return (
      <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex flex-wrap bg-white border border-slate-200 rounded-xl p-1 shadow-xs">
          {options.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => handleSelect(opt.id)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition ${
                activeId === opt.id
                  ? 'bg-brand-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {isCustom && (
          <div className="inline-flex flex-wrap items-center gap-1.5 bg-white border border-brand-200 rounded-xl px-2.5 py-1 shadow-xs">
            <input
              type="date"
              value={value.start || ''}
              onChange={(e) => onChange({ type: 'custom', start: e.target.value, end: value.end || '' })}
              className="text-xs font-semibold text-slate-700 bg-transparent focus:outline-none py-0.5"
              title="Başlangıç Tarihi"
            />
            <span className="text-xs text-slate-400 font-bold">—</span>
            <input
              type="date"
              value={value.end || ''}
              onChange={(e) => onChange({ type: 'custom', start: value.start || '', end: e.target.value })}
              className="text-xs font-semibold text-slate-700 bg-transparent focus:outline-none py-0.5"
              title="Bitiş Tarihi"
            />
          </div>
        )}
      </div>
    );
  }

  // Reusable TL / USD / EUR / Altın manual rate & quantity input
  function CurrencyAmountInput({ label, currency, qty, rate, onChange, onRemove, hasError = false }) {
    const isTL = currency === 'TL';
    const totalTL = isTL ? Number(rate) || 0 : (Number(qty) || 0) * (Number(rate) || 0);

    const handleCurrencyChange = (newCurr) => {
      if (newCurr === 'TL') {
        onChange({ currency: 'TL', qty: 1, rate: totalTL || 0, totalTL: totalTL || 0 });
      } else {
        const defaultRate = newCurr === 'USD' ? 39.5 : newCurr === 'EUR' ? 42.0 : 3250;
        const newQty = Number(qty) > 0 && !isTL ? Number(qty) : 1;
        onChange({ currency: newCurr, qty: newQty, rate: defaultRate, totalTL: Math.round(newQty * defaultRate) });
      }
    };

    const handleQtyChange = (val) => {
      const n = parseFloat(val) || 0;
      onChange({ currency, qty: n, rate, totalTL: Math.round(n * (Number(rate) || 0)) });
    };

    const handleRateChange = (val) => {
      const n = parseFloat(val) || 0;
      const t = isTL ? n : Math.round((Number(qty) || 0) * n);
      onChange({ currency, qty: isTL ? 1 : qty, rate: n, totalTL: t });
    };

    return (
      <div className={`rounded-xl p-3 space-y-2.5 border ${hasError ? 'bg-rose-50/40 border-rose-300' : 'bg-slate-50 border-slate-200'}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="text-xs font-semibold text-slate-700">{label}</label>
          <div className="flex flex-wrap items-center gap-1.5">
            <div className="flex flex-wrap gap-1">
              {Object.keys(CURRENCY_LABELS).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => handleCurrencyChange(c)}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-lg border transition ${
                    currency === c
                      ? 'bg-brand-600 text-white border-brand-600'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {c === 'ALTIN' ? 'Altın (gr)' : c}
                </button>
              ))}
            </div>
            {onRemove && (
              <button
                type="button"
                onClick={onRemove}
                className="px-2.5 py-1 text-[11px] font-bold text-rose-600 bg-white border border-rose-200 rounded-lg hover:bg-rose-50 transition"
              >
                Kaldır
              </button>
            )}
          </div>
        </div>

        {isTL ? (
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">Tutar (TL)</label>
            <input
              type="number"
              min="0"
              value={rate || ''}
              onChange={(e) => handleRateChange(e.target.value)}
              placeholder="Örn: 45000"
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">
                {currency === 'ALTIN' ? 'Gram / Adet' : `Miktar (${currency})`}
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={qty || ''}
                onChange={(e) => handleQtyChange(e.target.value)}
                placeholder="Örn: 1000"
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Manuel Kur (₺)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={rate || ''}
                onChange={(e) => handleRateChange(e.target.value)}
                placeholder="Örn: 39.50"
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
            </div>
            <div className="flex flex-col justify-end">
              <div className="px-3 py-2 bg-brand-50 border border-brand-200 rounded-lg text-sm font-bold text-brand-800">
                = {formatTRY(totalTL)}
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  function Layout({ activePage, onNavigate, counts, children, onQuickSale, onQuickDevice, onQuickAccessorySale, authUser = null, onLogout = null }) {
    const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

    const activeNav = NAV_ITEMS.find((n) => n.id === activePage) || NAV_ITEMS[0];

    const mobilePrimary = [
      NAV_ITEMS[0], // Anasayfa
      NAV_ITEMS[1], // Telefonlar
      NAV_ITEMS[4], // Satışlar
      NAV_ITEMS[6], // Müşteriler
    ];

    const handleSelect = (id) => {
      onNavigate(id);
      setMobileDrawerOpen(false);
    };

    return (
      <div className="min-h-screen flex bg-[#f4f7fb]">
        {/* DESKTOP SIDEBAR */}
        <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-brand-900 text-white shadow-xl z-30">
          <div className="flex items-center gap-3 px-5 py-5 border-b border-white/10">
            <div className="w-10 h-10 rounded-xl bg-brand-500 flex items-center justify-center font-extrabold text-lg shadow-md">
              Mİ
            </div>
            <div>
              <div className="font-bold text-base tracking-tight leading-tight">Mavi İletişim</div>
              <div className="text-[11px] text-blue-200/80">Telefoncu Yönetim Paneli</div>
            </div>
          </div>

          <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
            {NAV_ITEMS.map((item) => {
              const active = activePage === item.id;
              const badge = counts[item.id];
              return (
                <button
                  key={item.id}
                  onClick={() => handleSelect(item.id)}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition ${
                    active
                      ? 'bg-brand-600 text-white shadow-sm'
                      : 'text-blue-100/80 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <Icon name={item.icon} className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </span>
                  {badge != null && (
                    <span className={`text-[11px] px-2 py-0.5 rounded-full font-semibold ${active ? 'bg-white/20 text-white' : 'bg-white/10 text-blue-100'}`}>
                      {badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="p-4 border-t border-white/10 space-y-2">
            <div className="bg-white/10 rounded-xl p-3 text-xs">
              <div className="font-semibold text-white truncate">{authUser?.name || 'Mavi İletişim'}</div>
              <div className="text-blue-200/80 mt-0.5 truncate">{authUser?.email || 'PC & Mobil Yönetim Paneli'}</div>
            </div>
            {onLogout && (
              <button
                type="button"
                onClick={onLogout}
                className="w-full py-2 px-3 rounded-xl bg-rose-500/20 hover:bg-rose-500/35 text-rose-100 text-xs font-bold border border-rose-400/30 transition"
              >
                Güvenli Çıkış Yap
              </button>
            )}
          </div>
        </aside>

        {/* MAIN CONTENT AREA */}
        <div className="flex-1 lg:pl-64 flex flex-col min-w-0 pb-20 lg:pb-6">
          {/* TOP HEADER */}
          <header className="sticky top-0 z-20 bg-white/95 backdrop-blur border-b border-slate-200 px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                onClick={() => setMobileDrawerOpen(true)}
                className="lg:hidden p-2 -ml-1 rounded-xl text-slate-600 hover:bg-slate-100"
                aria-label="Menü"
              >
                <Icon name="menu" className="w-5 h-5" />
              </button>
              <div className="min-w-0">
                <h1 className="text-base sm:text-lg font-bold text-slate-900 truncate">{activeNav.label}</h1>
                <p className="text-[11px] text-slate-500 hidden sm:block">Mavi İletişim • 26.12.2026</p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2">
              <button
                onClick={onQuickDevice}
                className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 text-xs font-semibold rounded-xl border border-brand-200 bg-brand-50 text-brand-700 hover:bg-brand-100 transition"
              >
                <Icon name="plus" className="w-4 h-4" />
                <span className="hidden sm:inline">Cihaz Ekle</span>
                <span className="sm:hidden">Cihaz</span>
              </button>
              <button
                onClick={onQuickSale}
                className="inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-2 text-xs font-semibold rounded-xl bg-brand-600 text-white hover:bg-brand-700 shadow-xs transition"
              >
                <Icon name="cart" className="w-4 h-4" />
                <span className="hidden sm:inline">Telefon Satışı</span>
                <span className="sm:hidden">Satış</span>
              </button>
              {onQuickAccessorySale && (
                <button
                  onClick={onQuickAccessorySale}
                  className="inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-2 text-xs font-semibold rounded-xl bg-emerald-600 text-white hover:bg-emerald-700 shadow-xs transition"
                >
                  <Icon name="box" className="w-4 h-4" />
                  <span className="hidden sm:inline">Aksesuar Satışı</span>
                  <span className="sm:hidden">Aksesuar</span>
                </button>
              )}
            </div>
          </header>

          {/* PAGE BODY */}
          <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">
            {children}
          </main>
        </div>

        {/* MOBILE DRAWER (ALL 10 MODULES) */}
        {mobileDrawerOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <div className="fixed inset-0 bg-slate-900/50" onClick={() => setMobileDrawerOpen(false)} />
            <div className="relative w-72 max-w-[82vw] bg-brand-900 text-white flex flex-col h-full shadow-2xl">
              <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-brand-500 flex items-center justify-center font-bold text-sm">Mİ</div>
                  <span className="font-bold text-sm">Mavi İletişim</span>
                </div>
                <button onClick={() => setMobileDrawerOpen(false)} className="p-1.5 rounded-lg text-blue-200 hover:bg-white/10">
                  <Icon name="x" className="w-5 h-5" />
                </button>
              </div>
              <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
                {NAV_ITEMS.map((item) => {
                  const active = activePage === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => handleSelect(item.id)}
                      className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium ${
                        active ? 'bg-brand-600 text-white' : 'text-blue-100/85 hover:bg-white/10'
                      }`}
                    >
                      <span className="flex items-center gap-3">
                        <Icon name={item.icon} className="w-4 h-4" />
                        <span>{item.label}</span>
                      </span>
                      {counts[item.id] != null && (
                        <span className="text-[11px] px-2 py-0.5 rounded-full bg-white/15">{counts[item.id]}</span>
                      )}
                    </button>
                  );
                })}
              </nav>
            </div>
          </div>
        )}

        {/* MOBILE BOTTOM NAVIGATION BAR */}
        <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-200 safe-bottom shadow-[0_-4px_16px_rgba(15,23,42,0.06)]">
          <div className="grid grid-cols-5 h-16">
            {mobilePrimary.map((item) => {
              const active = activePage === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => handleSelect(item.id)}
                  className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium ${
                    active ? 'text-brand-600 font-semibold' : 'text-slate-500'
                  }`}
                >
                  <Icon name={item.icon} className="w-5 h-5" />
                  <span>{item.short}</span>
                </button>
              );
            })}
            <button
              onClick={() => setMobileDrawerOpen(true)}
              className="flex flex-col items-center justify-center gap-1 text-[11px] font-medium text-slate-500"
            >
              <Icon name="menu" className="w-5 h-5" />
              <span>Tümü</span>
            </button>
          </div>
        </nav>
      </div>
    );
  }

  function ConfirmModal({ open, title, message, details = [], confirmText = 'Evet, Onayla', cancelText = 'Vazgeç', tone = 'brand', onConfirm, onCancel }) {
    if (!open) return null;
    const btnCls =
      tone === 'rose'
        ? 'bg-rose-600 hover:bg-rose-700 text-white'
        : tone === 'emerald'
        ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
        : 'bg-brand-600 hover:bg-brand-700 text-white';
    const badgeCls =
      tone === 'rose'
        ? 'bg-rose-100 text-rose-700'
        : tone === 'emerald'
        ? 'bg-emerald-100 text-emerald-700'
        : 'bg-brand-100 text-brand-700';

    return (
      <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-900/60 backdrop-blur-[2px] p-4">
        <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-md overflow-hidden">
          <div className="p-5 space-y-3">
            <div className="flex items-start gap-3">
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 font-extrabold text-lg ${badgeCls}`}>
                {tone === 'rose' ? '!' : '✓'}
              </div>
              <div className="min-w-0">
                <h3 className="text-base font-extrabold text-slate-900">{title || 'İşlemi Onayla'}</h3>
                {message && <p className="text-xs sm:text-sm text-slate-600 mt-1">{message}</p>}
              </div>
            </div>

            {Array.isArray(details) && details.length > 0 && (
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-1.5 text-xs">
                {details.map((row, idx) => (
                  <div key={idx} className="flex items-start justify-between gap-2">
                    <span className="text-slate-500">{row.label}:</span>
                    <span className="font-bold text-slate-900 text-right">{row.value}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onCancel}
              className="px-4 py-2 text-xs font-semibold rounded-xl border border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
            >
              {cancelText}
            </button>
            <button
              type="button"
              onClick={onConfirm}
              className={`px-5 py-2 text-xs font-bold rounded-xl shadow-xs transition ${btnCls}`}
            >
              {confirmText}
            </button>
          </div>
        </div>
      </div>
    );
  }

  function Pagination({ totalItems, page, pageSize, onPageChange, onPageSizeChange }) {
    const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
    const safePage = Math.min(Math.max(1, page), totalPages);
    const startIdx = totalItems === 0 ? 0 : (safePage - 1) * pageSize + 1;
    const endIdx = Math.min(totalItems, safePage * pageSize);

    if (totalItems === 0) return null;

    return (
      <div className="px-4 py-3 bg-slate-50/80 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-2 text-slate-600">
          <span>
            Toplam <strong>{totalItems.toLocaleString('tr-TR')}</strong> kayıttan{' '}
            <strong>{startIdx.toLocaleString('tr-TR')}–{endIdx.toLocaleString('tr-TR')}</strong> arası gösteriliyor
          </span>
          {onPageSizeChange && (
            <select
              value={pageSize}
              onChange={(e) => onPageSizeChange(Number(e.target.value))}
              className="px-2 py-1 text-xs font-semibold bg-white border border-slate-200 rounded-lg text-slate-700"
            >
              {[25, 50, 100].map((sz) => (
                <option key={sz} value={sz}>{sz} / sayfa</option>
              ))}
            </select>
          )}
        </div>

        <div className="flex items-center gap-1.5 self-end sm:self-auto">
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => onPageChange(1)}
            className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            «
          </button>
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => onPageChange(safePage - 1)}
            className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            Önceki
          </button>
          <span className="px-3 py-1.5 rounded-lg bg-brand-600 text-white font-bold">
            {safePage} / {totalPages}
          </span>
          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => onPageChange(safePage + 1)}
            className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            Sonraki
          </button>
          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => onPageChange(totalPages)}
            className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            »
          </button>
        </div>
      </div>
    );
  }

  function BarcodeScannerModal({ open, title, hint, onDetected, onClose }) {
    const [camError, setCamError] = useState('');
    const [camActive, setCamActive] = useState(false);
    const [manualCode, setManualCode] = useState('');
    const scannerRef = React.useRef(null);
    const handledRef = React.useRef(false);
    const readerId = 'mavi-barcode-reader-box';

    const playBeep = () => {
      try {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return;
        const ctx = new Ctx();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = 1046;
        gain.gain.value = 0.08;
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        setTimeout(() => { osc.stop(); ctx.close(); }, 110);
      } catch (e) {}
    };

    const stopScanner = async () => {
      const inst = scannerRef.current;
      scannerRef.current = null;
      if (inst) {
        try { await inst.stop(); } catch (e) {}
        try { inst.clear(); } catch (e) {}
      }
      setCamActive(false);
    };

    React.useEffect(() => {
      if (!open) {
        stopScanner();
        return;
      }
      handledRef.current = false;
      setCamError('');
      setManualCode('');

      if (typeof window.Html5Qrcode === 'undefined') {
        setCamError('Kamera barkod kütüphanesi yüklenemedi. Aşağıdan USB/Bluetooth el okuyucu ile okutabilirsiniz.');
        return;
      }

      const timer = setTimeout(() => {
        try {
          const qr = new window.Html5Qrcode(readerId);
          scannerRef.current = qr;
          const cfg = {
            fps: 12,
            qrbox: { width: 260, height: 130 },
            aspectRatio: 1.5,
          };
          qr.start(
            { facingMode: 'environment' },
            cfg,
            (decodedText) => {
              if (handledRef.current) return;
              const clean = String(decodedText || '').trim();
              if (!clean) return;
              handledRef.current = true;
              playBeep();
              stopScanner().finally(() => onDetected(clean));
            },
            () => {}
          )
            .then(() => setCamActive(true))
            .catch((err) => {
              const msg = String(err || '');
              if (window.location.protocol !== 'https:' && window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1') {
                setCamError('Kamera erişimi için HTTPS (SSL) bağlantısı gereklidir. USB/Bluetooth el okuyucu ile aşağıdan okutabilirsiniz.');
              } else if (msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('notallowed')) {
                setCamError('Kamera izni verilmedi. Tarayıcı adres çubuğundan kamera iznini açın veya aşağıdan el okuyucu kullanın.');
              } else {
                setCamError('Kamera başlatılamadı (cihazda kamera olmayabilir). USB/Bluetooth el okuyucu ile aşağıdan okutabilirsiniz.');
              }
            });
        } catch (e) {
          setCamError('Kamera açılamadı. USB/Bluetooth el okuyucu ile aşağıdan okutabilirsiniz.');
        }
      }, 150);

      return () => {
        clearTimeout(timer);
        stopScanner();
      };
    }, [open]);

    if (!open) return null;

    const handleManualSubmit = (e) => {
      e.preventDefault();
      const clean = manualCode.trim();
      if (!clean) return;
      playBeep();
      stopScanner().finally(() => onDetected(clean));
    };

    return (
      <div className="fixed inset-0 z-[75] flex items-center justify-center bg-slate-900/70 backdrop-blur-[2px] p-4">
        <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-md overflow-hidden">
          <div className="px-5 py-3.5 bg-brand-900 text-white flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-extrabold">{title || 'Barkod / IMEI Okut'}</h3>
              <p className="text-[11px] text-blue-200">{hint || 'Kamerayı barkoda tutun veya el okuyucu ile okutun'}</p>
            </div>
            <button
              type="button"
              onClick={() => stopScanner().finally(onClose)}
              className="px-2.5 py-1 text-xs font-bold rounded-lg bg-white/15 hover:bg-white/25"
            >
              Kapat
            </button>
          </div>

          <div className="p-4 space-y-3.5">
            {/* Kamera Alanı */}
            <div className="relative rounded-xl overflow-hidden bg-slate-950 border border-slate-200 min-h-[210px] flex items-center justify-center">
              <div id={readerId} className="w-full" />
              {!camActive && !camError && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-xs text-slate-300">
                  <Spinner className="w-6 h-6 text-white" />
                  <span>Arka kamera başlatılıyor...</span>
                </div>
              )}
            </div>

            {camError && (
              <div className="bg-amber-50 border border-amber-200 text-amber-900 text-xs font-medium px-3 py-2 rounded-xl">
                ⚠ {camError}
              </div>
            )}

            {/* USB / Bluetooth El Barkod Okuyucu Alanı */}
            <form onSubmit={handleManualSubmit} className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2">
              <label className="block text-[11px] font-bold text-slate-700">
                USB / Bluetooth El Barkod Okuyucu (veya Manuel Giriş)
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  autoFocus
                  value={manualCode}
                  onChange={(e) => setManualCode(e.target.value)}
                  placeholder="El okuyucu ile okutup Enter'a basın..."
                  className="flex-1 px-3 py-2 text-xs font-mono font-bold bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-brand-500 focus:outline-none"
                />
                <button
                  type="submit"
                  className="px-3.5 py-2 text-xs font-bold rounded-lg bg-brand-600 text-white hover:bg-brand-700"
                >
                  Aktar
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    );
  }

  function ScanButton({ onClick, title = 'Barkod / IMEI Okut', compact = false }) {
    return (
      <button
        type="button"
        onClick={onClick}
        title={title}
        className={`inline-flex items-center justify-center gap-1 rounded-xl border border-brand-200 bg-brand-50 text-brand-700 hover:bg-brand-100 font-bold transition shrink-0 ${
          compact ? 'px-2.5 py-2 text-xs' : 'px-3 py-2 text-xs'
        }`}
      >
        <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2" />
          <path strokeLinecap="round" d="M7 8v8M10 8v8M14 8v8M17 8v8" />
        </svg>
        {!compact && <span>Okut</span>}
      </button>
    );
  }

  window.App.Components = {
    NAV_ITEMS,
    Icon,
    Spinner,
    LoadingBanner,
    Modal,
    ConfirmModal,
    BarcodeScannerModal,
    ScanButton,
    Pagination,
    Select2,
    PeriodFilter,
    CurrencyAmountInput,
    Layout,
  };
})();
