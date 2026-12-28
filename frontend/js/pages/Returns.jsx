(function () {
  const { useState, useMemo } = React;
  const {
    RETURN_METHODS,
    formatTRY,
    formatDateTR,
    formatDateTimeTR,
    formatCurrencyDetail,
    getSaleMethodLabel,
    calcRemainingWarranty,
    getBatteryBadgeClass,
    getStatusBadgeClass,
  } = window.App.Utils;
  const { Icon, Spinner, LoadingBanner, Modal, Select2, CurrencyAmountInput } = window.App.Components;

  function ReturnsPage({ returns, devices, sales = [], customers, accounts = [], onAddReturn, onReturnToStock }) {
    const [open, setOpen] = useState(false);
    const [detailReturn, setDetailReturn] = useState(null);

    const [stockQuery, setStockQuery] = useState('');
    const [searching, setSearching] = useState(false);
    const [searchError, setSearchError] = useState('');
    const [foundDevice, setFoundDevice] = useState(null);
    const [foundLastSale, setFoundLastSale] = useState(null);

    const bankAccounts = useMemo(() => accounts.filter((a) => !a.deletedAt && a.type !== 'merkez_kasa'), [accounts]);
    const inStockDevices = useMemo(() => devices.filter((d) => d.status === 'Stokta'), [devices]);

    const [form, setForm] = useState({
      deviceId: '',
      customerId: '',
      returnMethod: RETURN_METHODS[0],
      refundAccountId: '',
      currency: 'TL',
      qty: 1,
      rate: 0,
      amountTL: 0,
      stockAction: 'Stokta', // Geri alınan cihaz otomatik stoğa girer
      reason: '',
      // Cihaz Değişimi alanları
      exchangeDeviceId: '',
      exchangeNewPriceTL: 0,
      diffPaymentMethod: 'nakit', // 'nakit' | 'kart'
      diffAccountId: '',
      // Geri alım anı kontrol snapshot'ı
      inspectBattery: '',
      inspectWarrantyEnd: '',
      inspectCondition: 'İkinci El',
      inspectNotes: [''],
    });

    const getCustomerName = (id) => (customers.find((c) => c.id === id) || { name: '-' }).name;
    const getDevice = (id) => devices.find((d) => d.id === id);
    const getAccountName = (id) => (accounts.find((a) => a.id === id) || { name: '-' }).name;

    const openBuybackModal = () => {
      setStockQuery('');
      setSearching(false);
      setSearchError('');
      setFoundDevice(null);
      setFoundLastSale(null);
      setForm({
        deviceId: '',
        customerId: '',
        returnMethod: RETURN_METHODS[0],
        refundAccountId: bankAccounts[0]?.id || '',
        currency: 'TL',
        qty: 1,
        rate: 0,
        amountTL: 0,
        stockAction: 'Stokta',
        reason: '',
        exchangeDeviceId: '',
        exchangeNewPriceTL: 0,
        diffPaymentMethod: 'nakit',
        diffAccountId: bankAccounts[0]?.id || '',
        inspectBattery: '',
        inspectWarrantyEnd: '',
        inspectCondition: 'İkinci El',
        inspectNotes: [''],
      });
      setOpen(true);
    };

    const handleStockSearch = () => {
      const clean = stockQuery.replace(/^#/, '').trim().toLowerCase();
      if (!clean) {
        setSearchError('Lütfen geri almak istediğiniz satılmış cihazın stok kodunu yazın (Örn: 1122, 3410, 9031).');
        return;
      }
      setSearchError('');
      setSearching(true);
      setFoundDevice(null);
      setFoundLastSale(null);

      setTimeout(() => {
        // 1) Exact stockCode match first (prevents 5-digit code collision), then IMEI/Serial suffix fallback
        const match =
          devices.find((d) => String(d.stockCode || '').toLowerCase() === clean) ||
          devices.find(
            (d) =>
              String(d.imei || '').toLowerCase().endsWith(clean) ||
              String(d.serialNo || '').toLowerCase().endsWith(clean)
          );
        setSearching(false);

        if (!match) {
          setSearchError(`"#${stockQuery.replace(/^#/, '').trim()}" stok koduna ait cihaz bulunamadı.`);
          setForm((prev) => ({ ...prev, deviceId: '', customerId: '', rate: 0, amountTL: 0 }));
          return;
        }

        // HİÇ SATILMAMIŞ CİHAZLARIN GERİ ALIMINI ENGELLE!
        if (match.status !== 'Satıldı') {
          setSearchError(
            `"#${match.stockCode}" (${match.brand} ${match.model}) şu an "${match.status}" durumunda. Sadece "Satıldı" durumundaki cihazlar geri alınabilir!`
          );
          setForm((prev) => ({ ...prev, deviceId: '', customerId: '', rate: 0, amountTL: 0 }));
          return;
        }

        // Find last sale OR last exchange where this device was given out
        const relatedSales = sales
          .filter((s) => s.deviceId === match.id)
          .sort((a, b) => new Date(b.date) - new Date(a.date));
        const relatedExchanges = returns
          .filter((r) => r.exchange && r.exchange.newDeviceId === match.id)
          .sort((a, b) => new Date(b.date) - new Date(a.date));

        const lastSale =
          relatedSales[0] ||
          (relatedExchanges[0]
            ? {
                date: relatedExchanges[0].date,
                customerId: relatedExchanges[0].customerId,
                totalAmountTL: relatedExchanges[0].exchange.newDevicePriceTL || match.salePriceTL || 0,
                methodLabel: 'Cihaz Değişimi',
              }
            : null);

        setFoundDevice(match);
        setFoundLastSale(lastSale);

        const defaultAmount = lastSale?.totalAmountTL || match.salePriceTL || match.purchasePriceTL || 0;
        const defaultCustomerId = lastSale?.customerId || match.purchasedFromId || customers[0]?.id || '';

        setForm((prev) => ({
          ...prev,
          deviceId: match.id,
          customerId: defaultCustomerId,
          currency: 'TL',
          qty: 1,
          rate: defaultAmount,
          amountTL: defaultAmount,
          inspectBattery: match.batteryHealth != null ? String(match.batteryHealth) : '',
          inspectWarrantyEnd: match.warrantyEnd || '',
          inspectCondition: match.condition || 'İkinci El',
          inspectNotes: [''], // Sadece bu geri alıma özel notlar
        }));
      }, 360);
    };

    const isCardRefund = form.returnMethod === 'Banka / Kart İadesi';
    const isCariDebt = form.returnMethod === 'Cariye Alacak Kaydı';
    const isExchange = form.returnMethod === 'Cihaz Değişimi';

    // Exchange difference: New Device Price - Returned Device Value
    // > 0 => Customer pays us difference; < 0 => We pay customer difference
    const exchangeDiffTL = isExchange ? (Number(form.exchangeNewPriceTL) || 0) - (Number(form.amountTL) || 0) : 0;

    const validationError = useMemo(() => {
      if (!foundDevice) return 'Önce satılmış bir cihazı stok koduyla sorgulayın.';
      if (!form.customerId) return 'Müşteri seçimi zorunludur.';
      if (!(Number(form.amountTL) > 0)) return 'Geri alım tutarı 0’dan büyük olmalıdır.';
      if (isCardRefund && !form.refundAccountId) return 'İade çıkışı yapılacak banka/POS kartını seçin.';
      if (isExchange) {
        if (!form.exchangeDeviceId) return 'Değişimde verilecek yeni cihazı seçin.';
        if (exchangeDiffTL !== 0 && form.diffPaymentMethod === 'kart' && !form.diffAccountId) {
          return 'Fark ödemesi için banka/POS kartı seçin.';
        }
      }
      return '';
    }, [foundDevice, form, isCardRefund, isExchange, exchangeDiffTL]);

    const handleSubmit = (e) => {
      e.preventDefault();
      if (validationError) return;

      const cleanInspectNotes = (form.inspectNotes || []).map((n) => n.trim()).filter(Boolean);
      const exDev = isExchange ? devices.find((d) => d.id === form.exchangeDeviceId) : null;

      onAddReturn({
        id: 'ret-' + Date.now(),
        date: new Date().toISOString(),
        deviceId: form.deviceId,
        customerId: form.customerId,
        returnMethod: form.returnMethod,
        refundAccountId: isCardRefund ? form.refundAccountId : '',
        currency: form.currency,
        qty: Number(form.qty) || 1,
        rate: Number(form.rate) || 0,
        amountTL: Number(form.amountTL) || 0,
        stockAction: 'Stokta',
        reason: form.reason.trim() || 'Cihaz geri alımı',
        exchange: isExchange
          ? {
              newDeviceId: form.exchangeDeviceId,
              newDeviceLabel: exDev ? `${exDev.brand} ${exDev.model} (#${exDev.stockCode})` : 'Yeni Cihaz',
              newDevicePriceTL: Number(form.exchangeNewPriceTL) || 0,
              diffAmountTL: exchangeDiffTL,
              diffPaymentMethod: form.diffPaymentMethod,
              diffAccountId: form.diffPaymentMethod === 'kart' ? form.diffAccountId : '',
              summary: `${exDev ? `${exDev.brand} ${exDev.model}` : 'Yeni Cihaz'} verildi • Fark: ${
                exchangeDiffTL === 0
                  ? 'Başabaş (0 ₺)'
                  : exchangeDiffTL > 0
                  ? `Müşteriden +${formatTRY(exchangeDiffTL)} (${form.diffPaymentMethod === 'kart' ? getAccountName(form.diffAccountId) : 'Merkez Kasa'})`
                  : `Müşteriye -${formatTRY(Math.abs(exchangeDiffTL))} (${form.diffPaymentMethod === 'kart' ? getAccountName(form.diffAccountId) : 'Merkez Kasa'})`
              }`,
            }
          : null,
        deviceSnapshot: {
          batteryHealth: foundDevice?.platform === 'iPhone' ? (Number(form.inspectBattery) || null) : null,
          warrantyEnd: foundDevice?.platform === 'iPhone' ? (form.inspectWarrantyEnd || null) : null,
          condition: form.inspectCondition,
          notes: cleanInspectNotes,
        },
      });
      setOpen(false);
    };

    const soldExamples = devices.filter((d) => d.status === 'Satıldı').map((d) => d.stockCode).slice(0, 5);

    return (
      <div className="space-y-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Geri Alınan Cihazlar ({returns.length})</h2>
            <p className="text-xs text-slate-500">Sadece satılmış cihazlar geri alınabilir; banka kartı iadesi, müşteriye borç (cari alacak) ve cihaz değişimi desteklenir.</p>
          </div>
          <button
            onClick={openBuybackModal}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-xl bg-rose-600 text-white hover:bg-rose-700"
          >
            <Icon name="return" className="w-4 h-4" />
            <span>Cihaz Geri Al</span>
          </button>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="px-4 py-2.5 border-b border-slate-100 text-xs text-slate-500">
            Detaylı geri alım, değişim ve kontrol notlarını görmek için satıra <strong>çift tıklayın</strong> (mobilde dokunun).
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-slate-500 text-xs uppercase border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 font-semibold">Tarih</th>
                  <th className="px-4 py-3 font-semibold">Geri Alınan Cihaz</th>
                  <th className="px-4 py-3 font-semibold">Müşteri</th>
                  <th className="px-4 py-3 font-semibold">Geri Alım Yöntemi & Detay</th>
                  <th className="px-4 py-3 font-semibold">Durum / İşlem</th>
                  <th className="px-4 py-3 font-semibold text-right">Tutar</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {returns.map((r) => {
                  const dev = getDevice(r.deviceId);
                  return (
                    <tr
                      key={r.id}
                      onDoubleClick={() => setDetailReturn({ ret: r, device: dev })}
                      onClick={() => { if (window.innerWidth < 768) setDetailReturn({ ret: r, device: dev }); }}
                      className="clickable-row"
                      title="Geri alım detayını görmek için çift tıklayın"
                    >
                      <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">{formatDateTimeTR(r.date)}</td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-900">{dev ? `${dev.brand} ${dev.model}` : 'Cihaz'}</div>
                        <div className="text-xs text-slate-500">Stok: #{dev?.stockCode || '-'} • IMEI: {dev?.imei || '-'}</div>
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-800">{getCustomerName(r.customerId)}</td>
                      <td className="px-4 py-3 text-xs space-y-1">
                        <span className="inline-flex px-2.5 py-0.5 rounded-full font-semibold bg-rose-50 text-rose-700 border border-rose-200">
                          {r.returnMethod}
                        </span>
                        {r.refundAccountId && (
                          <div className="text-slate-600 font-semibold">Kart: {getAccountName(r.refundAccountId)}</div>
                        )}
                        {r.returnMethod === 'Cariye Alacak Kaydı' && (
                          <div className="text-amber-700 font-semibold">Müşteriye borç olarak kaydedildi</div>
                        )}
                        {r.exchange && (
                          <div className="text-brand-700 font-semibold">{r.exchange.summary}</div>
                        )}
                        {r.reason && <div className="text-slate-500">{r.reason}</div>}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <span className={`inline-block px-2 py-0.5 rounded-full font-semibold ${getStatusBadgeClass(dev?.status || r.stockAction)}`}>
                          {dev?.status || r.stockAction}
                        </span>
                        {dev?.status === 'İade' && onReturnToStock && (
                          <div className="mt-1.5">
                            <button
                              type="button"
                              onClick={() => onReturnToStock(dev.id)}
                              className="px-2.5 py-1 text-[11px] font-bold rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100"
                            >
                              Tekrar Stoğa Al ✓
                            </button>
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-bold text-rose-700 whitespace-nowrap">
                        {formatCurrencyDetail(r.currency, r.qty, r.rate, r.amountTL)}
                      </td>
                    </tr>
                  );
                })}
                {returns.length === 0 && (
                  <tr><td colSpan="6" className="px-4 py-8 text-center text-slate-400">Henüz geri alınan cihaz kaydı yok.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* GERİ ALIM DETAY MODAL (DOUBLE CLICK) */}
        <Modal
          open={!!detailReturn}
          onClose={() => setDetailReturn(null)}
          title={detailReturn ? `${detailReturn.device ? `${detailReturn.device.brand} ${detailReturn.device.model}` : 'Cihaz'} — Geri Alım Detayı` : ''}
          subtitle={detailReturn ? `${getCustomerName(detailReturn.ret.customerId)} • ${formatDateTimeTR(detailReturn.ret.date)}` : ''}
          size="lg"
        >
          {detailReturn && (() => {
            const r = detailReturn.ret;
            const d = detailReturn.device;
            const snap = r.deviceSnapshot || {};
            const exDev = r.exchange?.newDeviceId ? getDevice(r.exchange.newDeviceId) : null;
            return (
              <div className="space-y-4 text-xs">
                {/* Üst Bilgi Bandı */}
                <div className="bg-rose-50/70 border border-rose-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {d?.stockCode && (
                        <span className="font-mono font-extrabold px-2 py-0.5 rounded-md bg-brand-700 text-white">
                          #{d.stockCode}
                        </span>
                      )}
                      <span className="px-2.5 py-0.5 rounded-full font-bold bg-rose-600 text-white">
                        {r.returnMethod}
                      </span>
                      {d && (
                        <span className={`px-2 py-0.5 rounded-full font-bold ${getStatusBadgeClass(d.status)}`}>
                          Güncel Durum: {d.status}
                        </span>
                      )}
                    </div>
                    <div className="text-base font-extrabold text-slate-900 mt-1.5">
                      {d ? `${d.brand} ${d.model}` : 'Cihaz'}
                    </div>
                    <div className="text-slate-600 mt-0.5">
                      Müşteri: <strong>{getCustomerName(r.customerId)}</strong> • {formatDateTimeTR(r.date)}
                    </div>
                  </div>
                  <div className="sm:text-right shrink-0">
                    <div className="text-[11px] text-rose-700 font-semibold">Geri Alım Tutarı</div>
                    <div className="text-lg font-extrabold text-rose-700">
                      {formatCurrencyDetail(r.currency, r.qty, r.rate, r.amountTL)}
                    </div>
                  </div>
                </div>

                {/* Cihaz & Finans Detayları */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-1">
                    <div className="text-[11px] font-bold uppercase text-slate-500">Cihaz Bilgileri</div>
                    {d ? (
                      <>
                        <div><strong>Özellikler:</strong> {d.platform} • {d.ram ? `${d.ram} RAM • ` : ''}{d.storage} • {d.color}</div>
                        <div><strong>Bölge / Alış Tipi:</strong> {d.region} • {d.invoiceType}</div>
                        {d.category === 'tablet' ? (
                          <div><strong>Seri No:</strong> <span className="font-mono">{d.serialNo || '-'}</span></div>
                        ) : (
                          <div><strong>IMEI 1:</strong> <span className="font-mono">{d.imei || '-'}</span>{d.imei2 ? ` • IMEI 2: ${d.imei2}` : ''}</div>
                        )}
                      </>
                    ) : (
                      <div className="text-slate-400">Cihaz bilgisi bulunamadı</div>
                    )}
                  </div>

                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-1">
                    <div className="text-[11px] font-bold uppercase text-slate-500">Ödeme & Geri Alım Detayı</div>
                    <div><strong>Yöntem:</strong> {r.returnMethod}</div>
                    {r.refundAccountId && (
                      <div><strong>İade Yapılan Kart:</strong> <span className="font-bold text-brand-700">{getAccountName(r.refundAccountId)}</span></div>
                    )}
                    {r.returnMethod === 'Cariye Alacak Kaydı' && (
                      <div className="text-amber-800 font-semibold">Müşteriye borç olarak kaydedildi</div>
                    )}
                    <div><strong>Geri Alım Nedeni:</strong> {r.reason || '-'}</div>
                  </div>
                </div>

                {/* Cihaz Değişimi Varsa */}
                {r.exchange && (
                  <div className="bg-indigo-50/70 border border-indigo-200 rounded-xl p-3.5 space-y-1.5">
                    <div className="text-[11px] font-bold uppercase text-indigo-900">Cihaz Değişimi Detayı</div>
                    <div className="text-sm font-bold text-slate-900">
                      Verilen Yeni Cihaz: {exDev ? `${exDev.brand} ${exDev.model} (#${exDev.stockCode})` : r.exchange.newDeviceLabel}
                    </div>
                    <div className="text-slate-700">
                      Yeni Cihaz Tutarı: <strong>{formatTRY(r.exchange.newDevicePriceTL)}</strong> • {r.exchange.summary}
                    </div>
                  </div>
                )}

                {/* Geri Alım Anındaki Kontrol Snapshot'ı */}
                <div className="bg-amber-50/60 border border-amber-200 rounded-xl p-3.5 space-y-2">
                  <div className="text-[11px] font-bold uppercase text-amber-900">Geri Alım Anı Cihaz Kontrolü (Snapshot)</div>
                  <div className="flex flex-wrap items-center gap-2">
                    {d?.platform === 'iPhone' && snap.batteryHealth != null && (
                      <span className={`px-2 py-0.5 rounded-full font-bold ${getBatteryBadgeClass(snap.batteryHealth)}`}>
                        O Anki Pil: %{snap.batteryHealth}
                      </span>
                    )}
                    {d?.platform === 'iPhone' && snap.warrantyEnd && (
                      <span className="px-2 py-0.5 rounded-full bg-white border border-amber-200 font-semibold text-slate-700">
                        Garanti: {formatDateTR(snap.warrantyEnd)} ({calcRemainingWarranty(snap.warrantyEnd).text})
                      </span>
                    )}
                    {snap.condition && (
                      <span className="px-2 py-0.5 rounded-full bg-white border border-amber-200 font-semibold text-slate-700">
                        Durum: {snap.condition}
                      </span>
                    )}
                  </div>
                  {Array.isArray(snap.notes) && snap.notes.length > 0 ? (
                    <ul className="space-y-1 text-amber-950 pt-1">
                      {snap.notes.map((line, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <span className="w-4 h-4 rounded-full bg-amber-200 text-amber-900 text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                            {i + 1}
                          </span>
                          <span>{line}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <div className="text-slate-500 italic">Bu geri alım için ek kontrol notu girilmemiş.</div>
                  )}
                </div>
              </div>
            );
          })()}
        </Modal>

        {/* CİHAZ GERİ AL MODAL */}
        <Modal
          open={open}
          onClose={() => setOpen(false)}
          title="Cihaz Geri Al"
          subtitle="Sadece satılmış cihazlar stok kodu ile geri alınabilir"
          size="lg"
        >
          <form onSubmit={handleSubmit} className="space-y-4">
            {/* 1. STOK KODU İLE ARAMA */}
            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-bold uppercase text-slate-700">Satılmış Cihazı Stok Kodu ile Ara *</label>
                {soldExamples.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1 text-[11px] text-slate-500">
                    <span>Satılmış kodlar:</span>
                    {soldExamples.map((code) => (
                      <button
                        key={code}
                        type="button"
                        onClick={() => setStockQuery(code)}
                        className="px-1.5 py-0.5 rounded bg-white border border-slate-200 font-mono font-bold text-brand-700 hover:bg-brand-50"
                      >
                        #{code}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex gap-2">
                <div className="relative flex-1">
                  <span className="absolute left-3 top-2.5 text-slate-400 font-mono text-sm font-bold">#</span>
                  <input
                    type="text"
                    value={stockQuery}
                    onChange={(e) => { setStockQuery(e.target.value); setSearchError(''); }}
                    onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); handleStockSearch(); } }}
                    placeholder="Satılmış cihazın stok kodunu yazın (Örn: 1122, 3410)..."
                    className="w-full pl-7 pr-3 py-2 text-sm font-mono font-bold bg-white border border-slate-300 rounded-xl focus:ring-2 focus:ring-brand-500 focus:outline-none"
                  />
                </div>
                <button
                  type="button"
                  disabled={searching}
                  onClick={handleStockSearch}
                  className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-bold rounded-xl bg-brand-600 text-white hover:bg-brand-700 disabled:opacity-70 shrink-0"
                >
                  {searching ? <Spinner className="w-4 h-4 text-white" /> : <Icon name="search" className="w-4 h-4" />}
                  <span>{searching ? 'Aranıyor...' : 'Ara'}</span>
                </button>
              </div>

              {searchError && (
                <div className="bg-rose-50 border border-rose-300 text-rose-700 text-xs font-semibold px-3.5 py-2.5 rounded-xl">
                  ⚠ {searchError}
                </div>
              )}
            </div>

            {searching && <LoadingBanner text="Stok koduna ait satış ve cihaz bilgileri sorgulanıyor..." />}

            {/* 2. BULUNAN SATILMIŞ CİHAZ + GERİ ALIM FORMU */}
            {foundDevice && !searching && (
              <div className="space-y-4">
                {/* Cihaz Özellikleri & Son Satış Özeti */}
                <div className="bg-brand-50/60 border border-brand-200 rounded-2xl p-4 space-y-3 text-xs">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono font-extrabold px-2 py-0.5 rounded-md bg-brand-700 text-white">
                          #{foundDevice.stockCode}
                        </span>
                        <span className={`px-2 py-0.5 rounded-full font-bold ${getStatusBadgeClass(foundDevice.status)}`}>
                          {foundDevice.status}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-white border border-brand-200 font-bold text-brand-800">
                          {foundDevice.region} • {foundDevice.invoiceType}
                        </span>
                      </div>
                      <div className="text-base font-extrabold text-slate-900 mt-1.5">
                        {foundDevice.brand} {foundDevice.model}
                      </div>
                      <div className="text-slate-600 mt-0.5">
                        {foundDevice.platform} • {foundDevice.ram ? `${foundDevice.ram} RAM • ` : ''}{foundDevice.storage} • {foundDevice.color}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-[11px] text-slate-500">Satış Tutarı</div>
                      <div className="text-base font-extrabold text-brand-800">
                        {formatTRY(foundLastSale ? foundLastSale.totalAmountTL : foundDevice.salePriceTL)}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-brand-200/70">
                    <div className="bg-white/80 rounded-xl p-2.5 border border-brand-100">
                      <div className="text-[10px] text-slate-400 uppercase font-semibold">IMEI 1 / IMEI 2</div>
                      <div className="font-mono font-bold text-slate-900">{foundDevice.imei}</div>
                      {foundDevice.imei2 && <div className="font-mono text-slate-500">2: {foundDevice.imei2}</div>}
                    </div>
                    <div className="bg-white/80 rounded-xl p-2.5 border border-brand-100">
                      <div className="text-[10px] text-slate-400 uppercase font-semibold">Satış Bilgisi (Önceki Ödeme)</div>
                      {foundLastSale ? (
                        <>
                          <div className="font-bold text-slate-900">{getCustomerName(foundLastSale.customerId)}</div>
                          <div className="text-slate-600">
                            {formatDateTimeTR(foundLastSale.date)} • {foundLastSale.methodLabel || getSaleMethodLabel(foundLastSale.method)}
                          </div>
                        </>
                      ) : (
                        <div className="text-slate-600 font-semibold">Durum: Satıldı (manuel veya doğrudan çıkış)</div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Geri Alım Anı Cihaz Kontrolü (Eski Kayıtlar Korunur) */}
                <div className="bg-amber-50/50 border border-amber-200 rounded-2xl p-4 space-y-3">
                  <div>
                    <div className="text-xs font-bold uppercase text-amber-900">Geri Alım Anı Cihaz Kontrolü</div>
                    <div className="text-[11px] text-amber-800/80">
                      Değişiklikler sadece bu geri alım kaydına işlenir; önceki satış/alış kayıtlarındaki pil, garanti ve notlar <strong>değiştirilmez</strong>.
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {foundDevice.platform === 'iPhone' && (
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Güncel Pil (%) <span className="font-normal text-slate-400">(Önceki: %{foundDevice.batteryHealth || '-'})</span>
                        </label>
                        <input
                          type="number"
                          min="50"
                          max="100"
                          value={form.inspectBattery}
                          onChange={(e) => setForm({ ...form, inspectBattery: e.target.value })}
                          className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-xl"
                        />
                      </div>
                    )}
                    {foundDevice.platform === 'iPhone' && (
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Garanti Bitiş Tarihi</label>
                        <input
                          type="date"
                          value={form.inspectWarrantyEnd}
                          onChange={(e) => setForm({ ...form, inspectWarrantyEnd: e.target.value })}
                          className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-xl"
                        />
                      </div>
                    )}
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Cihaz Durumu</label>
                      <select
                        value={form.inspectCondition}
                        onChange={(e) => setForm({ ...form, inspectCondition: e.target.value })}
                        className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-xl"
                      >
                        <option value="Sıfır">Sıfır</option>
                        <option value="İkinci El">İkinci El</option>
                        <option value="Teşhir">Teşhir</option>
                        <option value="Yenilenmiş">Yenilenmiş</option>
                      </select>
                    </div>
                  </div>

                  {/* Önceki Notlar (Salt Okunur) */}
                  {(() => {
                    const prevNotes = Array.isArray(foundDevice.notes) && foundDevice.notes.length > 0
                      ? foundDevice.notes
                      : (foundDevice.note ? String(foundDevice.note).split('\n').map((s) => s.trim()).filter(Boolean) : []);
                    if (prevNotes.length === 0) return null;
                    return (
                      <div className="bg-white/80 border border-slate-200 rounded-xl p-2.5 text-[11px] text-slate-600 space-y-1">
                        <div className="font-bold text-slate-500 uppercase text-[10px]">Önceki İşlem Notları (Salt Okunur — Eski Kayıtta Kalır)</div>
                        <ul className="space-y-0.5">
                          {prevNotes.map((n, i) => <li key={i}>• {n}</li>)}
                        </ul>
                      </div>
                    );
                  })()}

                  {/* Bu Geri Alıma Özel Notlar */}
                  <div className="space-y-2 pt-1">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-semibold text-slate-700">Bu Geri Alıma Özel Notlar (Satır Satır)</label>
                      <button
                        type="button"
                        onClick={() => setForm({ ...form, inspectNotes: [...(form.inspectNotes || ['']), ''] })}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold rounded-lg bg-white border border-amber-300 text-amber-900 hover:bg-amber-100"
                      >
                        <Icon name="plus" className="w-3 h-3" /> Yeni Not Ekle
                      </button>
                    </div>
                    {(form.inspectNotes || ['']).map((line, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <span className="w-5 h-5 rounded-md bg-amber-200 text-amber-900 text-[11px] font-bold flex items-center justify-center shrink-0">
                          {idx + 1}
                        </span>
                        <input
                          type="text"
                          value={line}
                          onChange={(e) => {
                            const updated = [...(form.inspectNotes || [''])];
                            updated[idx] = e.target.value;
                            setForm({ ...form, inspectNotes: updated });
                          }}
                          placeholder="Örn: Pil %92'ye düşmüş, kasa temiz..."
                          className="flex-1 px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-xl"
                        />
                        {(form.inspectNotes || ['']).length > 1 && (
                          <button
                            type="button"
                            onClick={() => {
                              const updated = (form.inspectNotes || ['']).filter((_, i) => i !== idx);
                              setForm({ ...form, inspectNotes: updated.length ? updated : [''] });
                            }}
                            className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg"
                          >
                            <Icon name="x" className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                {/* Müşteri */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Geri Alınan Müşteri *</label>
                  <Select2
                    required
                    value={form.customerId}
                    onChange={(val) => setForm({ ...form, customerId: val })}
                    options={customers.map((c) => ({ value: c.id, label: `${c.name} (${c.phone})`, searchKey: `${c.name} ${c.phone}` }))}
                    placeholder="Müşteri seçiniz..."
                    searchPlaceholder="Müşteri ara..."
                  />
                </div>

                {/* Geri Alım Yöntemi */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Geri Alım Yöntemi *</label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {RETURN_METHODS.map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setForm({ ...form, returnMethod: m })}
                        className={`px-3 py-2 text-xs font-semibold rounded-xl border text-left transition ${
                          form.returnMethod === m ? 'bg-rose-600 text-white border-rose-600 shadow-xs' : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                </div>

                {/* BANKA / KART İADESİ SEÇİLİRSE → KART SEÇİMİ */}
                {isCardRefund && (
                  <div className="bg-brand-50/60 border border-brand-200 rounded-xl p-3.5 space-y-2">
                    <label className="block text-xs font-bold text-brand-900">İade Yapılacak Banka / POS Kartı *</label>
                    <Select2
                      required
                      value={form.refundAccountId}
                      onChange={(val) => setForm({ ...form, refundAccountId: val })}
                      options={bankAccounts.map((a) => ({
                        value: a.id,
                        label: `${a.name} (${a.cardNumber}) • Bakiye: ${formatTRY(a.balance)}`,
                        searchKey: `${a.name} ${a.bankName} ${a.cardNumber}`,
                      }))}
                      placeholder="Banka / POS kartı seçin..."
                      searchPlaceholder="Banka veya kart ara..."
                    />
                    <div className="text-[11px] text-brand-800">Girilen tutar seçilen kart bakiyesinden otomatik düşülür ve kart ekstresine işlenir.</div>
                  </div>
                )}

                {/* CARİYE ALACAK KAYDI SEÇİLİRSE → MÜŞTERİYE BORÇ BİLGİSİ */}
                {isCariDebt && (
                  <div className="bg-amber-50 border border-amber-300 rounded-xl p-3.5 text-xs text-amber-950 space-y-1">
                    <div className="font-bold">Müşteriye Borç Kaydı Oluşturulacak</div>
                    <div>
                      Kasadan veya karttan nakit çıkış yapılmaz; girilen <strong>{formatTRY(form.amountTL)}</strong> tutar{' '}
                      <strong>{getCustomerName(form.customerId)}</strong> müşterisine <strong>borcumuz (cari alacak)</strong> olarak yazılır.
                    </div>
                  </div>
                )}

                {/* GERİ ALIM TUTARI */}
                <CurrencyAmountInput
                  label={isExchange ? 'Geri Alınan Cihazın Sayılan Değeri (₺) *' : 'Geri Alım / İade Tutarı (TL / Dolar / Euro / Altın) *'}
                  currency={form.currency}
                  qty={form.qty}
                  rate={form.rate}
                  onChange={({ currency, qty, rate, totalTL }) => setForm({ ...form, currency, qty, rate, amountTL: totalTL })}
                />

                {/* CİHAZ DEĞİŞİMİ SEÇİLİRSE → SİSTEMDEN FARKLI CİHAZ SEÇ + FARK ÖDEME YÖNTEMİ */}
                {isExchange && (
                  <div className="bg-indigo-50/60 border-2 border-indigo-200 rounded-2xl p-4 space-y-3">
                    <div className="text-xs font-bold uppercase text-indigo-900">Değişimde Verilecek Yeni Cihaz & Fark Ödemesi</div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="sm:col-span-2">
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Verilecek Cihaz (Stoktan Seçin) *</label>
                        <Select2
                          required
                          value={form.exchangeDeviceId}
                          onChange={(val) => {
                            const d = inStockDevices.find((x) => x.id === val);
                            setForm({ ...form, exchangeDeviceId: val, exchangeNewPriceTL: d?.salePriceTL || 0 });
                          }}
                          options={inStockDevices.map((d) => ({
                            value: d.id,
                            label: `#${d.stockCode} — ${d.brand} ${d.model} (${d.storage}) • ${formatTRY(d.salePriceTL)}`,
                            searchKey: `${d.stockCode} #${d.stockCode} ${d.imei} ${d.brand} ${d.model}`,
                          }))}
                          placeholder="Stok kodu veya model ara..."
                          searchPlaceholder="Stok kodu yazın (Örn: 8820)..."
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Yeni Cihaz Satış Tutarı (₺)</label>
                        <input
                          type="number"
                          min="0"
                          value={form.exchangeNewPriceTL}
                          onChange={(e) => setForm({ ...form, exchangeNewPriceTL: Number(e.target.value) || 0 })}
                          className="w-full px-3 py-2 text-sm font-bold bg-white border border-slate-300 rounded-xl"
                        />
                      </div>
                    </div>

                    {/* Fark Özeti */}
                    <div className={`rounded-xl p-3 text-xs font-bold flex flex-wrap items-center justify-between gap-2 border ${
                      exchangeDiffTL > 0
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                        : exchangeDiffTL < 0
                        ? 'bg-rose-50 border-rose-200 text-rose-800'
                        : 'bg-white border-slate-200 text-slate-700'
                    }`}>
                      <span>
                        {exchangeDiffTL === 0
                          ? 'Başabaş Değişim — Fark Ödemesi Yok'
                          : exchangeDiffTL > 0
                          ? 'Müşterinin Bize Ödeyeceği Fark:'
                          : 'Bizim Müşteriye Ödeyeceğimiz Fark:'}
                      </span>
                      <span className="text-base font-extrabold">{formatTRY(Math.abs(exchangeDiffTL))}</span>
                    </div>

                    {/* Fark Ödeme Yöntemi */}
                    {exchangeDiffTL !== 0 && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">Fark Ödeme Yöntemi *</label>
                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={() => setForm({ ...form, diffPaymentMethod: 'nakit' })}
                              className={`py-2 text-xs font-bold rounded-xl border ${
                                form.diffPaymentMethod === 'nakit' ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-white text-slate-600 border-slate-200'
                              }`}
                            >
                              Nakit (Merkez Kasa)
                            </button>
                            <button
                              type="button"
                              onClick={() => setForm({ ...form, diffPaymentMethod: 'kart' })}
                              className={`py-2 text-xs font-bold rounded-xl border ${
                                form.diffPaymentMethod === 'kart' ? 'bg-brand-600 text-white border-brand-600' : 'bg-white text-slate-600 border-slate-200'
                              }`}
                            >
                              Kart / POS
                            </button>
                          </div>
                        </div>

                        {form.diffPaymentMethod === 'kart' && (
                          <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1">Fark İçin Banka / POS Kartı *</label>
                            <Select2
                              required
                              value={form.diffAccountId}
                              onChange={(val) => setForm({ ...form, diffAccountId: val })}
                              options={bankAccounts.map((a) => ({
                                value: a.id,
                                label: `${a.name} (${a.cardNumber})`,
                                searchKey: `${a.name} ${a.bankName} ${a.cardNumber}`,
                              }))}
                              placeholder="Kart seçin..."
                              searchPlaceholder="Banka ara..."
                            />
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Geri Alım Nedeni</label>
                  <input value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} placeholder="Örn: Model yükseltme / Arıza / Vazgeçme" className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl" />
                  <div className="text-[11px] text-emerald-700 font-semibold mt-1">
                    ✓ Geri alınan cihaz kaydedildiğinde otomatik olarak <strong>Stokta</strong> durumuna geçer.
                  </div>
                </div>
              </div>
            )}

            {foundDevice && validationError && (
              <div className="bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold px-3 py-2 rounded-xl">
                ⚠ {validationError}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button type="button" onClick={() => setOpen(false)} className="px-4 py-2 text-xs font-semibold rounded-xl border border-slate-200">Vazgeç</button>
              <button
                type="submit"
                disabled={!!validationError || searching}
                className="px-5 py-2 text-xs font-bold rounded-xl bg-rose-600 text-white hover:bg-rose-700 disabled:bg-slate-300 disabled:cursor-not-allowed"
              >
                Geri Alımı Kaydet
              </button>
            </div>
          </form>
        </Modal>
      </div>
    );
  }

  window.App.Pages = window.App.Pages || {};
  window.App.Pages.ReturnsPage = ReturnsPage;
})();
