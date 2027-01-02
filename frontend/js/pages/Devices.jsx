(function () {
  const { useState, useMemo, useEffect } = React;
  const {
    formatTRY,
    formatDateTR,
    formatDateTimeTR,
    formatCurrencyDetail,
    generateStockCode,
    calcRemainingWarranty,
    getBatteryBadgeClass,
    getStatusBadgeClass,
    getSaleMethodLabel,
    formatPhoneTR,
    normalizePhoneDigits,
    normalizeTcNo,
    findCustomerByPhone,
    DEVICE_REGIONS,
    DEVICE_INVOICE_TYPES,
  } = window.App.Utils;
  const { Icon, Spinner, Modal, Pagination, ScanButton, Select2, CurrencyAmountInput } = window.App.Components;

  function getNowDateTimeLocal() {
    const now = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(now.getHours())}:${pad(now.getMinutes())}`;
  }

  function formatDateTimeLocalTR(dtLocal) {
    if (!dtLocal) return '-';
    const [datePart, timePart] = dtLocal.split('T');
    if (!datePart) return dtLocal;
    const [y, m, d] = datePart.split('-');
    return `${d}.${m}.${y} ${timePart || '00:00'}`;
  }

  function DevicesPage({ category, devices, allDevices, customers, sales = [], returns = [], accounts = [], catalog, initialFilter, onAddDevice, onEditDevice, onDeleteDevice, securityPin = '1234', onQuickAddCustomer, onGoToDataCenter, openAddTrigger, onConsumeTrigger }) {
    const isPhone = category === 'telefon';
    const title = isPhone ? 'Telefonlar' : 'Tabletler';

    const [search, setSearch] = useState('');
    const [searchLoading, setSearchLoading] = useState(false);
    const [platformFilter, setPlatformFilter] = useState('all'); // all | iPhone | Android

    useEffect(() => {
      if (!search.trim()) {
        setSearchLoading(false);
        return;
      }
      setSearchLoading(true);
      const t = setTimeout(() => setSearchLoading(false), 260);
      return () => clearTimeout(t);
    }, [search]);
    const [statusFilter, setStatusFilter] = useState(initialFilter?.status || 'all');
    const [conditionFilter, setConditionFilter] = useState('all'); // all | Sıfır | İkinci El | Teşhir | Yenilenmiş
    const [regionFilter, setRegionFilter] = useState('all');
    const [invoiceFilter, setInvoiceFilter] = useState('all');
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(25);
    const [detailDevice, setDetailDevice] = useState(null);
    const [addOpen, setAddOpen] = useState(false);
    const [editingDeviceId, setEditingDeviceId] = useState(null);
    const [deletePinDevice, setDeletePinDevice] = useState(null);
    const [deletePinInput, setDeletePinInput] = useState('');
    const [deletePinError, setDeletePinError] = useState('');

    const requestDeleteDevice = async (e, dev) => {
      e.stopPropagation();
      if (!onDeleteDevice) return;
      if (dev.status === 'Satıldı') {
        if (window.App.confirm) {
          await window.App.confirm({
            title: 'Satılmış Cihaz Silinemez',
            message: `#${dev.stockCode} (${dev.brand} ${dev.model}) şu an "Satıldı" durumunda olduğu için silinemez. Önce Cihaz Geri Al işlemi yapmalısınız.`,
            confirmText: 'Anladım',
            cancelText: 'Kapat',
            tone: 'rose',
          });
        }
        return;
      }

      const paySrc = dev.purchasePaymentAccountId;
      const refundNote = paySrc === 'devir'
        ? 'Mevcut Stok / Devir — kasa/kart bakiyesi etkilenmez.'
        : paySrc === 'borc'
        ? 'Veresiye alış — müşteriye yazılan borç otomatik düşer.'
        : `${accounts.find((a) => a.id === paySrc)?.name || 'Kasa'} hesabına +${formatTRY(dev.purchasePriceTL)} geri iade edilir.`;

      if (window.App.confirm) {
        const ok = await window.App.confirm({
          title: 'Cihaz Silme Onayı (Soft Delete)',
          message: 'Bu cihaz stoktan pasife alınacaktır (Soft Delete). Devam ettiğinizde yönetici güvenlik şifresi istenecektir.',
          confirmText: 'Devam Et (Şifre Gir)',
          tone: 'rose',
          details: [
            { label: 'Cihaz', value: `${dev.brand} ${dev.model} (#${dev.stockCode})` },
            { label: 'IMEI / Seri', value: dev.imei || dev.serialNo || '-' },
            { label: 'Alış Tutarı', value: formatTRY(dev.purchasePriceTL) },
            { label: 'Finans Etkisi', value: refundNote },
          ],
        });
        if (!ok) return;
      }

      setDeletePinInput('');
      setDeletePinError('');
      setDeletePinDevice(dev);
    };

    const handleDeletePinConfirm = (e) => {
      e.preventDefault();
      if (deletePinInput.trim() !== String(securityPin)) {
        setDeletePinError('Hatalı yönetici güvenlik şifresi! Lütfen tekrar deneyin.');
        return;
      }
      const target = deletePinDevice;
      setDeletePinDevice(null);
      setDeletePinInput('');
      setDeletePinError('');
      if (target && onDeleteDevice) {
        onDeleteDevice(target.id);
      }
    };
    const [quickCustOpen, setQuickCustOpen] = useState(false);
    const [quickCustName, setQuickCustName] = useState('');
    const [quickCustTc, setQuickCustTc] = useState('');
    const [quickCustPhone, setQuickCustPhone] = useState('');
    const [quickCustType, setQuickCustType] = useState('Bireysel');
    const [quickCustSaving, setQuickCustSaving] = useState(false);
    const [quickCustError, setQuickCustError] = useState('');

    const handleQuickCustomerSave = () => {
      if (!quickCustName.trim() || quickCustSaving || !onQuickAddCustomer) return;
      const digits = normalizePhoneDigits(quickCustPhone);
      if (digits.length !== 11) {
        setQuickCustError('Geçerli 11 haneli telefon numarası girin (Örn: 0505 712 88 31).');
        return;
      }
      setQuickCustError('');
      setQuickCustSaving(true);
      const formatted = formatPhoneTR(digits);

      setTimeout(() => {
        const dup = findCustomerByPhone(customers, formatted);
        if (dup) {
          setQuickCustSaving(false);
          setQuickCustError(`Bu telefon numarası zaten kayıtlı: ${dup.name} (${formatPhoneTR(dup.phone)}). Kayıt eklenmedi.`);
          return;
        }
        const created = onQuickAddCustomer({
          name: quickCustName.trim(),
          tcNo: normalizeTcNo(quickCustTc),
          phone: formatted,
          type: quickCustType,
        });
        setForm((prev) => ({ ...prev, purchasedFromId: created.id }));
        setQuickCustName('');
        setQuickCustTc('');
        setQuickCustPhone('');
        setQuickCustType('Bireysel');
        setQuickCustSaving(false);
        setQuickCustOpen(false);
      }, 450);
    };

    useEffect(() => {
      setPage(1);
    }, [search, platformFilter, statusFilter, regionFilter, invoiceFilter, category]);

    useEffect(() => {
      if (initialFilter?.status) setStatusFilter(initialFilter.status);
    }, [initialFilter]);

    useEffect(() => {
      if (openAddTrigger > 0) {
        setAddOpen(true);
        if (onConsumeTrigger) onConsumeTrigger();
      }
    }, [openAddTrigger]);

    // Form state
    const makeEmptyForm = () => ({
      platform: 'Android',
      brand: '',
      customBrand: '',
      model: '',
      customModel: '',
      color: '',
      customColor: '',
      ram: '',
      customRam: '',
      storage: '',
      customStorage: '',
      stockCodeManual: '',
      imei: '',
      imei2: '',
      serialNo: '',
      condition: 'Sıfır',
      stockStatus: 'Stokta',
      region: 'Yurt İçi',
      invoiceType: 'AF',
      batteryHealth: '100',
      warrantyEnd: '',
      purchasedFromId: customers[0]?.id || '',
      purchasePaymentAccountId: accounts[0]?.id || 'acc-merkez',
      purchaseCurrency: 'TL',
      purchaseQty: 1,
      purchaseRate: 0,
      purchasePriceTL: 0,
      salePriceTL: '',
      notes: [''],
      purchaseDateTime: getNowDateTimeLocal(),
    });
    const [form, setForm] = useState(makeEmptyForm);

    const stockCodePreview = useMemo(
      () => generateStockCode(isPhone ? form.imei : form.serialNo, allDevices, editingDeviceId),
      [isPhone, form.imei, form.serialNo, allDevices, editingDeviceId]
    );

    const openCreateModal = () => {
      setEditingDeviceId(null);
      setForm(makeEmptyForm());
      setAddOpen(true);
    };

    const openEditModal = (d) => {
      const noteLines = Array.isArray(d.notes) && d.notes.length > 0
        ? [...d.notes]
        : (d.note ? String(d.note).split('\n').map((s) => s.trim()).filter(Boolean) : ['']);
      setEditingDeviceId(d.id);
      setForm({
        platform: d.platform || 'iPhone',
        brand: d.brand || '',
        customBrand: '',
        model: d.model || '',
        customModel: '',
        color: d.color === '-' ? '' : (d.color || ''),
        customColor: '',
        ram: d.ram || '',
        customRam: '',
        storage: d.storage === '-' ? '' : (d.storage || ''),
        customStorage: '',
        stockCodeManual: d.stockCode || '',
        imei: d.imei === '-' ? '' : (d.imei || ''),
        imei2: d.imei2 || '',
        serialNo: d.serialNo === '-' ? '' : (d.serialNo || ''),
        condition: d.condition || 'İkinci El',
        stockStatus: d.status || 'Stokta',
        region: d.region || 'Yurt İçi',
        invoiceType: d.invoiceType || 'MF',
        batteryHealth: d.batteryHealth != null ? String(d.batteryHealth) : '',
        warrantyEnd: d.warrantyEnd || '',
        purchasedFromId: d.purchasedFromId || '',
        purchasePaymentAccountId: d.purchasePaymentAccountId || accounts[0]?.id || 'acc-merkez',
        purchaseCurrency: d.purchaseCurrency || 'TL',
        purchaseQty: d.purchaseQty || 1,
        purchaseRate: d.purchaseCurrency === 'TL' ? (d.purchasePriceTL || 0) : (d.purchaseRate || 0),
        purchasePriceTL: d.purchasePriceTL || 0,
        salePriceTL: d.salePriceTL || '',
        notes: noteLines.length > 0 ? noteLines : [''],
        purchaseDateTime: d.purchaseDate && d.purchaseDate.includes('T') ? d.purchaseDate.slice(0, 16) : getNowDateTimeLocal(),
      });
      setAddOpen(true);
    };

    const effectiveStockCode = form.stockCodeManual.trim() || stockCodePreview.code;

    // Pull Brands, Models, Colors, Storages dynamically from Veri Merkezi (catalog)
    const availableBrands = useMemo(() => {
      return (catalog?.brands || []).filter((b) => b.platform === form.platform);
    }, [catalog, form.platform]);

    const selectedBrandObj = useMemo(() => {
      return availableBrands.find((b) => b.name === form.brand) || null;
    }, [availableBrands, form.brand]);

    const availableModels = useMemo(() => {
      const allModels = catalog?.models || [];
      return allModels.filter((m) => {
        if (m.platform !== form.platform) return false;
        if (m.category && m.category !== category) return false;
        if (selectedBrandObj && m.brandId !== selectedBrandObj.id) return false;
        return true;
      });
    }, [catalog, form.platform, category, selectedBrandObj]);

    const availableColors = catalog?.colors || [];
    const availableRams = catalog?.rams || [];
    const availableStorages = catalog?.storages || [];

    // Ensure current edited device's value is always present in Select2 options (even if not in Veri Merkezi)
    const ensureOpt = (opts, currentVal) => {
      if (!currentVal || currentVal === '-' || currentVal === 'Özel Model...' || currentVal === 'Özel Renk...') return opts;
      if (opts.some((o) => o.value === currentVal)) return opts;
      return [{ value: currentVal, label: currentVal }, ...opts];
    };
    const editSyncKey = `${editingDeviceId || 'new'}-${addOpen ? 'open' : 'closed'}-${form.platform}-${form.brand}`;

    const filtered = useMemo(() => {
      return devices.filter((d) => {
        if (platformFilter !== 'all' && d.platform !== platformFilter) return false;
        if (statusFilter !== 'all' && d.status !== statusFilter) return false;
        if (conditionFilter !== 'all' && (d.condition || 'İkinci El') !== conditionFilter) return false;
        if (regionFilter !== 'all' && d.region !== regionFilter) return false;
        if (invoiceFilter !== 'all' && d.invoiceType !== invoiceFilter) return false;
        if (search.trim()) {
          const q = search.toLowerCase();
          const hay = `${d.brand} ${d.model} ${d.imei || ''} ${d.serialNo || ''} ${d.stockCode} ${d.color} ${d.storage}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });
    }, [devices, platformFilter, statusFilter, conditionFilter, regionFilter, invoiceFilter, search]);

    const totals = useMemo(() => {
      const purchaseTotal = filtered.reduce((s, d) => s + (Number(d.purchasePriceTL) || 0), 0);
      const saleTotal = filtered.reduce((s, d) => s + (Number(d.salePriceTL) || 0), 0);
      return {
        count: filtered.length,
        purchaseTotal,
        saleTotal,
        margin: saleTotal - purchaseTotal,
      };
    }, [filtered]);

    const customerMap = useMemo(() => new Map(customers.map((c) => [c.id, c])), [customers]);
    const accountMap = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);
    const getCustomerName = (id) => (customerMap.get(id) || { name: '-' }).name;
    const getAccountName = (id) => {
      const a = accountMap.get(id);
      return a ? `${a.name} (${a.cardNumber})` : 'Kart';
    };

    const formatSaleCardDetail = (s) => {
      if (Array.isArray(s.cardPayments) && s.cardPayments.length > 0) {
        const parts = s.cardPayments
          .filter((cp) => Number(cp.amountTL) > 0)
          .map((cp) => {
            const gross = Number(cp.amountTL) || 0;
            const comm = Math.max(0, Number(cp.commissionTL) || 0);
            const net = Math.max(0, Math.round((gross - comm) * 100) / 100);
            return comm > 0
              ? `${getAccountName(cp.accountId)}: ${formatTRY(gross)} (Komisyon: -${formatTRY(comm)} • Net: ${formatTRY(net)})`
              : `${getAccountName(cp.accountId)}: ${formatTRY(gross)}`;
          });
        return parts.length > 0 ? ` • Kart: ${parts.join(', ')}` : '';
      }
      if (s.cardAmountTL > 0) {
        return ` • Kart (${getAccountName(s.cardAccountId)}): ${formatTRY(s.cardAmountTL)}`;
      }
      return '';
    };

    // Build complete multi-cycle device history (by deviceId or matching IMEI)
    const detailHistory = useMemo(() => {
      if (!detailDevice) return { purchases: [], deviceSales: [], deviceReturns: [], timeline: [] };

      const matchingIds = new Set(
        allDevices
          .filter((d) => d.id === detailDevice.id || (detailDevice.imei && detailDevice.imei !== '-' && d.imei === detailDevice.imei))
          .map((d) => d.id)
      );

      // Purchases: use explicit purchaseHistory if present, else synthesize from matching device records
      let purchases = [];
      if (detailDevice.purchaseHistory && detailDevice.purchaseHistory.length > 0) {
        purchases = detailDevice.purchaseHistory;
      } else {
        purchases = allDevices
          .filter((d) => matchingIds.has(d.id))
          .map((d) => ({
            id: 'p-' + d.id,
            date: d.purchaseDate,
            fromCustomerId: d.purchasedFromId,
            region: d.region,
            invoiceType: d.invoiceType,
            currency: d.purchaseCurrency,
            qty: d.purchaseQty,
            rate: d.purchaseRate,
            amountTL: d.purchasePriceTL,
            note: d.note,
          }));
      }

      const deviceSales = sales.filter((s) => matchingIds.has(s.deviceId));
      const deviceReturns = returns.filter((r) => matchingIds.has(r.deviceId));

      const timeline = [
        ...purchases.map((p, idx) => ({
          type: 'purchase',
          orderLabel: `${idx + 1}. Alış`,
          date: p.date,
          customerName: getCustomerName(p.fromCustomerId),
          amountTL: p.amountTL,
          detail: formatCurrencyDetail(p.currency, p.qty, p.rate, p.amountTL),
          badges: [p.region, p.invoiceType].filter(Boolean),
          snapshot: {
            batteryHealth: p.batteryHealth != null ? p.batteryHealth : detailDevice.batteryHealth,
            warrantyEnd: p.warrantyEnd !== undefined ? p.warrantyEnd : detailDevice.warrantyEnd,
            condition: p.condition || detailDevice.condition,
            notes: Array.isArray(p.notes) && p.notes.length > 0 ? p.notes : (p.note ? String(p.note).split('\n').filter(Boolean) : []),
          },
          note: p.note,
        })),
        ...deviceSales.map((s, idx) => ({
          type: 'sale',
          orderLabel: `${idx + 1}. Satış`,
          date: s.date,
          customerName: getCustomerName(s.customerId),
          amountTL: s.totalAmountTL,
          profitTL: s.totalAmountTL - s.purchaseCostTL,
          detail: `${s.methodLabel || getSaleMethodLabel(s.method)}${s.cashAmountTL > 0 ? ` • Nakit: ${formatCurrencyDetail(s.cashCurrency, s.cashQty, s.cashRate, s.cashAmountTL)}` : ''}${formatSaleCardDetail(s)}${s.tradeInDevices?.length ? ` • Takas: ${s.tradeInDevices.map((t) => t.label).join(', ')}` : ''}`,
          badges: [s.methodLabel || getSaleMethodLabel(s.method)],
          snapshot: s.deviceSnapshot || null,
          note: s.note,
        })),
        ...deviceReturns.map((r, idx) => ({
          type: 'return',
          orderLabel: `${idx + 1}. Geri Alım`,
          date: r.date,
          customerName: getCustomerName(r.customerId),
          amountTL: r.amountTL,
          detail: `${r.returnMethod}${r.refundAccountId ? ` (${getAccountName(r.refundAccountId)})` : ''} • ${formatCurrencyDetail(r.currency, r.qty, r.rate, r.amountTL)}${r.exchange?.summary ? ` • ${r.exchange.summary}` : ''}`,
          badges: [r.returnMethod, `Durum: ${r.stockAction}`],
          snapshot: r.deviceSnapshot || null,
          note: r.reason,
        })),
      ].sort((a, b) => new Date(b.date) - new Date(a.date));

      return { purchases, deviceSales, deviceReturns, timeline };
    }, [detailDevice, allDevices, sales, returns, customers, accounts]);

    const handleSubmit = async (e) => {
      e.preventDefault();
      const finalBrand = form.platform === 'iPhone'
        ? 'Apple'
        : (form.brand === 'Özel Marka...' ? form.customBrand.trim() : form.brand.trim());
      const finalModel = form.model === 'Özel Model...' ? form.customModel.trim() : form.model.trim();
      const finalColor = form.color === 'Özel Renk...' ? form.customColor.trim() : form.color.trim();
      const finalRam = form.ram === 'Özel RAM...' ? form.customRam.trim() : form.ram.trim();
      const finalStorage = form.storage === 'Özel Hafıza...' ? form.customStorage.trim() : form.storage.trim();
      const isDevir = form.purchasePaymentAccountId === 'devir';
      if (!finalBrand || !finalModel || !effectiveStockCode || (!isDevir && !form.purchasedFromId)) return;

      if (window.App.confirm) {
        const custObj = customers.find((c) => c.id === form.purchasedFromId);
        const payLabel = form.purchasePaymentAccountId === 'borc'
          ? 'Müşteriye Borç (Veresiye)'
          : form.purchasePaymentAccountId === 'devir'
          ? 'Mevcut Stok / Devir (Kasadan Para Çıkmaz)'
          : (accounts.find((a) => a.id === form.purchasePaymentAccountId)?.name || 'Merkez Kasa');
        const ok = await window.App.confirm({
          title: editingDeviceId ? 'Cihaz Güncellemesini Onayla' : 'Yeni Cihaz Alışını Onayla',
          message: editingDeviceId
            ? 'Cihaz bilgileri güncellenecektir.'
            : isDevir
            ? 'Cihaz mevcut stok (devir) olarak eklenecek; kasa/kart bakiyesinden para düşülmeyecek ve borç yazılmayacaktır.'
            : 'Cihaz stoğa eklenecek ve alış bedeli seçili kasa/kart veya cari borç hesabına işlenecektir.',
          confirmText: editingDeviceId ? 'Güncelle' : 'Stoğa Ekle',
          details: [
            { label: 'Cihaz', value: `${finalBrand} ${finalModel} (#${effectiveStockCode})` },
            { label: 'Alınan Müşteri', value: custObj?.name || (isDevir ? 'Mevcut Stok / Devir' : '-') },
            { label: 'Alış Fiyatı', value: formatTRY(form.purchasePriceTL) },
            { label: 'Ödeme Kaynağı', value: payLabel },
          ],
        });
        if (!ok) return;
      }

      const payload = {
        category,
        platform: form.platform,
        brand: finalBrand,
        model: finalModel,
        ram: finalRam || '',
        storage: finalStorage || '-',
        color: finalColor || '-',
        imei: isPhone ? (form.imei.trim() || '-') : '',
        imei2: isPhone ? form.imei2.trim() : '',
        serialNo: form.serialNo.trim() || '-',
        stockCode: effectiveStockCode,
        condition: form.condition,
        region: form.region,
        invoiceType: form.invoiceType,
        batteryHealth: form.platform === 'iPhone' ? Number(form.batteryHealth) || null : null,
        warrantyEnd: form.warrantyEnd || null,
        status: form.stockStatus || 'Stokta',
        purchasedFromId: form.purchasedFromId,
        purchasePaymentAccountId: form.purchasePaymentAccountId,
        purchaseCurrency: form.purchaseCurrency,
        purchaseQty: Number(form.purchaseQty) || 1,
        purchaseRate: Number(form.purchaseRate) || 0,
        purchasePriceTL: Number(form.purchasePriceTL) || 0,
        salePriceTL: Number(form.salePriceTL) || 0,
        purchaseDate: form.purchaseDateTime || getNowDateTimeLocal(),
        notes: (form.notes || []).map((n) => n.trim()).filter(Boolean),
        note: (form.notes || []).map((n) => n.trim()).filter(Boolean).join('\n'),
      };

      if (editingDeviceId && onEditDevice) {
        onEditDevice(editingDeviceId, payload);
      } else {
        onAddDevice({ id: 'dev-' + Date.now(), ...payload });
      }
      setEditingDeviceId(null);
      setForm(makeEmptyForm());
      setAddOpen(false);
    };

    return (
      <div className="space-y-4">
        {/* TOP CONTROLS */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            {/* Android / iPhone + Sıfır / 2. El Hızlı Filtre Sekmeleri */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex bg-slate-100 p-1 rounded-xl">
                {[
                  { id: 'all', label: `Tümü (${devices.length})` },
                  { id: 'iPhone', label: isPhone ? 'iPhone' : 'iPad (Apple)' },
                  { id: 'Android', label: 'Android' },
                ].map((t) => (
                  <button
                    key={t.id}
                    onClick={() => { setPlatformFilter(t.id); setPage(1); }}
                    className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition ${
                      platformFilter === t.id ? 'bg-white text-brand-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <div className="inline-flex bg-slate-100 p-1 rounded-xl">
                {[
                  { id: 'all', label: 'Tümü' },
                  { id: 'Sıfır', label: `Sıfır (${devices.filter((d) => d.condition === 'Sıfır').length})` },
                  { id: 'İkinci El', label: `2. El (${devices.filter((d) => (d.condition || 'İkinci El') === 'İkinci El').length})` },
                ].map((c) => (
                  <button
                    key={c.id}
                    onClick={() => { setConditionFilter(c.id); setPage(1); }}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition ${
                      conditionFilter === c.id
                        ? (c.id === 'İkinci El' ? 'bg-amber-600 text-white shadow-xs' : c.id === 'Sıfır' ? 'bg-emerald-600 text-white shadow-xs' : 'bg-white text-brand-700 shadow-xs')
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
            </div>

            <button
              onClick={openCreateModal}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-xl bg-brand-600 text-white hover:bg-brand-700 transition"
            >
              <Icon name="plus" className="w-4 h-4" />
              <span>Yeni {isPhone ? 'Telefon' : 'Tablet'} Ekle</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
            <div className="sm:col-span-2 flex items-center gap-2">
              <div className="relative flex-1">
                <span className="absolute left-3 top-2.5 text-slate-400">
                  {searchLoading ? <Spinner className="w-4 h-4 text-brand-600" /> : <Icon name="search" className="w-4 h-4" />}
                </span>
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={isPhone ? 'Model, IMEI, stok kodu veya renk ara...' : 'Model, Seri No, stok kodu veya renk ara...'}
                  className="w-full pl-9 pr-20 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-500 focus:bg-white"
                />
                {searchLoading && (
                  <span className="absolute right-3 top-2.5 text-[11px] font-semibold text-brand-600">Aranıyor...</span>
                )}
              </div>
              <ScanButton
                title={isPhone ? 'IMEI / Barkod Okutarak Ara' : 'Seri No / Barkod Okutarak Ara'}
                onClick={async () => {
                  const code = await window.App.scanBarcode?.({ title: isPhone ? 'IMEI / Barkod ile Ara' : 'Seri No ile Ara' });
                  if (code) setSearch(code);
                }}
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-500"
            >
              <option value="all">Tüm Durumlar</option>
              <option value="Stokta">Stokta</option>
              <option value="Satıldı">Satıldı</option>
            </select>

            <select
              value={regionFilter}
              onChange={(e) => setRegionFilter(e.target.value)}
              className="px-3 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-500"
            >
              <option value="all">Yurt İçi / Yurt Dışı</option>
              {DEVICE_REGIONS.map((r) => (
                <option key={r.id} value={r.id}>{r.label}</option>
              ))}
            </select>

            <select
              value={invoiceFilter}
              onChange={(e) => { setInvoiceFilter(e.target.value); setPage(1); }}
              className="px-3 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-500"
            >
              <option value="all">Alış Tipi (Tümü)</option>
              {DEVICE_INVOICE_TYPES.map((t) => (
                <option key={t.id} value={t.id}>{t.label}</option>
              ))}
            </select>
          </div>
        </div>

        {/* DESKTOP TABLE WITH BOTTOM TOTAL VALUE ROW */}
        <div className="hidden md:block bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-slate-500 text-xs uppercase border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 font-semibold">Stok Kodu</th>
                  <th className="px-4 py-3 font-semibold">Cihaz / Platform</th>
                  <th className="px-4 py-3 font-semibold">{isPhone ? 'IMEI / Seri No' : 'Seri No'}</th>
                  <th className="px-4 py-3 font-semibold">Pil & Garanti</th>
                  <th className="px-4 py-3 font-semibold">Kaynak / Müşteri</th>
                  <th className="px-4 py-3 font-semibold">Durum</th>
                  <th className="px-4 py-3 font-semibold text-right">Alış Değeri</th>
                  <th className="px-4 py-3 font-semibold text-right">Satış Değeri</th>
                  <th className="px-4 py-3 font-semibold text-right">İşlem</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.slice((page - 1) * pageSize, page * pageSize).map((d) => {
                  const warranty = d.warrantyEnd ? calcRemainingWarranty(d.warrantyEnd) : null;
                  return (
                    <tr
                      key={d.id}
                      onDoubleClick={() => setDetailDevice(d)}
                      className="clickable-row"
                      title="Detay için çift tıklayın"
                    >
                      <td className="px-4 py-3">
                        <span className="inline-flex px-2.5 py-1 rounded-lg bg-slate-100 text-slate-800 font-mono text-xs font-bold">
                          #{d.stockCode}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-900">{d.brand} {d.model}</div>
                        <div className="text-xs text-slate-500 flex items-center gap-1.5 mt-0.5">
                          <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${d.platform === 'iPhone' ? 'bg-slate-800 text-white' : 'bg-emerald-100 text-emerald-800'}`}>
                            {d.platform === 'iPhone' ? (isPhone ? 'iPhone' : 'iPad') : 'Android'}
                          </span>
                          <span>{d.ram ? `${d.ram} RAM • ` : ''}{d.storage} • {d.color} • {d.condition}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-600">
                        {isPhone ? (
                          <>
                            <div>{d.imei}</div>
                            {d.imei2 && <div className="text-[11px] text-slate-400">2: {d.imei2}</div>}
                          </>
                        ) : (
                          <div>{d.serialNo || d.imei || '-'}</div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="space-y-1">
                          {d.platform === 'iPhone' && (
                            <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-semibold ${getBatteryBadgeClass(d.batteryHealth)}`}>
                              Pil %{d.batteryHealth || '-'}
                            </span>
                          )}
                          {warranty ? (
                            <div className={`text-[11px] font-medium ${
                              warranty.status === 'active' ? 'text-emerald-700' : warranty.status === 'warning' ? 'text-amber-700' : 'text-slate-400'
                            }`}>
                              {warranty.text}
                              {d.warrantyEnd && <span className="text-slate-400"> ({formatDateTR(d.warrantyEnd)})</span>}
                            </div>
                          ) : (
                            d.platform !== 'iPhone' && <span className="text-xs text-slate-400">Garanti Yok</span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap items-center gap-1">
                          <span className={`inline-flex px-2 py-0.5 rounded-md text-[11px] font-bold border ${d.region === 'Yurt İçi' ? 'bg-sky-50 text-sky-700 border-sky-200' : 'bg-purple-50 text-purple-700 border-purple-200'}`}>
                            {d.region || '-'}
                          </span>
                          {d.invoiceType && (
                            <span className={`inline-flex px-2 py-0.5 rounded-md text-[11px] font-bold border ${
                              d.invoiceType === 'MF'
                                ? 'bg-amber-50 text-amber-800 border-amber-200'
                                : d.invoiceType === 'Eski Pasaport Kayıtlı'
                                ? 'bg-purple-50 text-purple-800 border-purple-200'
                                : 'bg-brand-50 text-brand-700 border-brand-200'
                            }`}>
                              {d.invoiceType === 'Eski Pasaport Kayıtlı' ? 'Eski Pasaport' : d.invoiceType}
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-600 mt-1">{getCustomerName(d.purchasedFromId)}</div>
                      </td>
                      <td className="px-4 py-3">
                        <span className={`inline-flex px-2.5 py-1 rounded-full text-xs font-semibold ${getStatusBadgeClass(d.status)}`}>
                          {d.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="font-bold text-slate-900">{formatTRY(d.purchasePriceTL)}</div>
                        {d.purchaseCurrency !== 'TL' && (
                          <div className="text-[11px] text-brand-600 font-medium">
                            {d.purchaseQty} {d.purchaseCurrency} × {d.purchaseRate}₺
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-bold text-brand-700">
                        {formatTRY(d.salePriceTL)}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap space-x-1">
                        <button
                          type="button"
                          onClick={(e) => { e.stopPropagation(); openEditModal(d); }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 text-slate-600 hover:bg-brand-50 hover:text-brand-700 hover:border-brand-200"
                          title="Cihazı Düzenle"
                        >
                          <Icon name="edit" className="w-3.5 h-3.5" />
                        </button>
                        {onDeleteDevice && d.status !== 'Satıldı' && (
                          <button
                            type="button"
                            onClick={(e) => requestDeleteDevice(e, d)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50"
                            title="Cihazı Sil (Şifre Korumalı)"
                          >
                            <Icon name="x" className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan="9" className="px-4 py-10 text-center text-sm text-slate-400">
                      Filtreye uygun {title.toLowerCase()} kaydı bulunamadı.
                    </td>
                  </tr>
                )}
              </tbody>

              {/* EN ALTTA TOPLAM DEĞER SATIRI */}
              <tfoot className="bg-brand-900 text-white">
                <tr>
                  <td colSpan="6" className="px-4 py-3.5 text-xs sm:text-sm font-bold">
                    TOPLAM DEĞER ({totals.count} {isPhone ? 'Telefon' : 'Tablet'}) — Tahmini Marj: +{formatTRY(totals.margin)}
                  </td>
                  <td className="px-4 py-3.5 text-right text-sm font-extrabold text-blue-100">
                    {formatTRY(totals.purchaseTotal)}
                    <div className="text-[10px] font-normal text-blue-200">Toplam Alış</div>
                  </td>
                  <td colSpan="2" className="px-4 py-3.5 text-right text-sm font-extrabold text-emerald-300">
                    {formatTRY(totals.saleTotal)}
                    <div className="text-[10px] font-normal text-blue-200">Toplam Satış Değeri</div>
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
          <Pagination
            totalItems={filtered.length}
            page={page}
            pageSize={pageSize}
            onPageChange={setPage}
            onPageSizeChange={(sz) => { setPageSize(sz); setPage(1); }}
          />
        </div>

        {/* MOBILE CARD LIST + BOTTOM TOTAL VALUE CARD */}
        <div className="md:hidden space-y-3">
          {filtered.slice((page - 1) * pageSize, page * pageSize).map((d) => {
            const warranty = d.warrantyEnd ? calcRemainingWarranty(d.warrantyEnd) : null;
            return (
              <div
                key={d.id}
                onClick={() => setDetailDevice(d)}
                className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs active:bg-brand-50 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-800">#{d.stockCode}</span>
                      <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${getStatusBadgeClass(d.status)}`}>{d.status}</span>
                    </div>
                    <div className="font-bold text-sm text-slate-900 mt-1">{d.brand} {d.model}</div>
                    <div className="text-xs text-slate-500">{d.ram ? `${d.ram} RAM • ` : ''}{d.storage} • {d.color} • {d.region}{d.invoiceType ? ` / ${d.invoiceType}` : ''} ({getCustomerName(d.purchasedFromId)})</div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-sm font-extrabold text-brand-700">{formatTRY(d.salePriceTL)}</div>
                    <div className="text-[11px] text-slate-500">Alış: {formatTRY(d.purchasePriceTL)}</div>
                  </div>
                </div>
                {(d.platform === 'iPhone' || warranty) && (
                  <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-100 text-xs">
                    {d.platform === 'iPhone' && (
                      <span className={`px-2 py-0.5 rounded-full font-semibold ${getBatteryBadgeClass(d.batteryHealth)}`}>Pil %{d.batteryHealth}</span>
                    )}
                    {warranty && <span className="text-slate-600">Garanti: {warranty.text}</span>}
                  </div>
                )}
              </div>
            );
          })}

          {/* Mobile Bottom Total Summary */}
          <div className="bg-brand-900 text-white rounded-2xl p-4 shadow-md">
            <div className="text-xs text-blue-200 font-semibold uppercase">Toplam Değer ({totals.count} Cihaz)</div>
            <div className="grid grid-cols-2 gap-3 mt-2">
              <div>
                <div className="text-[11px] text-blue-200">Toplam Alış</div>
                <div className="text-base font-extrabold">{formatTRY(totals.purchaseTotal)}</div>
              </div>
              <div className="text-right">
                <div className="text-[11px] text-blue-200">Toplam Satış Değeri</div>
                <div className="text-base font-extrabold text-emerald-300">{formatTRY(totals.saleTotal)}</div>
              </div>
            </div>
          </div>
        </div>

        {/* DEVICE HISTORY MODAL (DOUBLE CLICK — FULL MULTI-CYCLE TIMELINE) */}
        <Modal
          open={!!detailDevice}
          onClose={() => setDetailDevice(null)}
          title={detailDevice ? `${detailDevice.brand} ${detailDevice.model} — Cihaz Geçmişi` : ''}
          subtitle={
            detailDevice
              ? (isPhone
                  ? `Stok Kodu: #${detailDevice.stockCode} • IMEI: ${detailDevice.imei}${detailDevice.imei2 ? ` / ${detailDevice.imei2}` : ''}`
                  : `Stok Kodu: #${detailDevice.stockCode} • Seri No: ${detailDevice.serialNo || detailDevice.imei || '-'}`)
              : ''
          }
          size="xl"
        >
          {detailDevice && (
            <div className="space-y-5 text-sm">
              {/* TOP DEVICE SUMMARY */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="bg-slate-50 p-3 rounded-xl border border-slate-200">
                  <div className="text-[11px] text-slate-500">Bölge / Alış Tipi</div>
                  <div className="font-bold text-brand-700 mt-0.5">{detailDevice.region} • {detailDevice.invoiceType}</div>
                  <div className="text-[11px] text-slate-500">{detailDevice.condition} • {detailDevice.status}</div>
                </div>
                <div className="bg-slate-50 p-3 rounded-xl border border-slate-200">
                  <div className="text-[11px] text-slate-500">Son Alış (Kimden)</div>
                  <div className="font-bold text-slate-900 mt-0.5 truncate">{getCustomerName(detailDevice.purchasedFromId)}</div>
                  <div className="text-[11px] text-slate-500">{formatTRY(detailDevice.purchasePriceTL)}</div>
                </div>
                <div className="bg-brand-50 p-3 rounded-xl border border-brand-200">
                  <div className="text-[11px] text-brand-700 font-semibold">Toplam Al-Sat Sayısı</div>
                  <div className="font-extrabold text-brand-900 mt-0.5">
                    {detailHistory.purchases.length} Alış • {detailHistory.deviceSales.length} Satış
                  </div>
                  {detailHistory.deviceReturns.length > 0 && (
                    <div className="text-[11px] text-rose-600 font-semibold">{detailHistory.deviceReturns.length} İade</div>
                  )}
                </div>
                <div className="bg-emerald-50 p-3 rounded-xl border border-emerald-200">
                  <div className="text-[11px] text-emerald-700 font-semibold">Toplam Satış Kârı</div>
                  <div className="font-extrabold text-emerald-700 mt-0.5">
                    +{formatTRY(detailHistory.deviceSales.reduce((s, x) => s + (x.totalAmountTL - x.purchaseCostTL), 0))}
                  </div>
                  <div className="text-[11px] text-emerald-700">Hedef: {formatTRY(detailDevice.salePriceTL)}</div>
                </div>
              </div>

              {(detailDevice.platform === 'iPhone' || detailDevice.warrantyEnd) && (
                <div className={`grid gap-3 ${detailDevice.platform === 'iPhone' ? 'grid-cols-2' : 'grid-cols-1'}`}>
                  {detailDevice.platform === 'iPhone' && (
                    <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 flex items-center justify-between">
                      <span className="text-xs text-slate-500 font-semibold">Pil Durumu</span>
                      <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${getBatteryBadgeClass(detailDevice.batteryHealth)}`}>
                        %{detailDevice.batteryHealth || '-'}
                      </span>
                    </div>
                  )}
                  <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 flex items-center justify-between">
                    <span className="text-xs text-slate-500 font-semibold">Garanti Bitiş</span>
                    <span className="text-xs font-bold text-slate-900">
                      {detailDevice.warrantyEnd ? `${formatDateTR(detailDevice.warrantyEnd)} (${calcRemainingWarranty(detailDevice.warrantyEnd).text})` : 'Garanti Yok'}
                    </span>
                  </div>
                </div>
              )}

              {/* CİHAZ / STOK NOTLARI (SATIR SATIR) */}
              {(() => {
                const noteLines = Array.isArray(detailDevice.notes) && detailDevice.notes.length > 0
                  ? detailDevice.notes
                  : (detailDevice.note ? String(detailDevice.note).split('\n').map((s) => s.trim()).filter(Boolean) : []);
                if (noteLines.length === 0) return null;
                return (
                  <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-3.5 space-y-1.5">
                    <div className="text-[11px] font-bold uppercase text-amber-900">Cihaz / Stok Notları ({noteLines.length})</div>
                    <ul className="space-y-1 text-xs text-amber-950">
                      {noteLines.map((line, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <span className="w-4 h-4 rounded-full bg-amber-200/80 text-amber-900 text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                            {i + 1}
                          </span>
                          <span>{line}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })()}

              {/* FULL CHRONOLOGICAL TIMELINE (ALL PURCHASES, SALES, RETURNS) */}
              <div>
                <div className="flex items-center justify-between mb-2.5">
                  <h4 className="text-xs font-bold uppercase tracking-wide text-slate-700">
                    Tüm Alış / Satış / İade Geçmişi ({detailHistory.timeline.length} Hareket)
                  </h4>
                  <span className="text-[11px] text-slate-400">Yeniden eskiye sıralı</span>
                </div>

                <div className="space-y-2.5">
                  {detailHistory.timeline.map((item, idx) => {
                    const isSale = item.type === 'sale';
                    const isPurchase = item.type === 'purchase';
                    const cardStyle = isSale
                      ? 'bg-brand-50/50 border-brand-200'
                      : isPurchase
                      ? 'bg-emerald-50/40 border-emerald-200'
                      : 'bg-rose-50/50 border-rose-200';
                    const badgeStyle = isSale
                      ? 'bg-brand-600 text-white'
                      : isPurchase
                      ? 'bg-emerald-600 text-white'
                      : 'bg-rose-600 text-white';

                    return (
                      <div key={idx} className={`rounded-xl border p-3.5 ${cardStyle}`}>
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${badgeStyle}`}>
                              {item.orderLabel}
                            </span>
                            <span className="font-bold text-slate-900 text-sm">
                              {isPurchase ? `Kimden: ${item.customerName}` : isSale ? `Kime: ${item.customerName}` : `İade Eden: ${item.customerName}`}
                            </span>
                            <span className="text-xs text-slate-500">• {formatDateTimeTR(item.date)}</span>
                          </div>
                          <div className="text-right shrink-0">
                            <span className="font-extrabold text-sm text-slate-900">{formatTRY(item.amountTL)}</span>
                            {isSale && item.profitTL != null && (
                              <span className="ml-2 text-xs font-bold text-emerald-700">(+{formatTRY(item.profitTL)} kâr)</span>
                            )}
                          </div>
                        </div>

                        <div className="text-xs text-slate-700 mt-1.5 font-medium">{item.detail}</div>

                        {/* O İşlem Anındaki Cihaz Durumu Snapshot'ı (Pil %, Garanti, Durum, Satır Satır Notlar — Üzerine Yazılmaz) */}
                        {item.snapshot && (
                          <div className="mt-2 pt-2 border-t border-slate-200/70 space-y-1.5">
                            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                              {detailDevice.platform === 'iPhone' && item.snapshot.batteryHealth != null && (
                                <span className={`px-2 py-0.5 rounded-full font-bold ${getBatteryBadgeClass(item.snapshot.batteryHealth)}`}>
                                  O Anki Pil: %{item.snapshot.batteryHealth}
                                </span>
                              )}
                              {item.snapshot.warrantyEnd && (
                                <span className="px-2 py-0.5 rounded-full bg-white border border-slate-200 text-slate-700 font-semibold">
                                  Garanti: {formatDateTR(item.snapshot.warrantyEnd)}
                                </span>
                              )}
                              {item.snapshot.condition && (
                                <span className="px-2 py-0.5 rounded-full bg-white border border-slate-200 text-slate-700 font-semibold">
                                  Durum: {item.snapshot.condition}
                                </span>
                              )}
                            </div>
                            {Array.isArray(item.snapshot.notes) && item.snapshot.notes.length > 0 && (
                              <ul className="space-y-0.5 text-[11px] text-slate-600 pl-1">
                                {item.snapshot.notes.map((n, ni) => (
                                  <li key={ni} className="flex items-start gap-1.5">
                                    <span className="text-brand-600 font-bold">•</span>
                                    <span>{n}</span>
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>
                        )}

                        {item.note && (!item.snapshot?.notes || item.snapshot.notes.length === 0) && (
                          <div className="text-[11px] text-slate-500 mt-1 italic">Not: {item.note}</div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* ALL SALES TABLE (IF SOLD MULTIPLE TIMES) */}
              {detailHistory.deviceSales.length > 0 && (
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wide text-brand-700 mb-2">
                    Bu Cihazın Tüm Satış Listesi ({detailHistory.deviceSales.length} Satış)
                  </h4>
                  <div className="border border-slate-200 rounded-xl overflow-hidden">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 text-slate-500 uppercase border-b border-slate-200">
                        <tr>
                          <th className="px-3 py-2 font-semibold">Tarih</th>
                          <th className="px-3 py-2 font-semibold">Müşteri</th>
                          <th className="px-3 py-2 font-semibold">Satış Yöntemi</th>
                          <th className="px-3 py-2 font-semibold text-right">Satış Tutarı</th>
                          <th className="px-3 py-2 font-semibold text-right">Kâr</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {detailHistory.deviceSales.map((s) => (
                          <tr key={s.id}>
                            <td className="px-3 py-2 text-slate-500">{formatDateTimeTR(s.date)}</td>
                            <td className="px-3 py-2 font-semibold text-slate-900">{getCustomerName(s.customerId)}</td>
                            <td className="px-3 py-2">{getSaleMethodLabel(s.method)}</td>
                            <td className="px-3 py-2 text-right font-bold text-slate-900">{formatTRY(s.totalAmountTL)}</td>
                            <td className="px-3 py-2 text-right font-bold text-emerald-600">+{formatTRY(s.totalAmountTL - s.purchaseCostTL)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}
        </Modal>

        {/* ADD / EDIT DEVICE MODAL */}
        <Modal
          open={addOpen}
          onClose={() => { setAddOpen(false); setEditingDeviceId(null); }}
          title={editingDeviceId ? `${isPhone ? 'Telefon' : 'Tablet'} Bilgilerini Düzenle` : `Yeni ${isPhone ? 'Telefon' : 'Tablet'} Ekle`}
          subtitle="Android ve iPhone ayrımı • IMEI son 4-5-6 otomatik stok kodu • Ödeme kaynağı & Döviz/Altın alış desteği"
          size="xl"
        >
          <form onSubmit={handleSubmit} className="space-y-5">
            {/* 1. ALINAN MÜŞTERİ + ALIŞ ÖDEME KAYNAĞI (EN ÜSTTE) */}
            <div className="space-y-2.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className={`rounded-xl p-3 border ${form.invoiceType === 'MF' ? 'bg-amber-50 border-amber-300' : 'bg-slate-50 border-slate-200'}`}>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-semibold text-slate-700">
                      {form.purchasePaymentAccountId === 'devir'
                        ? 'Alınan Müşteri (Opsiyonel — Devir)'
                        : form.invoiceType === 'MF'
                        ? 'MF — Hangi Müşteriden Alındı? *'
                        : 'Alınan Müşteri / Cari *'}
                    </label>
                    {onQuickAddCustomer && (
                      <button
                        type="button"
                        onClick={() => { setQuickCustOpen(!quickCustOpen); setQuickCustError(''); }}
                        className="text-[11px] font-semibold text-brand-600 hover:underline"
                      >
                        + Hızlı Müşteri Ekle
                      </button>
                    )}
                  </div>
                  <Select2
                    required={form.purchasePaymentAccountId !== 'devir'}
                    value={form.purchasedFromId}
                    syncKey={`cust-${editSyncKey}`}
                    onChange={(val) => setForm({ ...form, purchasedFromId: val })}
                    options={customers.map((c) => ({ value: c.id, label: `${c.name} (${c.type})`, searchKey: `${c.name} ${c.phone} ${c.type}` }))}
                    placeholder={form.purchasePaymentAccountId === 'devir' ? 'Opsiyonel — boş bırakılabilir...' : 'Müşteri seçiniz...'}
                    searchPlaceholder="Müşteri ara..."
                  />
                </div>

                <div className={`rounded-xl p-3 border ${
                  form.purchasePaymentAccountId === 'devir'
                    ? 'bg-indigo-50/50 border-indigo-200'
                    : form.purchasePaymentAccountId === 'borc'
                    ? 'bg-amber-50/50 border-amber-200'
                    : 'bg-rose-50/50 border-rose-200'
                }`}>
                  <div className="flex flex-wrap items-center justify-between gap-1.5 mb-1">
                    <label className={`text-xs font-bold ${
                      form.purchasePaymentAccountId === 'devir'
                        ? 'text-indigo-900'
                        : form.purchasePaymentAccountId === 'borc'
                        ? 'text-amber-900'
                        : 'text-rose-900'
                    }`}>
                      Ödeme Kaynağı / Stok Giriş Tipi *
                    </label>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                      form.purchasePaymentAccountId === 'devir'
                        ? 'bg-indigo-100 text-indigo-800 border border-indigo-300'
                        : form.purchasePaymentAccountId === 'borc'
                        ? 'bg-amber-100 text-amber-800 border border-amber-300'
                        : 'bg-rose-100 text-rose-700 border border-rose-300'
                    }`}>
                      {form.purchasePaymentAccountId === 'devir'
                        ? '📦 MEVCUT STOK / DEVİR'
                        : form.purchasePaymentAccountId === 'borc'
                        ? '⏳ BORÇ YAZILIR'
                        : '↓ PARA ÇIKIŞI (-)'}
                    </span>
                  </div>
                  <select
                    value={form.purchasePaymentAccountId}
                    onChange={(e) => setForm({ ...form, purchasePaymentAccountId: e.target.value })}
                    disabled={!!editingDeviceId}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-xl disabled:bg-slate-100"
                  >
                    {accounts.filter((a) => !a.deletedAt).map((a) => (
                      <option key={a.id} value={a.id}>
                        ↓ {a.name} — Para Çıkışı (Bakiye: {formatTRY(a.balance)})
                      </option>
                    ))}
                    <option value="borc">⏳ Ödenmedi — Müşteriye Borç Yaz (Kasadan Para Çıkmaz)</option>
                    <option value="devir">📦 Mevcut Stok / Devir — Kasadan Para Çıkmaz, Borç Yazılmaz</option>
                  </select>
                  <div className={`text-[11px] font-medium mt-1.5 ${
                    form.purchasePaymentAccountId === 'devir'
                      ? 'text-indigo-800'
                      : form.purchasePaymentAccountId === 'borc'
                      ? 'text-amber-800'
                      : 'text-rose-800'
                  }`}>
                    {form.purchasePaymentAccountId === 'devir'
                      ? '📦 Daha önce alınmış mevcut stok: Kasa/karttan para düşmez ve borç yazılmaz; sadece stok değeri ve satış kârı için alış maliyeti tutulur.'
                      : form.purchasePaymentAccountId === 'borc'
                      ? '⏳ Kasadan veya karttan para çıkmaz; alış tutarı müşteriye borcumuz olarak işlenir.'
                      : '↓ Müşteriden cihaz aldığımız için alış tutarı seçtiğiniz bu hesaptan DÜŞÜLECEK (eksi olarak işlenir).'}
                  </div>
                </div>
              </div>

              {quickCustOpen && (
                <div className="bg-brand-50 border border-brand-200 rounded-xl p-3 space-y-2">
                  {quickCustError && (
                    <div className="bg-rose-50 border border-rose-300 text-rose-700 text-xs font-semibold px-3 py-2 rounded-lg">
                      ⚠ {quickCustError}
                    </div>
                  )}
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      disabled={quickCustSaving}
                      value={quickCustName}
                      onChange={(e) => setQuickCustName(e.target.value)}
                      placeholder="Yeni Müşteri Ad Soyad *"
                      className="flex-1 px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg disabled:bg-slate-100"
                    />
                    <input
                      disabled={quickCustSaving}
                      value={quickCustTc}
                      onChange={(e) => setQuickCustTc(normalizeTcNo(e.target.value))}
                      placeholder="T.C. Kimlik No (11 hane)"
                      maxLength="11"
                      className="sm:w-36 px-3 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-lg disabled:bg-slate-100"
                    />
                    <input
                      disabled={quickCustSaving}
                      value={quickCustPhone}
                      onChange={(e) => {
                        setQuickCustError('');
                        setQuickCustPhone(formatPhoneTR(e.target.value));
                      }}
                      placeholder="0505 712 88 31 *"
                      maxLength="14"
                      className="sm:w-40 px-3 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-lg disabled:bg-slate-100"
                    />
                    <select
                      disabled={quickCustSaving}
                      value={quickCustType}
                      onChange={(e) => setQuickCustType(e.target.value)}
                      className="sm:w-36 px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg disabled:bg-slate-100"
                    >
                      <option value="Bireysel">Bireysel</option>
                      <option value="Esnaf / Toptancı">Esnaf / Toptancı</option>
                    </select>
                    <button
                      type="button"
                      disabled={quickCustSaving}
                      onClick={handleQuickCustomerSave}
                      className="inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-brand-600 text-white rounded-lg hover:bg-brand-700 disabled:opacity-70"
                    >
                      {quickCustSaving && <Spinner className="w-3.5 h-3.5 text-white" />}
                      <span>{quickCustSaving ? 'Kontrol ediliyor...' : 'Ekle & Seç'}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* 2. CİHAZ TİPİ * (ANDROID / İPHONE AYRIMI) */}
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-2">
                Cihaz Tipi <span className="text-rose-500">*</span>
              </label>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setForm({ ...form, platform: 'Android', brand: '', model: '', customModel: '' })}
                  className={`flex items-center justify-center gap-2.5 py-3 px-4 rounded-xl border-2 text-sm font-bold transition ${
                    form.platform === 'Android'
                      ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                      : 'bg-white text-slate-700 border-slate-200 hover:border-emerald-300 hover:bg-emerald-50/40'
                  }`}
                >
                  <span className={`w-2.5 h-2.5 rounded-full ${form.platform === 'Android' ? 'bg-white' : 'bg-emerald-500'}`} />
                  <span>Android</span>
                </button>
                <button
                  type="button"
                  onClick={() => setForm({ ...form, platform: 'iPhone', brand: 'Apple', model: '', customModel: '' })}
                  className={`flex items-center justify-center gap-2.5 py-3 px-4 rounded-xl border-2 text-sm font-bold transition ${
                    form.platform === 'iPhone'
                      ? 'bg-brand-700 text-white border-brand-700 shadow-sm'
                      : 'bg-white text-slate-700 border-slate-200 hover:border-brand-300 hover:bg-brand-50/40'
                  }`}
                >
                  <span className={`w-2.5 h-2.5 rounded-full ${form.platform === 'iPhone' ? 'bg-white' : 'bg-brand-600'}`} />
                  <span>{isPhone ? 'iPhone' : 'iPad (Apple)'}</span>
                </button>
              </div>
            </div>

            {/* 2. MARKA / MODEL / RENK / HAFIZA (VERİ MERKEZİNDEN BESLENİR) */}
            <div className={`rounded-2xl border p-4 space-y-3 ${form.platform === 'iPhone' ? 'bg-brand-50/35 border-brand-200' : 'bg-emerald-50/30 border-emerald-200'}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className={`text-xs font-bold uppercase tracking-wide ${form.platform === 'iPhone' ? 'text-brand-800' : 'text-emerald-800'}`}>
                  {form.platform === 'iPhone' ? (isPhone ? 'iPhone Teknik Özellikleri' : 'iPad Teknik Özellikleri') : 'Android Cihaz Özellikleri'}
                </span>
                {onGoToDataCenter && (
                  <button
                    type="button"
                    onClick={() => { setAddOpen(false); onGoToDataCenter(); }}
                    className="text-[11px] font-semibold text-brand-700 hover:underline bg-white px-2.5 py-1 rounded-lg border border-brand-200"
                  >
                    Veri Merkezinden Ekle / Düzenle →
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                {/* Marka * (Veri Merkezinden — Select2) */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Marka <span className="text-rose-500">*</span>
                  </label>
                  <Select2
                    required
                    value={form.brand}
                    syncKey={`brand-${editSyncKey}`}
                    onChange={(val) => setForm({ ...form, brand: val, model: val === 'Özel Marka...' ? 'Özel Model...' : '', customModel: '' })}
                    options={[
                      ...ensureOpt(availableBrands.map((b) => ({ value: b.name, label: b.name })), form.brand),
                      ...(form.platform !== 'iPhone' ? [{ value: 'Özel Marka...', label: '+ Özel Marka Gir...' }] : []),
                    ]}
                    placeholder="Seçiniz"
                    searchPlaceholder="Marka ara..."
                  />
                </div>

                {/* Model * (Veri Merkezinden — Select2) */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Model <span className="text-rose-500">*</span>
                  </label>
                  <Select2
                    required
                    value={form.model}
                    syncKey={`model-${editSyncKey}`}
                    onChange={(val) => setForm({ ...form, model: val })}
                    options={[
                      ...ensureOpt(availableModels.map((m) => ({ value: m.name, label: m.name })), form.model),
                      { value: 'Özel Model...', label: '+ Özel Model Gir...' },
                    ]}
                    placeholder={form.brand ? 'Seçiniz' : 'Önce marka seçin'}
                    searchPlaceholder="Model ara..."
                  />
                </div>

                {/* Renk (Veri Merkezinden — Select2) */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Renk</label>
                  <Select2
                    value={form.color}
                    syncKey={`color-${editSyncKey}`}
                    onChange={(val) => setForm({ ...form, color: val })}
                    options={[
                      ...ensureOpt(availableColors.map((c) => ({ value: c, label: c })), form.color),
                      { value: 'Özel Renk...', label: '+ Özel Renk Gir...' },
                    ]}
                    placeholder="Seçiniz"
                    searchPlaceholder="Renk ara..."
                  />
                </div>

                {/* RAM (Veri Merkezinden — Select2) */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">RAM</label>
                  <Select2
                    value={form.ram}
                    syncKey={`ram-${editSyncKey}`}
                    onChange={(val) => setForm({ ...form, ram: val })}
                    options={[
                      ...ensureOpt(availableRams.map((r) => ({ value: r, label: r })), form.ram),
                      { value: 'Özel RAM...', label: '+ Özel RAM Gir...' },
                    ]}
                    placeholder="Seçiniz"
                    searchPlaceholder="RAM ara..."
                  />
                </div>

                {/* Depolama (Veri Merkezinden — Select2) */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Depolama</label>
                  <Select2
                    value={form.storage}
                    syncKey={`storage-${editSyncKey}`}
                    onChange={(val) => setForm({ ...form, storage: val })}
                    options={[
                      ...ensureOpt(availableStorages.map((s) => ({ value: s, label: s })), form.storage),
                      { value: 'Özel Hafıza...', label: '+ Özel Hafıza Gir...' },
                    ]}
                    placeholder="Seçiniz"
                    searchPlaceholder="Depolama ara..."
                  />
                </div>
              </div>

              {(form.brand === 'Özel Marka...' || form.model === 'Özel Model...' || form.color === 'Özel Renk...' || form.ram === 'Özel RAM...' || form.storage === 'Özel Hafıza...') && (
                <div className="bg-white/80 border border-brand-200 rounded-xl p-3 space-y-2">
                  <div className="text-[11px] font-semibold text-brand-800">
                    Özel girilen değerler kaydedildiğinde otomatik olarak Veri Merkezi'ne eklenir ve sonraki işlemlerde listede görünür.
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {form.brand === 'Özel Marka...' && (
                      <input
                        type="text"
                        required
                        value={form.customBrand}
                        onChange={(e) => setForm({ ...form, customBrand: e.target.value })}
                        placeholder="Özel marka adı (Örn: Nothing) *"
                        className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-xl"
                      />
                    )}
                    {form.model === 'Özel Model...' && (
                      <input
                        type="text"
                        required
                        value={form.customModel}
                        onChange={(e) => setForm({ ...form, customModel: e.target.value })}
                        placeholder="Özel model adı (Örn: Phone 3a) *"
                        className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-xl"
                      />
                    )}
                    {form.color === 'Özel Renk...' && (
                      <input
                        type="text"
                        value={form.customColor}
                        onChange={(e) => setForm({ ...form, customColor: e.target.value })}
                        placeholder="Özel renk adı (Örn: Çöl Titanyum)"
                        className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-xl"
                      />
                    )}
                    {form.ram === 'Özel RAM...' && (
                      <input
                        type="text"
                        value={form.customRam}
                        onChange={(e) => setForm({ ...form, customRam: e.target.value })}
                        placeholder="Özel RAM (Örn: 24 GB)"
                        className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-xl"
                      />
                    )}
                    {form.storage === 'Özel Hafıza...' && (
                      <input
                        type="text"
                        value={form.customStorage}
                        onChange={(e) => setForm({ ...form, customStorage: e.target.value })}
                        placeholder="Özel hafıza (Örn: 2 TB)"
                        className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-xl"
                      />
                    )}
                  </div>
                </div>
              )}

              {/* PİL % (iPhone) & GARANTİ BİTİŞ TARİHİ (iPhone + Android) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-200/80">
                {form.platform === 'iPhone' && (
                  <div>
                    <label className="block text-xs font-semibold text-brand-900 mb-1">Pil Durumu (%)</label>
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        min="50"
                        max="100"
                        value={form.batteryHealth}
                        onChange={(e) => setForm({ ...form, batteryHealth: e.target.value })}
                        placeholder="Örn: 95"
                        className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-xl"
                      />
                      <span className={`px-2.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap ${getBatteryBadgeClass(form.batteryHealth)}`}>
                        %{form.batteryHealth || '-'}
                      </span>
                    </div>
                  </div>
                )}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Garanti Bitiş Tarihi <span className="font-normal text-slate-400">(Android &amp; iPhone)</span>
                  </label>
                  <input
                    type="date"
                    value={form.warrantyEnd}
                    onChange={(e) => setForm({ ...form, warrantyEnd: e.target.value })}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-xl"
                  />
                  {form.warrantyEnd && (
                    <div className="text-[11px] text-brand-700 font-semibold mt-1">
                      Kalan Garanti: {calcRemainingWarranty(form.warrantyEnd).text}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* 3. STOK KODU * / IMEI 1 / IMEI 2 / SERİ NO */}
            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wide text-slate-700">Kimlik & Stok Bilgileri</span>
                {stockCodePreview.collisionNote && (
                  <span className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full ${stockCodePreview.digits > 4 ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'}`}>
                    {stockCodePreview.collisionNote}
                  </span>
                )}
              </div>

              <div className={`grid grid-cols-1 sm:grid-cols-2 ${isPhone ? 'lg:grid-cols-4' : 'lg:grid-cols-2'} gap-3`}>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Seri No {!isPhone && <span className="text-rose-500">*</span>}
                  </label>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      required={!isPhone}
                      value={form.serialNo}
                      onChange={(e) => setForm({ ...form, serialNo: e.target.value, ...(!isPhone ? { stockCodeManual: '' } : {}) })}
                      placeholder="Cihaz seri numarası"
                      className="flex-1 min-w-0 px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-xl focus:ring-2 focus:ring-brand-500 focus:outline-none"
                    />
                    <ScanButton
                      compact
                      title="Seri No Barkod Okut"
                      onClick={async () => {
                        const code = await window.App.scanBarcode?.({ title: 'Seri No Barkod Okut' });
                        if (code) setForm((prev) => ({ ...prev, serialNo: code, ...(!isPhone ? { stockCodeManual: '' } : {}) }));
                      }}
                    />
                  </div>
                </div>
                {isPhone && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">IMEI 1</label>
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={form.imei}
                        onChange={(e) => setForm({ ...form, imei: e.target.value, stockCodeManual: '' })}
                        placeholder="15 haneli IMEI 1"
                        className="flex-1 min-w-0 px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-xl focus:ring-2 focus:ring-brand-500 focus:outline-none"
                      />
                      <ScanButton
                        compact
                        title="IMEI 1 Barkod Okut"
                        onClick={async () => {
                          const code = await window.App.scanBarcode?.({ title: 'IMEI 1 Barkod Okut' });
                          if (code) setForm((prev) => ({ ...prev, imei: code, stockCodeManual: '' }));
                        }}
                      />
                    </div>
                  </div>
                )}
                {isPhone && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">IMEI 2</label>
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={form.imei2}
                        onChange={(e) => setForm({ ...form, imei2: e.target.value })}
                        placeholder="Çift SIM ise IMEI 2"
                        className="flex-1 min-w-0 px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-xl focus:ring-2 focus:ring-brand-500 focus:outline-none"
                      />
                      <ScanButton
                        compact
                        title="IMEI 2 Barkod Okut"
                        onClick={async () => {
                          const code = await window.App.scanBarcode?.({ title: 'IMEI 2 Barkod Okut' });
                          if (code) setForm((prev) => ({ ...prev, imei2: code }));
                        }}
                      />
                    </div>
                  </div>
                )}
                <div>
                  <label className="block text-xs font-semibold text-brand-800 mb-1">
                    Stok Kodu <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={form.stockCodeManual !== '' ? form.stockCodeManual : stockCodePreview.code}
                    onChange={(e) => setForm({ ...form, stockCodeManual: e.target.value })}
                    placeholder={isPhone ? 'IMEI son 4-5-6 otomatik' : 'Seri No son 4-5-6 otomatik'}
                    className="w-full px-3 py-2 text-sm font-mono font-bold text-brand-800 bg-white border border-brand-300 rounded-xl focus:ring-2 focus:ring-brand-500 focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* 4. YURT İÇİ / YURT DIŞI + AF / MF + CİHAZ DURUMU */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Yurt İçi / Yurt Dışı</label>
                <div className="grid grid-cols-2 gap-1.5">
                  {DEVICE_REGIONS.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => setForm({ ...form, region: r.id })}
                      className={`px-2 py-2 text-xs font-bold rounded-xl border transition ${
                        form.region === r.id
                          ? 'bg-sky-600 text-white border-sky-600 shadow-xs'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {r.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-semibold text-slate-700">Alış Tipi (Opsiyonel)</label>
                  {form.invoiceType && (
                    <button
                      type="button"
                      onClick={() => setForm({ ...form, invoiceType: '' })}
                      className="text-[10px] font-bold text-slate-400 hover:text-rose-600"
                    >
                      Temizle ×
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {DEVICE_INVOICE_TYPES.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setForm({ ...form, invoiceType: form.invoiceType === t.id ? '' : t.id })}
                      className={`px-2 py-2 text-[11px] font-bold rounded-xl border transition leading-tight ${
                        form.invoiceType === t.id
                          ? (t.id === 'MF'
                              ? 'bg-amber-600 text-white border-amber-600 shadow-xs'
                              : t.id === 'Eski Pasaport Kayıtlı'
                              ? 'bg-purple-600 text-white border-purple-600 shadow-xs'
                              : 'bg-brand-600 text-white border-brand-600 shadow-xs')
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {t.id === 'Eski Pasaport Kayıtlı' ? 'Eski Pasaport' : t.label}
                    </button>
                  ))}
                </div>
                {form.condition === 'İkinci El' && !form.invoiceType && (
                  <div className="text-[10px] text-slate-500 mt-1">2. El cihazda AF/MF seçmek zorunlu değildir.</div>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Cihaz Durumu</label>
                <select
                  value={form.condition}
                  onChange={(e) => {
                    const nextCond = e.target.value;
                    setForm({
                      ...form,
                      condition: nextCond,
                      invoiceType: nextCond === 'İkinci El' && (form.invoiceType === 'AF' || form.invoiceType === 'MF') ? '' : form.invoiceType,
                    });
                  }}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-xl"
                >
                  <option value="Sıfır">Sıfır</option>
                  <option value="İkinci El">İkinci El</option>
                  <option value="Teşhir">Teşhir</option>
                  <option value="Yenilenmiş">Yenilenmiş</option>
                </select>
              </div>
            </div>

            {/* 5. ALIŞ FİYATI (₺ / DÖVİZ / ALTIN) * & SATIŞ FİYATI (OPSİYONEL) */}
            <div className="space-y-3">
              <CurrencyAmountInput
                label="Alış Fiyatı (₺) * — (TL / Dolar / Euro / Altın seçilebilir)"
                currency={form.purchaseCurrency}
                qty={form.purchaseQty}
                rate={form.purchaseRate}
                onChange={({ currency, qty, rate, totalTL }) =>
                  setForm({ ...form, purchaseCurrency: currency, purchaseQty: qty, purchaseRate: rate, purchasePriceTL: totalTL })
                }
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Satış Fiyatı (₺) <span className="font-normal text-slate-400">— opsiyonel</span>
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={form.salePriceTL}
                    onChange={(e) => setForm({ ...form, salePriceTL: e.target.value })}
                    placeholder="Örn: 56000 (boş bırakılabilir)"
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-xl focus:ring-2 focus:ring-brand-500 focus:outline-none"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-semibold text-slate-700">Alış Tarihi ve Saati</label>
                    <span className="text-[11px] font-mono font-semibold text-brand-700">
                      {formatDateTimeLocalTR(form.purchaseDateTime)}
                    </span>
                  </div>
                  <input
                    type="datetime-local"
                    value={form.purchaseDateTime}
                    onChange={(e) => setForm({ ...form, purchaseDateTime: e.target.value })}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-xl focus:ring-2 focus:ring-brand-500 focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* 6. CİHAZ / STOK NOTU (SATIR SATIR DİNAMİK EKLEME) */}
            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide">
                    Cihaz / Stok Notları (Satır Satır)
                  </label>
                  <span className="text-[11px] text-slate-500">Her özellik/not için ayrı satır ekleyebilirsiniz</span>
                </div>
                <button
                  type="button"
                  onClick={() => setForm({ ...form, notes: [...(form.notes || ['']), ''] })}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold rounded-xl bg-brand-50 text-brand-700 border border-brand-200 hover:bg-brand-100 transition"
                >
                  <Icon name="plus" className="w-3.5 h-3.5" />
                  <span>Yeni Ekle</span>
                </button>
              </div>

              <div className="space-y-2">
                {(form.notes || ['']).map((line, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <span className="w-6 h-6 rounded-lg bg-brand-100 text-brand-800 text-xs font-bold flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <input
                      type="text"
                      value={line}
                      onChange={(e) => {
                        const updated = [...(form.notes || [''])];
                        updated[idx] = e.target.value;
                        setForm({ ...form, notes: updated });
                      }}
                      placeholder={
                        idx === 0
                          ? 'Örn: Kutu ve fatura tam'
                          : idx === 1
                          ? 'Örn: Ekran orijinal, kozmetik 10/10'
                          : 'Yeni cihaz özelliği veya not yazın...'
                      }
                      className="flex-1 px-3 py-2 text-sm bg-white border border-slate-300 rounded-xl focus:ring-2 focus:ring-brand-500 focus:outline-none"
                    />
                    {(form.notes || ['']).length > 1 && (
                      <button
                        type="button"
                        onClick={() => {
                          const updated = (form.notes || ['']).filter((_, i) => i !== idx);
                          setForm({ ...form, notes: updated.length ? updated : [''] });
                        }}
                        className="p-2 rounded-xl text-rose-500 hover:bg-rose-50 border border-transparent hover:border-rose-200 transition"
                        title="Satırı kaldır"
                      >
                        <Icon name="x" className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* FOOTER ACTIONS */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-3 border-t border-slate-200">
              <div className="text-xs text-slate-500">
                Stok Kodu: <strong className="font-mono text-brand-700">{effectiveStockCode ? `#${effectiveStockCode}` : '-'}</strong>
                {' • '}
                Alış: <strong className="text-slate-900">{formatTRY(form.purchasePriceTL)}</strong>
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setAddOpen(false)} className="px-4 py-2.5 text-xs font-semibold rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50">
                  Vazgeç
                </button>
                <button type="submit" className="px-6 py-2.5 text-xs font-bold rounded-xl bg-brand-600 text-white hover:bg-brand-700 shadow-xs">
                  {editingDeviceId ? 'Değişiklikleri Kaydet' : (isPhone ? 'Telefonu Kaydet' : 'Tableti Kaydet')}
                </button>
              </div>
            </div>
          </form>
        </Modal>

        {/* YÖNETİCİ GÜVENLİK ŞİFRESİ (PIN) İLE CİHAZ SİLME MODALI */}
        <Modal
          open={!!deletePinDevice}
          onClose={() => { setDeletePinDevice(null); setDeletePinInput(''); setDeletePinError(''); }}
          title="Yönetici Şifresi Doğrulama — Cihaz Sil"
          subtitle={deletePinDevice ? `${deletePinDevice.brand} ${deletePinDevice.model} (#${deletePinDevice.stockCode})` : ''}
          size="md"
        >
          <form onSubmit={handleDeletePinConfirm} className="space-y-4">
            <div className="bg-rose-50 border border-rose-200 rounded-xl p-3 text-xs text-rose-900">
              Bu cihaz <strong>Soft Delete</strong> ile pasife alınacak ve alış ödemesi ilgili kasa/kart veya cari borçtan geri dengelenecektir. Devam etmek için işlem güvenlik şifresini (PIN) girin.
            </div>
            {deletePinError && (
              <div className="bg-rose-100 border border-rose-300 text-rose-800 text-xs font-bold px-3 py-2 rounded-xl">
                ⚠ {deletePinError}
              </div>
            )}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Yönetici Güvenlik Şifresi (PIN) *</label>
              <input
                type="password"
                autoFocus
                required
                value={deletePinInput}
                onChange={(e) => { setDeletePinInput(e.target.value); setDeletePinError(''); }}
                placeholder="Ayarlar'daki işlem şifresini girin..."
                className="w-full px-3 py-2.5 text-sm font-mono border border-slate-300 rounded-xl focus:ring-2 focus:ring-rose-500 focus:outline-none"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => { setDeletePinDevice(null); setDeletePinInput(''); setDeletePinError(''); }}
                className="px-4 py-2 text-xs font-semibold rounded-xl border border-slate-200 text-slate-600"
              >
                Vazgeç
              </button>
              <button
                type="submit"
                className="px-5 py-2 text-xs font-bold rounded-xl bg-rose-600 text-white hover:bg-rose-700"
              >
                Şifreyi Doğrula &amp; Sil
              </button>
            </div>
          </form>
        </Modal>
      </div>
    );
  }

  window.App.Pages = window.App.Pages || {};
  window.App.Pages.DevicesPage = DevicesPage;
})();
