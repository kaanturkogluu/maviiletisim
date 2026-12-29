(function () {
  const { useState } = React;
  const { formatTRY, formatDateTimeTR, formatCurrencyDetail, isInPeriod, getPeriodLabel, getSaleMethodLabel, getDaysUntilDueDay } = window.App.Utils;
  const { Icon, PeriodFilter, Modal } = window.App.Components;

  function EyeIcon({ open, className = 'w-4 h-4' }) {
    if (open) {
      return (
        <svg className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
          <path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7-11-7-11-7z" />
          <circle cx="12" cy="12" r="3" />
        </svg>
      );
    }
    return (
      <svg className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
        <path d="M17.94 17.94A10.94 10.94 0 0 1 12 19c-7 0-11-7-11-7a21.77 21.77 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 7 11 7a21.8 21.8 0 0 1-2.16 3.19" />
        <path d="M14.12 14.12a3 3 0 1 1-4.24-4.24" />
        <line x1="1" y1="1" x2="23" y2="23" />
      </svg>
    );
  }

  function Dashboard({ devices, accessories, accessorySales = [], sales, returns, accounts, customers, onNavigateWithFilter }) {
    const [period, setPeriod] = useState('monthly');
    const [selectedSale, setSelectedSale] = useState(null);
    const [criticalModalOpen, setCriticalModalOpen] = useState(false);
    const [showBalances, setShowBalances] = useState(false); // Default censored (***)
    const [visibleCardIds, setVisibleCardIds] = useState({}); // Per-card eye toggle

    const isCardVisible = (id) => showBalances || !!visibleCardIds[id];

    const toggleSingleCard = (e, id) => {
      e.stopPropagation();
      if (showBalances) {
        // If global reveal is on, switch to per-card mode hiding this one
        const next = {};
        accounts.forEach((a) => { next[a.id] = a.id !== id; });
        setShowBalances(false);
        setVisibleCardIds(next);
      } else {
        setVisibleCardIds((prev) => ({ ...prev, [id]: !prev[id] }));
      }
    };

    const toggleAllBalances = () => {
      const next = !showBalances;
      setShowBalances(next);
      setVisibleCardIds({});
    };

    const inStockPhones = devices.filter((d) => d.category === 'telefon' && d.status === 'Stokta');
    const inStockTablets = devices.filter((d) => d.category === 'tablet' && d.status === 'Stokta');
    const lowStockAcc = accessories.filter((a) => a.stock <= a.minStock);

    const periodSales = sales.filter((s) => isInPeriod(s.date, period));
    const periodAccSales = (accessorySales || []).filter((a) => !a.isGift && isInPeriod(a.date, period));
    const totalRevenue =
      periodSales.reduce((sum, s) => sum + (Number(s.totalAmountTL) || 0), 0) +
      periodAccSales.reduce((sum, a) => sum + (Number(a.totalSaleTL) || 0), 0);
    const totalProfit =
      periodSales.reduce((sum, s) => sum + ((Number(s.totalAmountTL) || 0) - (Number(s.purchaseCostTL) || 0)), 0) +
      periodAccSales.reduce((sum, a) => sum + ((Number(a.totalSaleTL) || 0) - (Number(a.totalCostTL) || 0)), 0);

    const merkezKasa = accounts.find((a) => a.type === 'merkez_kasa') || accounts[0];
    const totalBanks = accounts.filter((a) => a.type !== 'merkez_kasa').reduce((s, a) => s + a.balance, 0);

    const phonesValue = inStockPhones.reduce((s, d) => s + d.purchasePriceTL, 0);
    const tabletsValue = inStockTablets.reduce((s, d) => s + d.purchasePriceTL, 0);

    const kpiCards = [
      {
        title: 'Stoktaki Telefonlar',
        value: `${inStockPhones.length} Adet`,
        sub: `Toplam Alış: ${formatTRY(phonesValue)}`,
        accent: 'border-l-4 border-l-brand-600',
        badge: 'Telefonlara Git →',
        onClick: () => onNavigateWithFilter('phones', { status: 'Stokta' }),
      },
      {
        title: 'Stoktaki Tabletler',
        value: `${inStockTablets.length} Adet`,
        sub: `Toplam Alış: ${formatTRY(tabletsValue)}`,
        accent: 'border-l-4 border-l-indigo-600',
        badge: 'Tabletlere Git →',
        onClick: () => onNavigateWithFilter('tablets', { status: 'Stokta' }),
      },
      {
        title: `Satış Cirosu (${getPeriodLabel(period)})`,
        value: formatTRY(totalRevenue),
        sub: `${periodSales.length} cihaz • ${periodAccSales.length} aksesuar satışı`,
        accent: 'border-l-4 border-l-emerald-600',
        badge: 'Satışlara Git →',
        onClick: () => onNavigateWithFilter('sales', { period }),
      },
      {
        title: `Net Kazanç / Kâr (${getPeriodLabel(period)})`,
        value: formatTRY(totalProfit),
        sub: totalRevenue > 0 ? `Kâr Marjı: %${Math.round((totalProfit / totalRevenue) * 100)}` : 'Henüz satış yok',
        accent: 'border-l-4 border-l-teal-600',
        badge: 'Raporlara Git →',
        onClick: () => onNavigateWithFilter('reports', { period }),
      },
      {
        title: 'Merkez Kasa (Nakit)',
        value: showBalances ? formatTRY(merkezKasa ? merkezKasa.balance : 0) : '*** ₺',
        sub: showBalances ? `Banka & POS Toplam: ${formatTRY(totalBanks)}` : 'Banka & POS Toplam: *** ₺',
        accent: 'border-l-4 border-l-sky-600',
        badge: 'Kasa & Virman →',
        onClick: () => onNavigateWithFilter('cari', { tab: 'cards' }),
      },
      {
        title: 'Geri Alınan Cihazlar',
        value: `${returns.length} Cihaz`,
        sub: 'Tıklayarak geri alım listesine git',
        accent: 'border-l-4 border-l-rose-500',
        badge: 'Geri Alımları Gör →',
        onClick: () => onNavigateWithFilter('returns', {}),
      },
      {
        title: 'Kritik Stok (Aksesuar)',
        value: `${lowStockAcc.length} Ürün`,
        sub: lowStockAcc.length > 0
          ? `${lowStockAcc.filter((a) => a.stock === 0).length} tükendi • Detay için tıklayın`
          : 'Tüm aksesuar stokları yeterli',
        accent: lowStockAcc.length > 0 ? 'border-l-4 border-l-amber-500 bg-amber-50/40' : 'border-l-4 border-l-emerald-500',
        badge: 'Kritik Stokları Gör →',
        onClick: () => setCriticalModalOpen(true),
      },
    ];

    const customerMap = React.useMemo(() => new Map(customers.map((c) => [c.id, c])), [customers]);
    const deviceMap = React.useMemo(() => new Map(devices.map((d) => [d.id, d])), [devices]);
    const getCustomerName = (id) => (customerMap.get(id) || { name: '-' }).name;
    const getDevice = (id) => deviceMap.get(id);
    const recentPeriodSales = React.useMemo(() => periodSales.slice(0, 25), [periodSales]);

    const dueNotifications = accounts
      .filter((a) => !a.deletedAt && a.type === 'kredi_karti' && a.dueDay)
      .map((a) => ({ account: a, due: getDaysUntilDueDay(a.dueDay) }))
      .filter((x) => x.due && (x.due.daysLeft <= 7 || x.account.balance < 0));

    return (
      <div className="space-y-6">
        {/* KREDİ KARTI EKSTRE / SON ÖDEME BİLDİRİM ŞERİDİ */}
        {dueNotifications.length > 0 && (
          <div className="bg-amber-50 border border-amber-300 rounded-2xl p-4 space-y-2 shadow-xs">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-extrabold uppercase text-amber-900 flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-pulse" />
                <span>Kredi Kartı Ekstre & Son Ödeme Hatırlatıcısı ({dueNotifications.length})</span>
              </div>
              <button
                onClick={() => onNavigateWithFilter('cari', { tab: 'cards' })}
                className="text-xs font-bold text-amber-900 hover:underline"
              >
                Kartlara Git →
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {dueNotifications.map(({ account, due }) => {
                const isUrgent = due.daysLeft <= 5 && account.balance < 0;
                return (
                  <div
                    key={account.id}
                    onClick={() => onNavigateWithFilter('cari', { tab: 'cards' })}
                    className={`cursor-pointer rounded-xl px-3.5 py-2.5 border flex items-center justify-between gap-2 text-xs transition ${
                      isUrgent ? 'bg-rose-50 border-rose-300 text-rose-900' : 'bg-white border-amber-200 text-slate-800'
                    }`}
                  >
                    <div>
                      <div className="font-bold">{account.name} <span className="font-normal text-slate-500">({account.bankName})</span></div>
                      <div className="text-[11px] opacity-80">
                        Son Ödeme: <strong>{due.targetDateStr}</strong> ({due.daysLeft === 0 ? 'BUGÜN!' : `${due.daysLeft} gün kaldı`})
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className={`font-extrabold text-sm ${account.balance < 0 ? 'text-rose-700' : 'text-emerald-700'}`}>
                        {account.balance < 0 ? formatTRY(account.balance) : 'Borç Yok'}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TOP FILTER BAR */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Genel Bakış & Kazanç Özeti</h2>
            <p className="text-xs text-slate-500">Kartlara tıklayarak ilgili modüle hazır filtreyle gidebilirsiniz.</p>
          </div>
          <PeriodFilter value={period} onChange={setPeriod} />
        </div>

        {/* CLICKABLE KPI CARDS */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {kpiCards.map((card, i) => (
            <button
              key={i}
              type="button"
              onClick={card.onClick}
              className={`text-left bg-white rounded-2xl p-5 border border-slate-200 ${card.accent} shadow-xs hover:shadow-md hover:border-brand-300 hover:-translate-y-0.5 transition group`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide">{card.title}</span>
                <span className="text-[11px] font-semibold text-brand-600 group-hover:underline">{card.badge}</span>
              </div>
              <div className="text-2xl font-extrabold text-slate-900 mt-2">{card.value}</div>
              <div className="text-xs text-slate-500 mt-1.5">{card.sub}</div>
            </button>
          ))}
        </div>

        {/* KASA & BANKA KARTLARI ÖZET ŞERİDİ */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Merkez Kasa & Banka / POS Kartları</h3>
              <p className="text-xs text-slate-500">Kartlar arası virman ve ay sonu karşılaştırma için tıklayın</p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={toggleAllBalances}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 hover:text-brand-700 bg-slate-100 hover:bg-brand-50 border border-slate-200 px-3 py-1.5 rounded-lg transition"
                title={showBalances ? 'Bakiyeleri Gizle' : 'Bakiyeleri Göster'}
              >
                <EyeIcon open={showBalances} className="w-4 h-4" />
                <span>{showBalances ? 'Gizle' : 'Bakiyeleri Göster'}</span>
              </button>
              <button
                onClick={() => onNavigateWithFilter('cari', { tab: 'virman' })}
                className="text-xs font-semibold text-brand-600 hover:text-brand-700 bg-brand-50 px-3 py-1.5 rounded-lg"
              >
                Virman Yap →
              </button>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {accounts.map((acc) => {
              const visible = isCardVisible(acc.id);
              return (
                <div
                  key={acc.id}
                  onClick={() => onNavigateWithFilter('cari', { tab: 'cards' })}
                  className={`cursor-pointer text-left rounded-xl p-4 text-white bg-gradient-to-br ${acc.color} shadow-sm hover:opacity-95 transition`}
                >
                  <div className="flex items-center justify-between text-[11px] opacity-85">
                    <span>{acc.bankName}</span>
                    <span>{acc.cardNumber}</span>
                  </div>
                  <div className="font-bold text-sm mt-1 truncate">{acc.name}</div>
                  <div className="flex items-center justify-between gap-2 mt-2">
                    <div className="text-xl font-extrabold tracking-wide">
                      {visible ? formatTRY(acc.balance) : '*** ₺'}
                    </div>
                    <button
                      type="button"
                      onClick={(e) => toggleSingleCard(e, acc.id)}
                      className="p-1.5 rounded-lg bg-white/15 hover:bg-white/25 transition shrink-0"
                      title={visible ? 'Bakiyeyi Gizle' : 'Bakiyeyi Göster'}
                    >
                      <EyeIcon open={visible} className="w-4 h-4 text-white" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* SON SATIŞLAR (KİMDEN ALINDI / KAÇA ALINDI / NASIL ALINDI) */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Son Satışlar & Alış Kaynak Detayı</h3>
              <p className="text-xs text-slate-500">
                Satıra <strong>çift tıklayarak</strong> (mobilde dokunarak) kimden, kaça ve nasıl alındığını detaylı görün.
              </p>
            </div>
            <button
              onClick={() => onNavigateWithFilter('sales', {})}
              className="text-xs font-semibold text-brand-600 hover:underline self-start sm:self-auto"
            >
              Tüm Satışları Gör →
            </button>
          </div>

          {/* Desktop Table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-slate-500 text-xs uppercase">
                <tr>
                  <th className="px-4 py-3 font-semibold">Tarih</th>
                  <th className="px-4 py-3 font-semibold">Cihaz (Stok)</th>
                  <th className="px-4 py-3 font-semibold">Kimden / Kaça / Nasıl Alındı</th>
                  <th className="px-4 py-3 font-semibold">Müşteri (Alan)</th>
                  <th className="px-4 py-3 font-semibold">Satış Yöntemi</th>
                  <th className="px-4 py-3 font-semibold text-right">Satış Tutarı</th>
                  <th className="px-4 py-3 font-semibold text-right">Kâr</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recentPeriodSales.map((s) => {
                  const dev = getDevice(s.deviceId);
                  const profit = s.totalAmountTL - s.purchaseCostTL;
                  return (
                    <tr
                      key={s.id}
                      onDoubleClick={() => setSelectedSale({ sale: s, device: dev })}
                      className="clickable-row"
                      title="Detay için çift tıklayın"
                    >
                      <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">{formatDateTimeTR(s.date)}</td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-900">{dev ? `${dev.brand} ${dev.model}` : 'Cihaz'}</div>
                        <div className="text-xs text-slate-500">Stok: {dev?.stockCode || '-'} • {dev ? `${dev.region} / ${dev.invoiceType}` : '-'}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="text-xs font-medium text-slate-800">{dev ? getCustomerName(dev.purchasedFromId) : '-'}</div>
                        <div className="text-[11px] text-slate-500">
                          {dev ? formatCurrencyDetail(dev.purchaseCurrency, dev.purchaseQty, dev.purchaseRate, dev.purchasePriceTL) : formatTRY(s.purchaseCostTL)}
                        </div>
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-800">{getCustomerName(s.customerId)}</td>
                      <td className="px-4 py-3">
                        <span className="inline-flex px-2.5 py-1 rounded-full text-xs font-semibold bg-brand-50 text-brand-700 border border-brand-200">
                          {getSaleMethodLabel(s.method)}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-bold text-slate-900">{formatTRY(s.totalAmountTL)}</td>
                      <td className="px-4 py-3 text-right font-bold text-emerald-600">+{formatTRY(profit)}</td>
                    </tr>
                  );
                })}
                {periodSales.length === 0 && (
                  <tr>
                    <td colSpan="7" className="px-4 py-8 text-center text-sm text-slate-400">
                      Seçili dönem için satış kaydı bulunamadı.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Mobile Cards */}
          <div className="md:hidden divide-y divide-slate-100">
            {recentPeriodSales.map((s) => {
              const dev = getDevice(s.deviceId);
              const profit = s.totalAmountTL - s.purchaseCostTL;
              return (
                <div
                  key={s.id}
                  onClick={() => setSelectedSale({ sale: s, device: dev })}
                  className="p-4 active:bg-brand-50 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-bold text-sm text-slate-900">{dev ? `${dev.brand} ${dev.model}` : 'Cihaz'}</div>
                      <div className="text-xs text-slate-500">{getCustomerName(s.customerId)} • {formatDateTimeTR(s.date)}</div>
                    </div>
                    <div className="text-right">
                      <div className="font-extrabold text-sm text-slate-900">{formatTRY(s.totalAmountTL)}</div>
                      <div className="text-xs font-semibold text-emerald-600">+{formatTRY(profit)}</div>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="px-2 py-0.5 rounded-full bg-brand-50 text-brand-700 font-semibold">{getSaleMethodLabel(s.method)}</span>
                    <span className="text-slate-500">Alış: {dev ? getCustomerName(dev.purchasedFromId) : '-'} ({formatTRY(s.purchaseCostTL)})</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* KRİTİK STOK DETAY MODAL */}
        <Modal
          open={criticalModalOpen}
          onClose={() => setCriticalModalOpen(false)}
          title={`Kritik Stok Listesi (${lowStockAcc.length} Ürün)`}
          subtitle="Stok miktarı minimum eşik değerinde veya altında olan aksesuarlar"
          size="lg"
        >
          <div className="space-y-4">
            {lowStockAcc.length === 0 ? (
              <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-6 text-center text-sm font-semibold text-emerald-800">
                ✓ Kritik seviyede aksesuar bulunmuyor. Tüm stoklar yeterli.
              </div>
            ) : (
              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 uppercase border-b border-slate-200">
                    <tr>
                      <th className="px-3.5 py-2.5 font-semibold">Ürün Adı</th>
                      <th className="px-3.5 py-2.5 font-semibold">Uyumlu Cihaz</th>
                      <th className="px-3.5 py-2.5 font-semibold">Kategori</th>
                      <th className="px-3.5 py-2.5 font-semibold text-center">Kalan / Min</th>
                      <th className="px-3.5 py-2.5 font-semibold text-right">Durum</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {lowStockAcc
                      .slice()
                      .sort((a, b) => (Number(a.stock) || 0) - (Number(b.stock) || 0))
                      .map((a) => (
                        <tr key={a.id} className="hover:bg-slate-50">
                          <td className="px-3.5 py-2.5 font-bold text-slate-900">
                            {a.name}
                            {a.barcode && <div className="text-[10px] font-mono font-normal text-slate-400">{a.barcode}</div>}
                          </td>
                          <td className="px-3.5 py-2.5 text-slate-600">{a.deviceBrand} {a.deviceModel}</td>
                          <td className="px-3.5 py-2.5">
                            <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-semibold">{a.category}</span>
                          </td>
                          <td className="px-3.5 py-2.5 text-center font-extrabold">
                            <span className={a.stock === 0 ? 'text-rose-600' : 'text-amber-700'}>{a.stock}</span>
                            <span className="text-slate-400 font-normal"> / {a.minStock}</span>
                          </td>
                          <td className="px-3.5 py-2.5 text-right">
                            {a.stock === 0 ? (
                              <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 font-bold">Tükendi</span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold">Kritik</span>
                            )}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setCriticalModalOpen(false)}
                className="px-4 py-2 text-xs font-semibold rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50"
              >
                Kapat
              </button>
              <button
                type="button"
                onClick={() => {
                  setCriticalModalOpen(false);
                  onNavigateWithFilter('accessories', { onlyLow: true });
                }}
                className="px-4 py-2 text-xs font-bold rounded-xl bg-amber-600 text-white hover:bg-amber-700"
              >
                Aksesuarlar Sayfasında Aç →
              </button>
            </div>
          </div>
        </Modal>

        {/* SALE DETAIL MODAL */}
        <Modal
          open={!!selectedSale}
          onClose={() => setSelectedSale(null)}
          title="Satış & Alış Geçmişi Detayı"
          subtitle="Cihazın kimden, kaça, nasıl alındığı ve satış yöntemi özeti"
        >
          {selectedSale && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="bg-slate-50 rounded-xl p-4 border border-slate-200 space-y-2">
                <div className="text-xs font-bold uppercase text-slate-500">Alış Bilgisi (Kaynak)</div>
                <div className="text-sm font-bold text-slate-900">
                  {selectedSale.device ? `${selectedSale.device.brand} ${selectedSale.device.model}` : '-'}
                </div>
                <div className="text-xs text-slate-600 space-y-1">
                  <div><strong>Kimden Alındı:</strong> {selectedSale.device ? getCustomerName(selectedSale.device.purchasedFromId) : '-'}</div>
                  <div><strong>Bölge / Alış Tipi:</strong> {selectedSale.device ? `${selectedSale.device.region} • ${selectedSale.device.invoiceType}` : '-'}</div>
                  <div><strong>Alış Şekli & Kur:</strong> {selectedSale.device ? formatCurrencyDetail(selectedSale.device.purchaseCurrency, selectedSale.device.purchaseQty, selectedSale.device.purchaseRate, selectedSale.device.purchasePriceTL) : formatTRY(selectedSale.sale.purchaseCostTL)}</div>
                  <div><strong>IMEI / Stok Kodu:</strong> {selectedSale.device?.imei || '-'} ({selectedSale.device?.stockCode || '-'})</div>
                </div>
              </div>

              <div className="bg-brand-50/60 rounded-xl p-4 border border-brand-200 space-y-2">
                <div className="text-xs font-bold uppercase text-brand-700">Satış Bilgisi</div>
                <div className="text-sm font-bold text-slate-900">{getCustomerName(selectedSale.sale.customerId)}</div>
                <div className="text-xs text-slate-700 space-y-1">
                  <div><strong>Yöntem:</strong> {getSaleMethodLabel(selectedSale.sale.method)}</div>
                  <div><strong>Toplam Satış:</strong> {formatTRY(selectedSale.sale.totalAmountTL)}</div>
                  {selectedSale.sale.cashAmountTL > 0 && (
                    <div><strong>Nakit / Döviz:</strong> {formatCurrencyDetail(selectedSale.sale.cashCurrency, selectedSale.sale.cashQty, selectedSale.sale.cashRate, selectedSale.sale.cashAmountTL)}</div>
                  )}
                  {selectedSale.sale.cardAmountTL > 0 && (
                    <div><strong>Kart / POS:</strong> {formatTRY(selectedSale.sale.cardAmountTL)}</div>
                  )}
                  {selectedSale.sale.tradeInDevices?.length > 0 && (
                    <div><strong>Takas Cihaz:</strong> {selectedSale.sale.tradeInDevices.map((t) => `${t.label} (${formatTRY(t.valueTL)})`).join(', ')}</div>
                  )}
                  <div className="pt-1 text-emerald-700 font-bold">
                    Net Kâr: +{formatTRY(selectedSale.sale.totalAmountTL - selectedSale.sale.purchaseCostTL)}
                  </div>
                </div>
              </div>
            </div>
          )}
        </Modal>
      </div>
    );
  }

  window.App.Pages = window.App.Pages || {};
  window.App.Pages.Dashboard = Dashboard;
})();
