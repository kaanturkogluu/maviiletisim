(function () {
  const { useState, useMemo, useEffect } = React;
  const { formatTRY, formatNumber, formatDateTimeTR, isInPeriod, SALE_METHODS } = window.App.Utils;
  const { PeriodFilter, Pagination } = window.App.Components;

  function ReportsPage({ sales, devices, accounts, expenses = [], virmans = [], returns = [], accessorySales = [], initialFilter }) {
    const [period, setPeriod] = useState(initialFilter?.period || 'monthly');

    useEffect(() => {
      if (initialFilter?.period) setPeriod(initialFilter.period);
    }, [initialFilter]);

    const periodSales = useMemo(() => sales.filter((s) => isInPeriod(s.date, period)), [sales, period]);
    const periodExpenses = useMemo(() => expenses.filter((e) => isInPeriod(e.date, period)), [expenses, period]);
    const periodVirmans = useMemo(() => virmans.filter((v) => isInPeriod(v.date, period)), [virmans, period]);
    const periodAccSales = useMemo(() => accessorySales.filter((a) => isInPeriod(a.date, period)), [accessorySales, period]);

    const deviceRevenue = periodSales.reduce((s, x) => s + x.totalAmountTL, 0);
    const deviceCost = periodSales.reduce((s, x) => s + x.purchaseCostTL, 0);
    const grossDeviceProfit = deviceRevenue - deviceCost;

    const accRevenue = periodAccSales.filter((a) => !a.isGift).reduce((s, a) => s + (Number(a.totalSaleTL) || 0), 0);
    const accCost = periodAccSales.filter((a) => !a.isGift).reduce((s, a) => s + (Number(a.totalCostTL) || 0), 0);
    const accProfit = accRevenue - accCost;
    const giftCost = periodAccSales.filter((a) => a.isGift).reduce((s, a) => s + (Number(a.totalCostTL) || 0), 0);

    const totalExpenses = periodExpenses.reduce((s, e) => s + (Number(e.amountTL) || 0), 0);
    const totalEftFees = periodVirmans.reduce((s, v) => s + (Number(v.eftFeeTL) || 0), 0);

    const revenue = deviceRevenue + accRevenue;
    const trueNetProfit = grossDeviceProfit + accProfit - totalExpenses - totalEftFees - giftCost;

    const topAccessories = useMemo(() => {
      const map = new Map();
      periodAccSales.forEach((a) => {
        if (!map.has(a.accessoryName)) {
          map.set(a.accessoryName, { name: a.accessoryName, soldQty: 0, giftQty: 0, totalQty: 0 });
        }
        const row = map.get(a.accessoryName);
        row.totalQty += Number(a.qty) || 0;
        if (a.isGift) row.giftQty += Number(a.qty) || 0;
        else row.soldQty += Number(a.qty) || 0;
      });
      return Array.from(map.values()).sort((a, b) => b.totalQty - a.totalQty).slice(0, 6);
    }, [periodAccSales]);

    const maxAccQty = Math.max(...topAccessories.map((x) => x.totalQty), 1);

    const methodStats = useMemo(() => {
      return SALE_METHODS.map((m) => {
        const list = periodSales.filter((s) => s.method === m.id);
        const total = list.reduce((sum, s) => sum + s.totalAmountTL, 0);
        return { ...m, count: list.length, total };
      });
    }, [periodSales]);

    const maxMethodTotal = Math.max(...methodStats.map((m) => m.total), 1);

    const inStockPhonesVal = devices.filter((d) => d.category === 'telefon' && d.status === 'Stokta').reduce((s, d) => s + d.purchasePriceTL, 0);
    const inStockTabletsVal = devices.filter((d) => d.category === 'tablet' && d.status === 'Stokta').reduce((s, d) => s + d.purchasePriceTL, 0);

    return (
      <div className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Kazanç & Finansal Raporlar</h2>
            <p className="text-xs text-slate-500">Günlük, haftalık ve aylık kâr/zarar, satış yöntemi dağılımı ve stok değerleme</p>
          </div>
          <PeriodFilter value={period} onChange={setPeriod} />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-5">
            <div className="text-xs text-slate-500 font-semibold">Toplam Ciro (Cihaz + Aksesuar)</div>
            <div className="text-2xl font-extrabold text-slate-900 mt-1">{formatTRY(revenue)}</div>
            <div className="text-xs text-slate-500 mt-1">{periodSales.length} cihaz • {periodAccSales.filter((a) => !a.isGift).length} aksesuar satışı</div>
          </div>
          <div className="bg-white rounded-2xl border border-rose-200 bg-rose-50/30 p-5">
            <div className="text-xs text-rose-700 font-semibold">Giderler + EFT + Hediyeler</div>
            <div className="text-2xl font-extrabold text-rose-700 mt-1">-{formatTRY(totalExpenses + totalEftFees + giftCost)}</div>
            <div className="text-[11px] text-rose-700 mt-1">
              Gider: {formatTRY(totalExpenses)} • EFT: {formatNumber(totalEftFees, 2)} ₺ • Hediye: {formatTRY(giftCost)}
            </div>
          </div>
          <div className={`bg-white rounded-2xl border p-5 ${trueNetProfit >= 0 ? 'border-emerald-200 bg-emerald-50/40' : 'border-rose-200 bg-rose-50/40'}`}>
            <div className={`text-xs font-semibold ${trueNetProfit >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>Gerçek Net Kâr</div>
            <div className={`text-2xl font-extrabold mt-1 ${trueNetProfit >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
              {trueNetProfit >= 0 ? '+' : ''}{formatTRY(trueNetProfit)}
            </div>
            <div className="text-[11px] text-slate-600 mt-1">Brüt Kâr: {formatTRY(grossDeviceProfit + accProfit)}</div>
          </div>
          <div className="bg-white rounded-2xl border border-brand-200 bg-brand-50/40 p-5">
            <div className="text-xs text-brand-700 font-semibold">Güncel Stok Maliyeti</div>
            <div className="text-2xl font-extrabold text-brand-800 mt-1">{formatTRY(inStockPhonesVal + inStockTabletsVal)}</div>
            <div className="text-xs text-slate-500 mt-1">Telefon + Tablet</div>
          </div>
        </div>

        {/* EN ÇOK GİDEN AKSESUARLAR & HEDİYE DAĞILIMI */}
        {topAccessories.length > 0 && (
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3">
            <h3 className="text-sm font-bold text-slate-900">En Çok Giden Aksesuarlar (Satış vs Hediye)</h3>
            <div className="space-y-2.5">
              {topAccessories.map((a) => (
                <div key={a.name} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-800">{a.name}</span>
                    <span className="font-bold text-slate-700">
                      <span className="text-emerald-700">{a.soldQty} satış</span> • <span className="text-purple-700">{a.giftQty} hediye</span> (Toplam {a.totalQty})
                    </span>
                  </div>
                  <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden flex">
                    <div className="h-full bg-emerald-500" style={{ width: `${(a.soldQty / maxAccQty) * 100}%` }} />
                    <div className="h-full bg-purple-500" style={{ width: `${(a.giftQty / maxAccQty) * 100}%` }} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* SALE METHOD DISTRIBUTION */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3">
          <h3 className="text-sm font-bold text-slate-900">Satış Yöntemlerine Göre Dağılım</h3>
          <div className="space-y-3">
            {methodStats.map((m) => (
              <div key={m.id} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-700">{m.label} ({m.count} adet)</span>
                  <span className="font-bold text-slate-900">{formatTRY(m.total)}</span>
                </div>
                <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                  <div className="h-full bg-brand-600 rounded-full transition-all" style={{ width: `${Math.max((m.total / maxMethodTotal) * 100, m.total > 0 ? 4 : 0)}%` }} />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* ACCOUNT SUMMARY */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
          <h3 className="text-sm font-bold text-slate-900 mb-3">Kasa & Banka Hesapları Özeti</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {accounts.filter((a) => !a.deletedAt).map((a) => (
              <div key={a.id} className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-xs text-slate-500">{a.bankName}</div>
                <div className="font-bold text-slate-900 text-sm">{a.name}</div>
                <div className="text-lg font-extrabold text-brand-700 mt-1">{formatTRY(a.balance)}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  function SettingsPage({ onExportBackup, onImportBackup, onResetAllData, securityPin = '1234', onChangeSecurityPin, backupEmail = '', onChangeBackupEmail }) {
    const [shopName, setShopName] = useState('Mavi İletişim');
    const [phone, setPhone] = useState('0532 000 00 00');
    const [address, setAddress] = useState('Merkez Şube — İstanbul');
    const [pinVal, setPinVal] = useState(securityPin);
    const [backupMailVal, setBackupMailVal] = useState(backupEmail);
    const [backupSending, setBackupSending] = useState(false);
    const [backupMailMsg, setBackupMailMsg] = useState(null);

    useEffect(() => { setBackupMailVal(backupEmail || ''); }, [backupEmail]);

    const handleSendTestBackupMail = async () => {
      if (!backupMailVal.trim()) {
        setBackupMailMsg({ ok: false, text: 'Lütfen önce geçerli bir e-posta adresi yazın.' });
        return;
      }
      setBackupSending(true);
      setBackupMailMsg(null);
      try {
        const csrf = document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || '';
        const res = await fetch('/api/backup/send-mail', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'X-CSRF-TOKEN': csrf },
          body: JSON.stringify({ email: backupMailVal.trim() }),
        });
        const data = await res.json();
        if (onChangeBackupEmail && backupMailVal.trim() !== backupEmail) {
          onChangeBackupEmail(backupMailVal.trim());
        }
        setBackupMailMsg({ ok: res.ok && data.ok, text: data.message || (res.ok ? 'Yedek maili gönderildi.' : 'Gönderilemedi.') });
      } catch (err) {
        setBackupMailMsg({ ok: false, text: 'Sunucu bağlantı hatası.' });
      }
      setBackupSending(false);
    };
    const [saved, setSaved] = useState(false);
    const [confirmReset, setConfirmReset] = useState(false);
    const [importStatus, setImportStatus] = useState(null);
    const fileInputRef = React.useRef(null);
    const [pwdForm, setPwdForm] = useState({ current: '', next: '', confirm: '' });
    const [pwdMsg, setPwdMsg] = useState(null);
    const [pwdSaving, setPwdSaving] = useState(false);

    const handlePasswordChange = async (e) => {
      e.preventDefault();
      if (pwdForm.next.length < 6) {
        setPwdMsg({ ok: false, text: 'Yeni şifre en az 6 karakter olmalıdır.' });
        return;
      }
      if (pwdForm.next !== pwdForm.confirm) {
        setPwdMsg({ ok: false, text: 'Yeni şifre ve tekrarı eşleşmiyor.' });
        return;
      }
      setPwdSaving(true);
      setPwdMsg(null);
      try {
        const csrf = document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || '';
        const res = await fetch('/api/auth/change-password', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'X-CSRF-TOKEN': csrf },
          body: JSON.stringify({ current_password: pwdForm.current, new_password: pwdForm.next }),
        });
        const data = await res.json();
        if (!res.ok) {
          setPwdMsg({ ok: false, text: data.message || 'Şifre değiştirilemedi.' });
        } else {
          setPwdMsg({ ok: true, text: data.message || 'Giriş şifresi güncellendi.' });
          setPwdForm({ current: '', next: '', confirm: '' });
        }
      } catch (err) {
        setPwdMsg({ ok: false, text: 'Sunucu bağlantı hatası.' });
      }
      setPwdSaving(false);
    };

    const handleFileUpload = (e) => {
      const file = e.target.files?.[0];
      if (!file || !onImportBackup) return;
      const reader = new FileReader();
      reader.onload = (ev) => {
        try {
          const parsed = JSON.parse(ev.target.result);
          const res = onImportBackup(parsed);
          setImportStatus(res);
        } catch (err) {
          setImportStatus({ ok: false, message: 'Geçersiz JSON dosyası: ' + err.message });
        }
      };
      reader.readAsText(file, 'UTF-8');
      e.target.value = '';
    };

    const handleSave = (e) => {
      e.preventDefault();
      if (onChangeSecurityPin && pinVal.trim() && pinVal.trim() !== securityPin) {
        onChangeSecurityPin(pinVal.trim());
      }
      if (onChangeBackupEmail && backupMailVal.trim() !== (backupEmail || '')) {
        onChangeBackupEmail(backupMailVal.trim());
      }
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
    };

    return (
      <div className="max-w-3xl space-y-5">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
          <h2 className="text-base font-bold text-slate-900 mb-4">İşletme & Sistem Ayarları</h2>
          <form onSubmit={handleSave} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">İşletme Adı</label>
                <input value={shopName} onChange={(e) => setShopName(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Telefon</label>
                <input value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl" />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Adres</label>
                <input value={address} onChange={(e) => setAddress(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Kart Düzenleme / Silme Güvenlik Şifresi</label>
                <input
                  type="text"
                  value={pinVal}
                  onChange={(e) => setPinVal(e.target.value)}
                  placeholder="Örn: 1234"
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-xl"
                />
              </div>
            </div>

            <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 text-xs text-brand-900 space-y-1">
              <div className="font-bold">Aktif Sistem Kuralları</div>
              <div>• <strong>Stok Kodu Kuralı:</strong> IMEI son 4 hane → çakışmada son 5 hane → çakışmada son 6 hane (otomatik).</div>
              <div>• <strong>Cari Kuralı:</strong> Tüm alış ve satış işlemleri kayıtlı müşteriler üzerinden yürür.</div>
              <div>• <strong>Döviz & Altın:</strong> TL, USD, EUR ve Altın (gr) için manuel kur ve manuel adet girişi aktiftir.</div>
            </div>

            {importStatus && (
              <div className={`rounded-xl p-3 text-xs font-semibold border ${importStatus.ok ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-rose-50 border-rose-200 text-rose-700'}`}>
                {importStatus.ok ? '✓ ' : '⚠ '}{importStatus.message}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" onClick={onExportBackup} className="px-4 py-2 text-xs font-semibold rounded-xl border border-brand-200 text-brand-700 bg-brand-50 hover:bg-brand-100">
                  JSON Yedek İndir
                </button>
                {onImportBackup && (
                  <>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".json,application/json"
                      onChange={handleFileUpload}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="px-4 py-2 text-xs font-bold rounded-xl border border-emerald-300 text-emerald-800 bg-emerald-50 hover:bg-emerald-100"
                    >
                      JSON Yedek Yükle (İçe Aktar)
                    </button>
                  </>
                )}
                {onResetAllData && (
                  <button
                    type="button"
                    onClick={async () => {
                      if (window.App.confirm) {
                        const ok = await window.App.confirm({
                          title: 'Tüm Verileri Sıfırla',
                          message: 'Sistemdeki tüm cihazlar, müşteriler, satışlar, kartlar ve loglar kalıcı olarak silinecek!',
                          confirmText: 'Evet, Tümünü Sıfırla',
                          tone: 'rose',
                        });
                        if (ok) onResetAllData();
                      } else {
                        onResetAllData();
                      }
                    }}
                    className="px-4 py-2 text-xs font-semibold rounded-xl border border-rose-200 text-rose-700 bg-rose-50 hover:bg-rose-100"
                  >
                    Tüm Verileri Sıfırla
                  </button>
                )}
              </div>
              <button type="submit" className="px-5 py-2 text-xs font-bold rounded-xl bg-brand-600 text-white hover:bg-brand-700">
                {saved ? 'Kaydedildi ✓' : 'Ayarları Kaydet'}
              </button>
            </div>
          </form>
        </div>

        {/* GÜNLÜK OTOMATİK JSON YEDEK MAİLİ (SAAT 20:00 CRON) */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">Günlük Otomatik JSON Yedek Maili (Her Gün 20:00)</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Sistem her gün saat <strong>20:00</strong>'de (Türkiye saati) MySQL veritabanının tam JSON yedeğini oluşturup aşağıdaki e-posta adresine otomatik gönderir ve son 30 günü sunucuda saklar.
            </p>
          </div>
          {backupMailMsg && (
            <div className={`rounded-xl p-3 text-xs font-semibold border ${backupMailMsg.ok ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-rose-50 border-rose-200 text-rose-700'}`}>
              {backupMailMsg.ok ? '✓ ' : '⚠ '}{backupMailMsg.text}
            </div>
          )}
          <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-end">
            <div className="flex-1">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Yedek Gönderilecek E-posta Adresi</label>
              <input
                type="email"
                value={backupMailVal}
                onChange={(e) => setBackupMailVal(e.target.value)}
                placeholder="ornek@maviiletisim.com"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
              />
            </div>
            <button
              type="button"
              onClick={() => onChangeBackupEmail && onChangeBackupEmail(backupMailVal.trim())}
              className="px-4 py-2 text-xs font-bold rounded-xl border border-brand-200 bg-brand-50 text-brand-800 hover:bg-brand-100"
            >
              Adresi Kaydet
            </button>
            <button
              type="button"
              disabled={backupSending}
              onClick={handleSendTestBackupMail}
              className="px-4 py-2 text-xs font-bold rounded-xl bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-60"
            >
              {backupSending ? 'Gönderiliyor...' : 'Şimdi Test Yedeği Gönder'}
            </button>
          </div>
        </div>

        {/* PANEL GİRİŞ ŞİFRESİ DEĞİŞTİRME */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
          <h2 className="text-base font-bold text-slate-900 mb-1">Panel Giriş Şifresini Değiştir</h2>
          <p className="text-xs text-slate-500 mb-4">Yönetici giriş şifreniz Bcrypt ile şifrelenerek MySQL veritabanında saklanır.</p>
          {pwdMsg && (
            <div className={`mb-3 rounded-xl p-3 text-xs font-semibold border ${pwdMsg.ok ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-rose-50 border-rose-200 text-rose-700'}`}>
              {pwdMsg.ok ? '✓ ' : '⚠ '}{pwdMsg.text}
            </div>
          )}
          <form onSubmit={handlePasswordChange} className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Mevcut Şifre *</label>
              <input
                type="password"
                required
                value={pwdForm.current}
                onChange={(e) => setPwdForm({ ...pwdForm, current: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Yeni Şifre (min 6) *</label>
              <input
                type="password"
                required
                minLength="6"
                value={pwdForm.next}
                onChange={(e) => setPwdForm({ ...pwdForm, next: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Yeni Şifre Tekrar *</label>
              <input
                type="password"
                required
                minLength="6"
                value={pwdForm.confirm}
                onChange={(e) => setPwdForm({ ...pwdForm, confirm: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
              />
            </div>
            <div className="sm:col-span-3 flex justify-end">
              <button
                type="submit"
                disabled={pwdSaving}
                className="px-5 py-2 text-xs font-bold rounded-xl bg-brand-700 text-white hover:bg-brand-800 disabled:opacity-60"
              >
                {pwdSaving ? 'Güncelleniyor...' : 'Giriş Şifresini Güncelle'}
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  function LogsPage({ logs }) {
    const [period, setPeriod] = useState('all');
    const [moduleFilter, setModuleFilter] = useState('all');
    const [search, setSearch] = useState('');
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(25);

    useEffect(() => { setPage(1); }, [period, moduleFilter, search]);

    const modules = ['all', ...Array.from(new Set(logs.map((l) => l.module)))];
    const filtered = logs.filter((l) => {
      if (!isInPeriod(l.date, period)) return false;
      if (moduleFilter !== 'all' && l.module !== moduleFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        const changeText = (l.changes || []).map((c) => `${c.field} ${c.from} ${c.to}`).join(' ');
        if (!`${l.module} ${l.action} ${l.detail} ${l.user} ${l.summary || ''} ${changeText}`.toLowerCase().includes(q)) {
          return false;
        }
      }
      return true;
    });

    const getActionBadgeStyle = (l) => {
      const a = (l.action || '').toLowerCase();
      if (a.includes('satış') || a.includes('satıldı')) return 'bg-brand-100 text-brand-800 border-brand-200';
      if (a.includes('düzenle') || a.includes('güncelle')) return 'bg-sky-100 text-sky-800 border-sky-200';
      if (a.includes('iade') || a.includes('geri al') || a.includes('gider') || a.includes('borç')) return 'bg-rose-100 text-rose-800 border-rose-200';
      if (a.includes('virman')) return 'bg-purple-100 text-purple-800 border-purple-200';
      return 'bg-emerald-100 text-emerald-800 border-emerald-200';
    };

    return (
      <div className="space-y-4">
        {/* TOP FILTER & SEARCH BAR */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <PeriodFilter value={period} onChange={setPeriod} />
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={moduleFilter}
                onChange={(e) => setModuleFilter(e.target.value)}
                className="px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl"
              >
                {modules.map((m) => <option key={m} value={m}>{m === 'all' ? 'Tüm Modüller' : m}</option>)}
              </select>
              <span className="px-3 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold">
                {filtered.length} Kayıt
              </span>
            </div>
          </div>

          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="İşlem geçmişinde cihaz, stok kodu, müşteri, tutar veya açıklama ara..."
            className="w-full px-3.5 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-500 focus:bg-white"
          />
        </div>

        {/* DETAILED AUDIT LOG TIMELINE */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs divide-y divide-slate-100 overflow-hidden">
          {filtered.slice((page - 1) * pageSize, page * pageSize).map((l) => (
            <div key={l.id} className="p-4 sm:px-5 hover:bg-slate-50/70 transition space-y-2">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded-md text-[11px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                      {l.module}
                    </span>
                    <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${getActionBadgeStyle(l)}`}>
                      {l.action}
                    </span>
                    {l.summary && (
                      <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md">
                        {l.summary}
                      </span>
                    )}
                  </div>
                  <div className="text-xs sm:text-sm text-slate-800 font-medium leading-relaxed">{l.detail}</div>
                </div>
                <div className="text-left sm:text-right text-[11px] text-slate-500 shrink-0">
                  <div className="font-mono font-semibold text-slate-700">{formatDateTimeTR(l.date)}</div>
                  <div>{l.user}</div>
                </div>
              </div>

              {/* ESKİ DEĞER → YENİ DEĞER FARK TABLOSU (DÜZENLEME İŞLEMLERİNDE) */}
              {Array.isArray(l.changes) && l.changes.length > 0 && (
                <div className="bg-sky-50/60 border border-sky-200 rounded-xl p-2.5 flex flex-wrap gap-2 text-[11px]">
                  {l.changes.map((ch, idx) => (
                    <span key={idx} className="inline-flex items-center gap-1.5 bg-white border border-sky-200 px-2.5 py-1 rounded-lg">
                      <strong className="text-slate-700">{ch.field}:</strong>
                      <span className="text-rose-600 line-through">{ch.from}</span>
                      <span className="text-slate-400">→</span>
                      <span className="text-emerald-700 font-bold">{ch.to}</span>
                    </span>
                  ))}
                </div>
              )}
            </div>
          ))}
          {filtered.length === 0 && (
            <div className="p-10 text-center text-sm text-slate-400">Seçili filtrede işlem geçmişi bulunamadı.</div>
          )}
          <Pagination
            totalItems={filtered.length}
            page={page}
            pageSize={pageSize}
            onPageChange={setPage}
            onPageSizeChange={(sz) => { setPageSize(sz); setPage(1); }}
          />
        </div>
      </div>
    );
  }

  window.App.Pages = window.App.Pages || {};
  window.App.Pages.ReportsPage = ReportsPage;
  window.App.Pages.SettingsPage = SettingsPage;
  window.App.Pages.LogsPage = LogsPage;
})();
