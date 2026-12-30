(function () {
  const { useState, useMemo } = React;
  const {
    formatTRY,
    formatDateTR,
    formatDateTimeTR,
    formatCurrencyDetail,
    getSaleMethodLabel,
    calcRemainingWarranty,
    getBatteryBadgeClass,
    getStatusBadgeClass,
  } = window.App.Utils;
  const { Icon, Spinner, LoadingBanner, Modal, Pagination, ScanButton, Select2, CurrencyAmountInput } = window.App.Components;

  function createEmptyCashOut(defaultTL = 0) {
    return {
      uid: 'rcash-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
      currency: 'TL',
      qty: 1,
      rate: defaultTL,
      totalTL: defaultTL,
    };
  }

  function createEmptyCardOut(defaultAccountId = '') {
    return {
      uid: 'rcard-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
      accountId: defaultAccountId,
      amountTL: '',
    };
  }

  function createEmptyExchangeDevice() {
    return {
      uid: 'rex-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
      deviceId: '',
      priceTL: '',
    };
  }

  function createEmptyDiffIn(defaultAccountId = '') {
    return {
      uid: 'rdiff-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
      method: 'nakit', // nakit | kart
      accountId: defaultAccountId,
      amountTL: '',
    };
  }

  function ReturnsPage({ returns, devices, sales = [], customers, accounts = [], onAddReturn, onReturnToStock }) {
    const [open, setOpen] = useState(false);
    const [detailReturn, setDetailReturn] = useState(null);
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(25);

    const [stockQuery, setStockQuery] = useState('');
    const [searching, setSearching] = useState(false);
    const [searchError, setSearchError] = useState('');
    const [foundDevice, setFoundDevice] = useState(null);
    const [foundLastSale, setFoundLastSale] = useState(null);

    const activeCards = useMemo(() => accounts.filter((a) => !a.deletedAt && a.type !== 'merkez_kasa'), [accounts]);
    const activeBankPosCards = useMemo(() => accounts.filter((a) => !a.deletedAt && a.type === 'banka'), [accounts]);
    const inStockDevices = useMemo(() => devices.filter((d) => d.status === 'Stokta'), [devices]);

    // Core form + dynamic multi-part settlement lines
    const [form, setForm] = useState({
      deviceId: '',
      customerId: '',
      reason: '',
      inspectBattery: '',
      inspectWarrantyEnd: '',
      inspectCondition: 'İkinci El',
      inspectNotes: [''],
    });
    const [cashItems, setCashItems] = useState([]); // Nakit / Döviz / Altın çıkışı (Merkez Kasa)
    const [cardItems, setCardItems] = useState([]); // Banka / Kart çıkışı
    const [exchangeDevices, setExchangeDevices] = useState([]); // Değişimde verilen cihaz(lar)
    const [cariDebtTL, setCariDebtTL] = useState(''); // Müşteriye borç (Cariye Alacak)
    const [incomingDiffItems, setIncomingDiffItems] = useState([]); // Verilen cihaz pahalıysa müşteriden alınan fark

    const customerMap = useMemo(() => new Map(customers.map((c) => [c.id, c])), [customers]);
    const deviceMap = useMemo(() => new Map(devices.map((d) => [d.id, d])), [devices]);
    const accountMap = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);
    const getCustomerName = (id) => (customerMap.get(id) || { name: '-' }).name;
    const getDevice = (id) => deviceMap.get(id);
    const getAccountName = (id) => {
      const a = accountMap.get(id);
      if (!a) return '-';
      return a.deletedAt ? `${a.name} (Silinmiş)` : a.name;
    };

    const openBuybackModal = () => {
      setStockQuery('');
      setSearching(false);
      setSearchError('');
      setFoundDevice(null);
      setFoundLastSale(null);
      setForm({
        deviceId: '',
        customerId: '',
        reason: '',
        inspectBattery: '',
        inspectWarrantyEnd: '',
        inspectCondition: 'İkinci El',
        inspectNotes: [''],
      });
      setCashItems([]);
      setCardItems([]);
      setExchangeDevices([]);
      setCariDebtTL('');
      setIncomingDiffItems([]);
      setOpen(true);
    };

    const handleStockSearch = (overrideQuery = null) => {
      const rawInput = typeof overrideQuery === 'string' ? overrideQuery : stockQuery;
      const clean = rawInput.replace(/^#/, '').trim().toLowerCase();
      if (!clean) {
        setSearchError('Lütfen geri almak istediğiniz satılmış cihazın stok kodunu yazın (Örn: 1122, 3410).');
        return;
      }
      setSearchError('');
      setSearching(true);
      setFoundDevice(null);
      setFoundLastSale(null);

      setTimeout(() => {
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
          setForm((prev) => ({ ...prev, deviceId: '', customerId: '' }));
          return;
        }

        if (match.status !== 'Satıldı') {
          setSearchError(
            `"#${match.stockCode}" (${match.brand} ${match.model}) şu an "${match.status}" durumunda. Sadece "Satıldı" durumundaki cihazlar geri alınabilir!`
          );
          setForm((prev) => ({ ...prev, deviceId: '', customerId: '' }));
          return;
        }

        const relatedSales = sales
          .filter((s) => s.deviceId === match.id)
          .sort((a, b) => new Date(b.date) - new Date(a.date));
        const relatedExchanges = returns
          .filter((r) => (r.exchange && r.exchange.newDeviceId === match.id) || (r.settlement?.exchangeDevices || []).some((ex) => ex.deviceId === match.id))
          .sort((a, b) => new Date(b.date) - new Date(a.date));

        const lastSale =
          relatedSales[0] ||
          (relatedExchanges[0]
            ? {
                date: relatedExchanges[0].date,
                customerId: relatedExchanges[0].customerId,
                totalAmountTL: relatedExchanges[0].exchange?.newDevicePriceTL || match.salePriceTL || 0,
                methodLabel: 'Cihaz Değişimi',
              }
            : null);

        setFoundDevice(match);
        setFoundLastSale(lastSale);

        const defaultAmount = lastSale?.totalAmountTL || match.salePriceTL || match.purchasePriceTL || 0;
        const defaultCustomerId = lastSale?.customerId || match.purchasedFromId || customers[0]?.id || '';

        setForm({
          deviceId: match.id,
          customerId: defaultCustomerId,
          reason: '',
          inspectBattery: match.batteryHealth != null ? String(match.batteryHealth) : '',
          inspectWarrantyEnd: match.warrantyEnd || '',
          inspectCondition: match.condition || 'İkinci El',
          inspectNotes: [''],
        });
        setCashItems([createEmptyCashOut(defaultAmount)]);
        setCardItems([]);
        setExchangeDevices([]);
        setCariDebtTL('');
        setIncomingDiffItems([]);
      }, 360);
    };

    // Totals calculation
    const totalCashOutTL = cashItems.reduce((s, x) => s + (Number(x.totalTL) || 0), 0);
    const totalCardOutTL = cardItems.reduce((s, x) => s + (Number(x.amountTL) || 0), 0);
    const totalExchangeOutTL = exchangeDevices.reduce((s, x) => s + (Number(x.priceTL) || 0), 0);
    const totalCariDebtTL = Number(cariDebtTL) || 0;
    const totalIncomingDiffTL = incomingDiffItems.reduce((s, x) => s + (Number(x.amountTL) || 0), 0);

    // Net agreed buyback value = everything we gave out (cash + cards + devices + cari debt) - difference customer paid us back
    const totalOutValueTL = totalCashOutTL + totalCardOutTL + totalExchangeOutTL + totalCariDebtTL;
    const netBuybackValueTL = Math.max(0, totalOutValueTL - totalIncomingDiffTL);

    const derivedMethodLabel = useMemo(() => {
      const parts = [];
      if (totalExchangeOutTL > 0) parts.push(exchangeDevices.length > 1 ? `${exchangeDevices.length} Cihaz` : 'Cihaz');
      if (totalCashOutTL > 0) parts.push('Nakit');
      if (totalCardOutTL > 0) parts.push(cardItems.length > 1 ? `${cardItems.length} Kart` : 'Kart');
      if (totalCariDebtTL > 0) parts.push('Cariye Alacak');
      if (totalIncomingDiffTL > 0) parts.push('Fark Tahsilatı');
      return parts.length > 0 ? parts.join(' + ') : 'Geri Alım';
    }, [totalExchangeOutTL, exchangeDevices.length, totalCashOutTL, totalCardOutTL, cardItems.length, totalCariDebtTL, totalIncomingDiffTL]);

    const validationError = useMemo(() => {
      if (!foundDevice) return 'Önce satılmış bir cihazı stok koduyla sorgulayın.';
      if (!form.customerId) return 'Müşteri seçimi zorunludur.';
      if (cashItems.length === 0 && cardItems.length === 0 && exchangeDevices.length === 0 && !(totalCariDebtTL > 0)) {
        return 'En az bir ödeme / geri alım kalemi (Nakit, Kart, Cihaz veya Cariye Alacak) ekleyin.';
      }
      for (let i = 0; i < cashItems.length; i++) {
        const ci = cashItems[i];
        if (ci.currency === 'TL' && !(Number(ci.totalTL) > 0)) return `${i + 1}. Nakit tutarı 0’dan büyük olmalıdır.`;
        if (ci.currency !== 'TL' && (!(Number(ci.qty) > 0) || !(Number(ci.rate) > 0))) return `${i + 1}. ${ci.currency} için miktar ve kur zorunludur.`;
      }
      for (let i = 0; i < cardItems.length; i++) {
        const c = cardItems[i];
        if (!c.accountId) return `${i + 1}. Banka / Kart seçimi zorunludur.`;
        if (!(Number(c.amountTL) > 0)) return `${i + 1}. Kart iade tutarı 0’dan büyük olmalıdır.`;
      }
      const selectedExIds = new Set();
      for (let i = 0; i < exchangeDevices.length; i++) {
        const ex = exchangeDevices[i];
        if (!ex.deviceId) return `${i + 1}. Değişim cihazı seçimi zorunludur.`;
        if (selectedExIds.has(ex.deviceId)) return 'Aynı değişim cihazı birden fazla kez seçilemez.';
        selectedExIds.add(ex.deviceId);
        if (!(Number(ex.priceTL) > 0)) return `${i + 1}. Değişim cihazı tutarı 0’dan büyük olmalıdır.`;
      }
      for (let i = 0; i < incomingDiffItems.length; i++) {
        const inc = incomingDiffItems[i];
        if (!(Number(inc.amountTL) > 0)) return `${i + 1}. Müşteriden alınan fark tutarı 0’dan büyük olmalıdır.`;
        if (inc.method === 'kart' && !inc.accountId) return `${i + 1}. Fark tahsilatı için Banka / POS kartı seçin.`;
      }
      if (totalOutValueTL <= 0) return 'Toplam geri alım tutarı 0’dan büyük olmalıdır.';
      return '';
    }, [foundDevice, form.customerId, cashItems, cardItems, exchangeDevices, totalCariDebtTL, incomingDiffItems, totalOutValueTL]);

    const handleSubmit = async (e) => {
      e.preventDefault();
      if (validationError) return;

      const resolvedExchanges = exchangeDevices.map((ex) => {
        const d = devices.find((x) => x.id === ex.deviceId);
        return {
          deviceId: ex.deviceId,
          label: d ? `${d.brand} ${d.model} (#${d.stockCode})` : 'Cihaz',
          priceTL: Number(ex.priceTL) || 0,
        };
      });

      if (window.App.confirm) {
        const details = [
          { label: 'Geri Alınan Cihaz', value: `${foundDevice.brand} ${foundDevice.model} (#${foundDevice.stockCode})` },
          { label: 'Müşteri', value: getCustomerName(form.customerId) },
          { label: 'Ödeme Yöntemi', value: derivedMethodLabel },
        ];
        if (totalCashOutTL > 0) details.push({ label: 'Nakit / Döviz Çıkışı', value: `-${formatTRY(totalCashOutTL)}` });
        if (totalCardOutTL > 0) details.push({ label: 'Kart Çıkışı', value: `-${formatTRY(totalCardOutTL)}` });
        if (resolvedExchanges.length > 0) details.push({ label: 'Verilen Cihaz', value: `${resolvedExchanges.map((x) => x.label).join(', ')} (${formatTRY(totalExchangeOutTL)})` });
        if (totalCariDebtTL > 0) details.push({ label: 'Cariye Alacak (Borç)', value: formatTRY(totalCariDebtTL) });
        if (totalIncomingDiffTL > 0) details.push({ label: 'Müşteriden Fark Tahsilatı', value: `+${formatTRY(totalIncomingDiffTL)}` });
        details.push({ label: 'Net Geri Alım Tutarı', value: formatTRY(netBuybackValueTL) });

        const ok = await window.App.confirm({
          title: 'Cihaz Geri Alımını Onayla',
          message: 'Geri alınan cihaz otomatik stoğa geçecek, seçilen ödeme ve değişim kalemleri ilgili hesaplara işlenecektir.',
          confirmText: 'Geri Alımı Onayla',
          tone: 'rose',
          details,
        });
        if (!ok) return;
      }

      const cleanInspectNotes = (form.inspectNotes || []).map((n) => n.trim()).filter(Boolean);
      const primaryCash = cashItems[0] || { currency: 'TL', qty: 1, rate: netBuybackValueTL, totalTL: netBuybackValueTL };

      onAddReturn({
        id: 'ret-' + Date.now(),
        date: new Date().toISOString(),
        deviceId: form.deviceId,
        customerId: form.customerId,
        returnMethod: derivedMethodLabel,
        refundAccountId: cardItems[0]?.accountId || '',
        currency: cashItems.length === 1 && cardItems.length === 0 && resolvedExchanges.length === 0 && totalCariDebtTL === 0 ? primaryCash.currency : 'TL',
        qty: cashItems.length === 1 && cardItems.length === 0 && resolvedExchanges.length === 0 && totalCariDebtTL === 0 ? (Number(primaryCash.qty) || 1) : 1,
        rate: cashItems.length === 1 && cardItems.length === 0 && resolvedExchanges.length === 0 && totalCariDebtTL === 0 ? (Number(primaryCash.rate) || 0) : netBuybackValueTL,
        amountTL: netBuybackValueTL,
        stockAction: 'Stokta',
        reason: form.reason.trim() || 'Cihaz geri alımı',
        settlement: {
          cashItems: cashItems.map((c) => ({ currency: c.currency, qty: Number(c.qty) || 1, rate: Number(c.rate) || 0, totalTL: Number(c.totalTL) || 0 })),
          cardItems: cardItems.map((c) => ({ accountId: c.accountId, amountTL: Number(c.amountTL) || 0 })),
          exchangeDevices: resolvedExchanges,
          cariDebtTL: totalCariDebtTL,
          incomingDiffItems: incomingDiffItems.map((inc) => ({
            method: inc.method,
            accountId: inc.method === 'kart' ? inc.accountId : '',
            amountTL: Number(inc.amountTL) || 0,
          })),
        },
        exchange: resolvedExchanges.length > 0
          ? {
              newDeviceId: resolvedExchanges[0].deviceId,
              newDeviceLabel: resolvedExchanges.map((x) => x.label).join(', '),
              newDevicePriceTL: totalExchangeOutTL,
              diffAmountTL: totalIncomingDiffTL,
              summary: `Verilen: ${resolvedExchanges.map((x) => x.label).join(', ')}${totalIncomingDiffTL > 0 ? ` • Müşteriden Fark: +${formatTRY(totalIncomingDiffTL)}` : ''}`,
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
            <p className="text-xs text-slate-500">Sadece satılmış cihazlar geri alınabilir; Nakit, Kart, Cihaz Değişimi ve Cariye Alacak çok parçalı olarak birleştirilebilir.</p>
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
            Detaylı geri alım, ödeme kalemleri ve kontrol notlarını görmek için satıra <strong>çift tıklayın</strong> (mobilde dokunun).
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-slate-500 text-xs uppercase border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 font-semibold">Tarih</th>
                  <th className="px-4 py-3 font-semibold">Geri Alınan Cihaz</th>
                  <th className="px-4 py-3 font-semibold">Müşteri</th>
                  <th className="px-4 py-3 font-semibold">Geri Alım Yöntemi & Kalemler</th>
                  <th className="px-4 py-3 font-semibold">Durum</th>
                  <th className="px-4 py-3 font-semibold text-right">Net Tutar</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {returns.slice((page - 1) * pageSize, page * pageSize).map((r) => {
                  const dev = getDevice(r.deviceId);
                  const st = r.settlement;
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
                        <div className="text-xs text-slate-500">Stok: #{dev?.stockCode || '-'} • {dev?.category === 'tablet' ? `Seri: ${dev?.serialNo || '-'}` : `IMEI: ${dev?.imei || '-'}`}</div>
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-800">{getCustomerName(r.customerId)}</td>
                      <td className="px-4 py-3 text-xs space-y-1">
                        <span className="inline-flex px-2.5 py-0.5 rounded-full font-semibold bg-rose-50 text-rose-700 border border-rose-200">
                          {r.returnMethod}
                        </span>
                        {st ? (
                          <div className="text-[11px] text-slate-600 space-y-0.5">
                            {(st.cashItems || []).map((c, i) => (
                              <div key={`c-${i}`}>Nakit: {formatCurrencyDetail(c.currency, c.qty, c.rate, c.totalTL)}</div>
                            ))}
                            {(st.cardItems || []).map((c, i) => (
                              <div key={`k-${i}`}>Kart ({getAccountName(c.accountId)}): {formatTRY(c.amountTL)}</div>
                            ))}
                            {(st.exchangeDevices || []).map((ex, i) => (
                              <div key={`e-${i}`} className="text-brand-700 font-semibold">Verilen Cihaz: {ex.label} ({formatTRY(ex.priceTL)})</div>
                            ))}
                            {Number(st.cariDebtTL) > 0 && (
                              <div className="text-amber-700 font-semibold">Cariye Alacak (Borç): {formatTRY(st.cariDebtTL)}</div>
                            )}
                            {(st.incomingDiffItems || []).map((inc, i) => (
                              <div key={`d-${i}`} className="text-emerald-700 font-semibold">
                                Müşteriden Fark: +{formatTRY(inc.amountTL)} ({inc.method === 'kart' ? getAccountName(inc.accountId) : 'Nakit'})
                              </div>
                            ))}
                          </div>
                        ) : (
                          <>
                            {r.refundAccountId && <div className="text-slate-600 font-semibold">Kart: {getAccountName(r.refundAccountId)}</div>}
                            {r.returnMethod === 'Cariye Alacak Kaydı' && <div className="text-amber-700 font-semibold">Müşteriye borç olarak kaydedildi</div>}
                            {r.exchange && <div className="text-brand-700 font-semibold">{r.exchange.summary}</div>}
                          </>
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
                              onClick={(e) => { e.stopPropagation(); onReturnToStock(dev.id); }}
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
          <Pagination
            totalItems={returns.length}
            page={page}
            pageSize={pageSize}
            onPageChange={setPage}
            onPageSizeChange={(sz) => { setPageSize(sz); setPage(1); }}
          />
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
            const st = r.settlement;
            return (
              <div className="space-y-4 text-xs">
                <div className="bg-rose-50/70 border border-rose-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {d?.stockCode && <span className="font-mono font-extrabold px-2 py-0.5 rounded-md bg-brand-700 text-white">#{d.stockCode}</span>}
                      <span className="px-2.5 py-0.5 rounded-full font-bold bg-rose-600 text-white">{r.returnMethod}</span>
                      {d && <span className={`px-2 py-0.5 rounded-full font-bold ${getStatusBadgeClass(d.status)}`}>Güncel Durum: {d.status}</span>}
                    </div>
                    <div className="text-base font-extrabold text-slate-900 mt-1.5">{d ? `${d.brand} ${d.model}` : 'Cihaz'}</div>
                    <div className="text-slate-600 mt-0.5">Müşteri: <strong>{getCustomerName(r.customerId)}</strong> • {formatDateTimeTR(r.date)}</div>
                  </div>
                  <div className="sm:text-right shrink-0">
                    <div className="text-[11px] text-rose-700 font-semibold">Net Geri Alım Tutarı</div>
                    <div className="text-lg font-extrabold text-rose-700">{formatCurrencyDetail(r.currency, r.qty, r.rate, r.amountTL)}</div>
                  </div>
                </div>

                {/* Çok Parçalı Ödeme Kalemleri */}
                {st && (
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2">
                    <div className="text-[11px] font-bold uppercase text-slate-600">Ödeme & Değişim Kalemleri</div>
                    <div className="space-y-1.5">
                      {(st.cashItems || []).map((c, i) => (
                        <div key={`dc-${i}`} className="flex justify-between bg-white border border-emerald-200 rounded-lg px-3 py-2">
                          <span className="font-semibold text-emerald-800">Nakit / Döviz (Merkez Kasa Çıkış): {formatCurrencyDetail(c.currency, c.qty, c.rate, c.totalTL)}</span>
                          <span className="font-extrabold text-rose-700">-{formatTRY(c.totalTL)}</span>
                        </div>
                      ))}
                      {(st.cardItems || []).map((c, i) => (
                        <div key={`dk-${i}`} className="flex justify-between bg-white border border-brand-200 rounded-lg px-3 py-2">
                          <span className="font-semibold text-brand-800">Kart İadesi: {getAccountName(c.accountId)}</span>
                          <span className="font-extrabold text-rose-700">-{formatTRY(c.amountTL)}</span>
                        </div>
                      ))}
                      {(st.exchangeDevices || []).map((ex, i) => (
                        <div key={`de-${i}`} className="flex justify-between bg-white border border-indigo-200 rounded-lg px-3 py-2">
                          <span className="font-semibold text-indigo-800">Değişimde Verilen Cihaz: {ex.label}</span>
                          <span className="font-extrabold text-indigo-700">{formatTRY(ex.priceTL)}</span>
                        </div>
                      ))}
                      {Number(st.cariDebtTL) > 0 && (
                        <div className="flex justify-between bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                          <span className="font-semibold text-amber-900">Cariye Alacak (Müşteriye Borcumuz)</span>
                          <span className="font-extrabold text-amber-800">{formatTRY(st.cariDebtTL)}</span>
                        </div>
                      )}
                      {(st.incomingDiffItems || []).map((inc, i) => (
                        <div key={`di-${i}`} className="flex justify-between bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                          <span className="font-semibold text-emerald-800">
                            Müşteriden Alınan Fark ({inc.method === 'kart' ? getAccountName(inc.accountId) : 'Nakit - Merkez Kasa'})
                          </span>
                          <span className="font-extrabold text-emerald-700">+{formatTRY(inc.amountTL)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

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
                    ) : <div className="text-slate-400">Cihaz bilgisi bulunamadı</div>}
                  </div>
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-1">
                    <div className="text-[11px] font-bold uppercase text-slate-500">Geri Alım Notu</div>
                    <div><strong>Yöntem:</strong> {r.returnMethod}</div>
                    <div><strong>Neden:</strong> {r.reason || '-'}</div>
                  </div>
                </div>

                {/* Snapshot */}
                <div className="bg-amber-50/60 border border-amber-200 rounded-xl p-3.5 space-y-2">
                  <div className="text-[11px] font-bold uppercase text-amber-900">Geri Alım Anı Cihaz Kontrolü (Snapshot)</div>
                  <div className="flex flex-wrap items-center gap-2">
                    {d?.platform === 'iPhone' && snap.batteryHealth != null && (
                      <span className={`px-2 py-0.5 rounded-full font-bold ${getBatteryBadgeClass(snap.batteryHealth)}`}>O Anki Pil: %{snap.batteryHealth}</span>
                    )}
                    {d?.platform === 'iPhone' && snap.warrantyEnd && (
                      <span className="px-2 py-0.5 rounded-full bg-white border border-amber-200 font-semibold text-slate-700">
                        Garanti: {formatDateTR(snap.warrantyEnd)} ({calcRemainingWarranty(snap.warrantyEnd).text})
                      </span>
                    )}
                    {snap.condition && (
                      <span className="px-2 py-0.5 rounded-full bg-white border border-amber-200 font-semibold text-slate-700">Durum: {snap.condition}</span>
                    )}
                  </div>
                  {Array.isArray(snap.notes) && snap.notes.length > 0 ? (
                    <ul className="space-y-1 text-amber-950 pt-1">
                      {snap.notes.map((line, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <span className="w-4 h-4 rounded-full bg-amber-200 text-amber-900 text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5">{i + 1}</span>
                          <span>{line}</span>
                        </li>
                      ))}
                    </ul>
                  ) : <div className="text-slate-500 italic">Bu geri alım için ek kontrol notu girilmemiş.</div>}
                </div>
              </div>
            );
          })()}
        </Modal>

        {/* CİHAZ GERİ AL MODAL (ÇOK PARÇALI ÖDEME YÖNTEMİ) */}
        <Modal
          open={open}
          onClose={() => setOpen(false)}
          title="Cihaz Geri Al"
          subtitle="Satılmış cihazı stok koduyla bulun; Nakit, Kart, Cihaz ve Cari Alacak şeklinde çok parçalı ödeme yapın"
          size="xl"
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
                  onClick={() => handleStockSearch()}
                  className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-bold rounded-xl bg-brand-600 text-white hover:bg-brand-700 disabled:opacity-70 shrink-0"
                >
                  {searching ? <Spinner className="w-4 h-4 text-white" /> : <Icon name="search" className="w-4 h-4" />}
                  <span>{searching ? 'Aranıyor...' : 'Ara'}</span>
                </button>
                <ScanButton
                  title="IMEI / Seri No Barkod Okut"
                  onClick={async () => {
                    const code = await window.App.scanBarcode?.({ title: 'Geri Alınacak Cihaz IMEI / Seri No Okut' });
                    if (code) {
                      setStockQuery(code);
                      handleStockSearch(code);
                    }
                  }}
                />
              </div>

              {searchError && (
                <div className="bg-rose-50 border border-rose-300 text-rose-700 text-xs font-semibold px-3.5 py-2.5 rounded-xl">
                  ⚠ {searchError}
                </div>
              )}
            </div>

            {searching && <LoadingBanner text="Stok koduna ait satış ve cihaz bilgileri sorgulanıyor..." />}

            {foundDevice && !searching && (
              <div className="space-y-4">
                {/* Cihaz Özeti */}
                <div className="bg-brand-50/60 border border-brand-200 rounded-2xl p-4 space-y-2 text-xs">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono font-extrabold px-2 py-0.5 rounded-md bg-brand-700 text-white">#{foundDevice.stockCode}</span>
                        <span className={`px-2 py-0.5 rounded-full font-bold ${getStatusBadgeClass(foundDevice.status)}`}>{foundDevice.status}</span>
                        <span className="px-2 py-0.5 rounded-md bg-white border border-brand-200 font-bold text-brand-800">{foundDevice.region} • {foundDevice.invoiceType}</span>
                      </div>
                      <div className="text-base font-extrabold text-slate-900 mt-1">{foundDevice.brand} {foundDevice.model}</div>
                      <div className="text-slate-600">{foundDevice.platform} • {foundDevice.storage} • {foundDevice.color}</div>
                    </div>
                    <div className="text-right">
                      <div className="text-[11px] text-slate-500">Önceki Satış Tutarı</div>
                      <div className="text-base font-extrabold text-brand-800">{formatTRY(foundLastSale ? foundLastSale.totalAmountTL : foundDevice.salePriceTL)}</div>
                      {foundLastSale && <div className="text-[11px] text-slate-500">{getCustomerName(foundLastSale.customerId)} • {formatDateTR(foundLastSale.date)}</div>}
                    </div>
                  </div>
                </div>

                {/* Geri Alım Anı Cihaz Kontrolü */}
                <div className="bg-amber-50/50 border border-amber-200 rounded-2xl p-4 space-y-3">
                  <div className="text-xs font-bold uppercase text-amber-900">Geri Alım Anı Cihaz Kontrolü (Eski Kayıtlar Korunur)</div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {foundDevice.platform === 'iPhone' && (
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Güncel Pil (%)</label>
                        <input type="number" min="50" max="100" value={form.inspectBattery} onChange={(e) => setForm({ ...form, inspectBattery: e.target.value })} className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-xl" />
                      </div>
                    )}
                    {foundDevice.platform === 'iPhone' && (
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Garanti Bitiş Tarihi</label>
                        <input type="date" value={form.inspectWarrantyEnd} onChange={(e) => setForm({ ...form, inspectWarrantyEnd: e.target.value })} className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-xl" />
                      </div>
                    )}
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Cihaz Durumu</label>
                      <select value={form.inspectCondition} onChange={(e) => setForm({ ...form, inspectCondition: e.target.value })} className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-xl">
                        <option value="Sıfır">Sıfır</option>
                        <option value="İkinci El">İkinci El</option>
                        <option value="Teşhir">Teşhir</option>
                        <option value="Yenilenmiş">Yenilenmiş</option>
                      </select>
                    </div>
                  </div>

                  <div className="space-y-2 pt-1">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-semibold text-slate-700">Bu Geri Alıma Özel Notlar</label>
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
                        <span className="w-5 h-5 rounded-md bg-amber-200 text-amber-900 text-[11px] font-bold flex items-center justify-center shrink-0">{idx + 1}</span>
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

                {/* Müşteri Seçimi */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Geri Alınan Müşteri *</label>
                  <Select2
                    required
                    value={form.customerId}
                    onChange={(val) => setForm({ ...form, customerId: val })}
                    options={customers.map((c) => ({ value: c.id, label: `${c.name} (${c.phone})`, searchKey: `${c.name} ${c.tcNo || ''} ${c.phone}` }))}
                    placeholder="Müşteri seçiniz..."
                    searchPlaceholder="Müşteri adı, TC veya telefon ara..."
                  />
                </div>

                {/* ÇOK PARÇALI ÖDEME / GERİ ALIM YÖNTEMLERİ */}
                <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-bold uppercase text-slate-800">Çok Parçalı Ödeme & Değişim Kalemleri</div>
                      <div className="text-[11px] text-slate-500">Nakit, Kart, Cihaz ve Cariye Alacak seçeneklerini dilediğiniz gibi birleştirebilirsiniz.</div>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => setCashItems((prev) => [...prev, createEmptyCashOut(0)])}
                        className="px-2.5 py-1.5 text-[11px] font-bold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700"
                      >
                        + Nakit / Döviz
                      </button>
                      <button
                        type="button"
                        onClick={() => setCardItems((prev) => [...prev, createEmptyCardOut(activeCards[0]?.id || '')])}
                        className="px-2.5 py-1.5 text-[11px] font-bold rounded-lg bg-brand-600 text-white hover:bg-brand-700"
                      >
                        + Banka / Kart
                      </button>
                      <button
                        type="button"
                        onClick={() => setExchangeDevices((prev) => [...prev, createEmptyExchangeDevice()])}
                        className="px-2.5 py-1.5 text-[11px] font-bold rounded-lg bg-indigo-600 text-white hover:bg-indigo-700"
                      >
                        + Cihaz Ver (Değişim)
                      </button>
                      <button
                        type="button"
                        onClick={() => { if (!cariDebtTL) setCariDebtTL('0'); }}
                        className="px-2.5 py-1.5 text-[11px] font-bold rounded-lg bg-amber-600 text-white hover:bg-amber-700"
                      >
                        + Cariye Alacak (Borç)
                      </button>
                    </div>
                  </div>

                  {/* Nakit / Döviz Kalemleri */}
                  {cashItems.map((ci, idx) => (
                    <CurrencyAmountInput
                      key={ci.uid}
                      label={`↓ ${idx + 1}. Nakit / Döviz — Merkez Kasadan ÇIKACAK (-)`}
                      currency={ci.currency}
                      qty={ci.qty}
                      rate={ci.rate}
                      hasError={!(Number(ci.totalTL) > 0)}
                      onRemove={() => setCashItems((prev) => prev.filter((x) => x.uid !== ci.uid))}
                      onChange={({ currency, qty, rate, totalTL }) => {
                        setCashItems((prev) => prev.map((x) => (x.uid === ci.uid ? { ...x, currency, qty, rate, totalTL } : x)));
                      }}
                    />
                  ))}

                  {/* Banka / Kart İade Kalemleri */}
                  {cardItems.map((card, idx) => (
                    <div key={card.uid} className="bg-rose-50/50 border border-rose-200 rounded-xl p-3 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-rose-900">{idx + 1}. Banka / Kart — Hangi Hesaptan ÇIKACAK?</span>
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-rose-100 text-rose-700 border border-rose-300">
                            ↓ PARA ÇIKIŞI (-)
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setCardItems((prev) => prev.filter((x) => x.uid !== card.uid))}
                          className="px-2 py-0.5 text-[11px] font-bold text-rose-600 bg-white border border-rose-200 rounded-lg hover:bg-rose-50"
                        >
                          Kaldır
                        </button>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        <div className="sm:col-span-2">
                          <Select2
                            value={card.accountId}
                            onChange={(val) => setCardItems((prev) => prev.map((x) => (x.uid === card.uid ? { ...x, accountId: val } : x)))}
                            options={activeCards.map((a) => ({
                              value: a.id,
                              label: `↓ ${a.name} (${a.cardNumber}) • Bakiye: ${formatTRY(a.balance)}`,
                              searchKey: `${a.name} ${a.bankName} ${a.cardNumber}`,
                            }))}
                            placeholder="Paranın çıkacağı Banka / Kartı seçiniz..."
                            searchPlaceholder="Banka veya kart ara..."
                          />
                        </div>
                        <div>
                          <input
                            type="number"
                            min="1"
                            value={card.amountTL}
                            onChange={(e) => setCardItems((prev) => prev.map((x) => (x.uid === card.uid ? { ...x, amountTL: e.target.value } : x)))}
                            placeholder="Çıkacak Tutar (₺)"
                            className="w-full px-3 py-2 text-sm font-bold bg-white border border-slate-300 rounded-xl"
                          />
                        </div>
                      </div>
                      <div className="text-[11px] text-rose-800 font-medium">
                        ↓ Müşteriye ödeme yaptığımız için bu tutar seçili kart bakiyesinden DÜŞÜLECEK.
                      </div>
                    </div>
                  ))}

                  {/* Değişimde Verilen Cihaz(lar) */}
                  {exchangeDevices.map((ex, idx) => (
                    <div key={ex.uid} className="bg-indigo-50/50 border border-indigo-200 rounded-xl p-3 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-indigo-900">{idx + 1}. Değişimde Verilecek Cihaz (Stoktan)</span>
                        <button
                          type="button"
                          onClick={() => setExchangeDevices((prev) => prev.filter((x) => x.uid !== ex.uid))}
                          className="px-2 py-0.5 text-[11px] font-bold text-rose-600 bg-white border border-rose-200 rounded-lg hover:bg-rose-50"
                        >
                          Kaldır
                        </button>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        <div className="sm:col-span-2">
                          <Select2
                            value={ex.deviceId}
                            onChange={(val) => {
                              const picked = inStockDevices.find((d) => d.id === val);
                              setExchangeDevices((prev) =>
                                prev.map((x) => (x.uid === ex.uid ? { ...x, deviceId: val, priceTL: picked?.salePriceTL || x.priceTL } : x))
                              );
                            }}
                            options={inStockDevices.map((d) => ({
                              value: d.id,
                              label: `#${d.stockCode} — ${d.brand} ${d.model} (${d.storage}) • ${formatTRY(d.salePriceTL)}`,
                              searchKey: `${d.stockCode} #${d.stockCode} ${d.imei} ${d.serialNo} ${d.brand} ${d.model}`,
                            }))}
                            placeholder="Stok kodu veya model ara..."
                            searchPlaceholder="Stok kodu yazın..."
                          />
                        </div>
                        <div>
                          <input
                            type="number"
                            min="1"
                            value={ex.priceTL}
                            onChange={(e) => setExchangeDevices((prev) => prev.map((x) => (x.uid === ex.uid ? { ...x, priceTL: e.target.value } : x)))}
                            placeholder="Veriliş Fiyatı (₺)"
                            className="w-full px-3 py-2 text-sm font-bold bg-white border border-slate-300 rounded-xl"
                          />
                        </div>
                      </div>
                    </div>
                  ))}

                  {/* Cariye Alacak (Müşteriye Borç) */}
                  {cariDebtTL !== '' && (
                    <div className="bg-amber-50 border border-amber-300 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="text-xs text-amber-950">
                        <div className="font-bold">Cariye Alacak Kaydı (Müşteriye Borcumuz)</div>
                        <div className="text-[11px]">Kasadan çıkış olmaz, müşteri carisine borcumuz yazılır.</div>
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          min="0"
                          value={cariDebtTL}
                          onChange={(e) => setCariDebtTL(e.target.value)}
                          placeholder="Tutar (₺)"
                          className="w-36 px-3 py-1.5 text-sm font-bold bg-white border border-amber-300 rounded-xl"
                        />
                        <button
                          type="button"
                          onClick={() => setCariDebtTL('')}
                          className="px-2 py-1.5 text-[11px] font-bold text-rose-600 bg-white border border-rose-200 rounded-lg hover:bg-rose-50"
                        >
                          Kaldır
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Müşteriden Alınan Fark (Değişimde verilen cihaz daha pahalıysa) */}
                  {exchangeDevices.length > 0 && (
                    <div className="border-t border-slate-200 pt-3 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-emerald-800">
                            Verilen cihaz daha pahalıysa müşteriden alınan fark:
                          </span>
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-100 text-emerald-800 border border-emerald-300">
                            ↑ PARA GİRİŞİ (+)
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setIncomingDiffItems((prev) => [...prev, createEmptyDiffIn(activeBankPosCards[0]?.id || '')])}
                          className="px-2.5 py-1 text-[11px] font-bold rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-300 hover:bg-emerald-100"
                        >
                          + Müşteriden Fark Ekle
                        </button>
                      </div>
                      {incomingDiffItems.map((inc, idx) => (
                        <div key={inc.uid} className="bg-emerald-50/60 border border-emerald-200 rounded-xl p-2.5 grid grid-cols-1 sm:grid-cols-4 gap-2 items-center">
                          <select
                            value={inc.method}
                            onChange={(e) => setIncomingDiffItems((prev) => prev.map((x) => (x.uid === inc.uid ? { ...x, method: e.target.value } : x)))}
                            className="px-2.5 py-2 text-xs font-semibold bg-white border border-slate-300 rounded-xl"
                          >
                            <option value="nakit">Nakit (Merkez Kasa)</option>
                            <option value="kart">Banka / POS</option>
                          </select>
                          {inc.method === 'kart' ? (
                            <select
                              value={inc.accountId}
                              onChange={(e) => setIncomingDiffItems((prev) => prev.map((x) => (x.uid === inc.uid ? { ...x, accountId: e.target.value } : x)))}
                              className="px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-xl"
                            >
                              <option value="">Kart seçin...</option>
                              {activeBankPosCards.map((a) => (
                                <option key={a.id} value={a.id}>{a.name}</option>
                              ))}
                            </select>
                          ) : (
                            <div className="text-xs text-emerald-800 font-semibold px-2">Merkez Kasa girişi</div>
                          )}
                          <input
                            type="number"
                            min="1"
                            value={inc.amountTL}
                            onChange={(e) => setIncomingDiffItems((prev) => prev.map((x) => (x.uid === inc.uid ? { ...x, amountTL: e.target.value } : x)))}
                            placeholder="Alınan Fark (₺)"
                            className="px-3 py-2 text-xs font-bold bg-white border border-slate-300 rounded-xl"
                          />
                          <button
                            type="button"
                            onClick={() => setIncomingDiffItems((prev) => prev.filter((x) => x.uid !== inc.uid))}
                            className="px-2.5 py-2 text-[11px] font-bold text-rose-600 bg-white border border-rose-200 rounded-xl hover:bg-rose-50"
                          >
                            Kaldır
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Canlı Özet Bandı */}
                  <div className="bg-slate-900 text-white rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div>
                      <div className="text-[10px] uppercase text-slate-300">Seçili Yöntem</div>
                      <div className="font-bold text-sm">{derivedMethodLabel}</div>
                    </div>
                    <div className="flex flex-wrap items-center gap-4">
                      {totalIncomingDiffTL > 0 && (
                        <div className="text-right">
                          <div className="text-[10px] text-emerald-300">Müşteriden Alınan Fark</div>
                          <div className="font-extrabold text-emerald-300">+{formatTRY(totalIncomingDiffTL)}</div>
                        </div>
                      )}
                      <div className="text-right">
                        <div className="text-[10px] text-rose-200">Net Geri Alım Değeri</div>
                        <div className="text-base font-extrabold">{formatTRY(netBuybackValueTL)}</div>
                      </div>
                    </div>
                  </div>
                </div>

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
