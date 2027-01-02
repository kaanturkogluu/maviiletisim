(function () {
  const { useState, useMemo, useEffect } = React;
  const {
    SALE_METHODS,
    DEVICE_REGIONS,
    DEVICE_INVOICE_TYPES,
    formatTRY,
    formatDateTR,
    formatDateTimeTR,
    formatCurrencyDetail,
    isInPeriod,
    getSaleMethodLabel,
    generateStockCode,
    calcRemainingWarranty,
    getBatteryBadgeClass,
    formatPhoneTR,
    normalizePhoneDigits,
    normalizeTcNo,
    findCustomerByPhone,
  } = window.App.Utils;
  const { Icon, Spinner, LoadingBanner, Modal, Pagination, Select2, PeriodFilter, CurrencyAmountInput } = window.App.Components;

  function createEmptyTradeIn(catalog) {
    return {
      uid: 'ti-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
      platform: 'iPhone',
      brand: 'Apple',
      model: '',
      color: '',
      ram: '',
      storage: '',
      imei: '',
      imei2: '',
      serialNo: '',
      region: 'Yurt İçi',
      invoiceType: '',
      condition: 'İkinci El',
      batteryHealth: '90',
      warrantyEnd: '',
      valueTL: '',
      note: '',
      ready: false, // Must be validated & confirmed before moving to next step!
    };
  }

  function createEmptyCashItem(defaultTL = 0) {
    return {
      uid: 'cash-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
      currency: 'TL',
      qty: 1,
      rate: defaultTL,
      totalTL: defaultTL,
    };
  }

  function createEmptyCardItem(defaultAccountId = '') {
    return {
      uid: 'card-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
      accountId: defaultAccountId,
      amountTL: '',
      commissionTL: '',
    };
  }

  function SalesPage({
    sales,
    accessorySales = [],
    devices,
    accessories = [],
    returns = [],
    customers,
    accounts,
    catalog,
    initialFilter,
    openNewTrigger,
    onConsumeTrigger,
    onCreateSale,
    onEditSale,
    onQuickAddCustomer,
  }) {
    const [period, setPeriod] = useState(initialFilter?.period || 'monthly');
    const [typeFilter, setTypeFilter] = useState('all'); // all | device | accessory
    const [methodFilter, setMethodFilter] = useState('all');
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(25);
    const [modalOpen, setModalOpen] = useState(false);
    const [editingSaleId, setEditingSaleId] = useState(null);
    const [detailSale, setDetailSale] = useState(null);
    const [detailAccSale, setDetailAccSale] = useState(null);
    const [quickCustOpen, setQuickCustOpen] = useState(false);
    const [quickCustName, setQuickCustName] = useState('');
    const [quickCustTc, setQuickCustTc] = useState('');
    const [quickCustPhone, setQuickCustPhone] = useState('');
    const [quickCustType, setQuickCustType] = useState('Bireysel');
    const [quickCustSaving, setQuickCustSaving] = useState(false);
    const [quickCustError, setQuickCustError] = useState('');

    // 2-Step Wizard inside Modal:
    // Step 1: Müşteri, Satılacak Cihaz & Takas Cihaz(lar)ı Kayıt/Onay
    // Step 2: Dinamik Ödeme Kalemleri (Nakit/Döviz/Altın + Kart/POS) & Satış Özeti
    const [step, setStep] = useState(1);

    const [customerId, setCustomerId] = useState(customers[0]?.id || '');
    const [deviceId, setDeviceId] = useState('');
    const [agreedSalePriceTL, setAgreedSalePriceTL] = useState('');
    const [deviceResetTick, setDeviceResetTick] = useState(0);
    const [pendingDevice, setPendingDevice] = useState(null); // Confirmation modal before selecting sale device
    const [pendingLoading, setPendingLoading] = useState(false); // Loading state while querying device info & history
    const [tradeIns, setTradeIns] = useState([]); // dynamic list of trade-in devices

    const triggerDeviceCheck = (dev) => {
      setPendingDevice(dev);
      setPendingLoading(true);
      setTimeout(() => {
        setPendingLoading(false);
      }, 420);
    };

    const handleCancelDeviceSelection = () => {
      setPendingLoading(false);
      setPendingDevice(null);
      setDeviceId('');
      setAgreedSalePriceTL('');
      setDeviceResetTick((n) => n + 1);
    };
    const [cashItems, setCashItems] = useState([]); // dynamic list of cash/currency/gold items
    const [cardItems, setCardItems] = useState([]); // dynamic list of bank/POS card items
    const [giftItems, setGiftItems] = useState([]); // dynamic list of gift accessories (deducted from stock & kasa!)
    const [giftModelFilter, setGiftModelFilter] = useState('__auto__'); // '__auto__' | 'all' | specific model name
    const [giftCategoryFilter, setGiftCategoryFilter] = useState('all'); // 'all' | category name
    const [note, setNote] = useState('');

    useEffect(() => {
      setPage(1);
    }, [period, typeFilter, methodFilter]);

    useEffect(() => {
      if (initialFilter?.period) setPeriod(initialFilter.period);
    }, [initialFilter]);

    useEffect(() => {
      if (openNewTrigger > 0) {
        openNewModal();
        if (onConsumeTrigger) onConsumeTrigger();
      }
    }, [openNewTrigger]);

    const inStockDevices = useMemo(() => devices.filter((d) => d.status === 'Stokta'), [devices]);
    // Satış tahsilatı sadece aktif Banka / POS hesaplarına yapılır (dükkanın kendi kredi kartına değil)
    const bankAccounts = useMemo(() => accounts.filter((a) => !a.deletedAt && a.type !== 'merkez_kasa'), [accounts]);

    const openNewModal = () => {
      setEditingSaleId(null);
      setStep(1);
      setCustomerId('');
      setDeviceId('');
      setAgreedSalePriceTL('');
      setTradeIns([]);
      setCashItems([createEmptyCashItem(0)]);
      setCardItems([]);
      setGiftItems([]);
      setGiftModelFilter('__auto__');
      setGiftCategoryFilter('all');
      setNote('');
      setModalOpen(true);
    };

    const openEditModal = (sale) => {
      setEditingSaleId(sale.id);
      setStep(2);
      setCustomerId(sale.customerId);
      setDeviceId(sale.deviceId);
      setAgreedSalePriceTL(String(sale.totalAmountTL || ''));
      setTradeIns(
        (sale.tradeInDevices || []).map((t, idx) => ({
          ...createEmptyTradeIn(catalog),
          uid: 'ti-edit-' + idx,
          brand: t.brand || 'Apple',
          model: t.model || t.label || '',
          imei: t.imei || '',
          valueTL: t.valueTL || 0,
          ready: true,
        }))
      );
      setCashItems(
        sale.cashAmountTL > 0
          ? [{
              uid: 'cash-edit-1',
              currency: sale.cashCurrency || 'TL',
              qty: sale.cashQty || 1,
              rate: sale.cashCurrency === 'TL' ? sale.cashAmountTL : sale.cashRate,
              totalTL: sale.cashAmountTL,
            }]
          : []
      );
      setCardItems(
        Array.isArray(sale.cardPayments) && sale.cardPayments.length > 0
          ? sale.cardPayments.map((cp, idx) => ({
              uid: `card-edit-${idx}`,
              accountId: cp.accountId || bankAccounts[0]?.id || '',
              amountTL: cp.amountTL || '',
              commissionTL: cp.commissionTL || '',
            }))
          : sale.cardAmountTL > 0
          ? [{ uid: 'card-edit-1', accountId: sale.cardAccountId || bankAccounts[0]?.id || '', amountTL: sale.cardAmountTL, commissionTL: '' }]
          : []
      );
      setGiftItems(
        (sale.giftAccessories || []).map((g, idx) => ({
          uid: 'gift-edit-' + idx,
          accessoryId: g.accessoryId,
          qty: g.qty || 1,
        }))
      );
      setNote(sale.note || '');
      setModalOpen(true);
    };

    const addTradeInDevice = () => {
      setTradeIns((prev) => [...prev, createEmptyTradeIn(catalog)]);
    };

    const updateTradeIn = (uid, patch) => {
      setTradeIns((prev) => prev.map((t) => (t.uid === uid ? { ...t, ...patch } : t)));
    };

    const removeTradeIn = (uid) => {
      setTradeIns((prev) => prev.filter((t) => t.uid !== uid));
    };

    const validateTradeIn = (t) => {
      const missing = [];
      if (!t.brand) missing.push('Marka');
      if (!t.model) missing.push('Model');
      if (!t.imei || t.imei.trim().length < 4) missing.push('IMEI (en az 4 hane)');
      if (!(Number(t.valueTL) > 0)) missing.push('Takas Değeri');
      return missing;
    };

    const confirmTradeIn = (uid) => {
      const t = tradeIns.find((x) => x.uid === uid);
      if (!t) return;
      if (validateTradeIn(t).length > 0) return;
      updateTradeIn(uid, { ready: true });
    };

    // Check if Step 1 is completely ready (customer + device + agreed sale price > 0 + all added trade-in devices confirmed!)
    const unconfirmedTradeIns = tradeIns.filter((t) => !t.ready);
    const targetSalePriceTL = Number(agreedSalePriceTL) || 0;
    const step1Missing = [];
    if (!customerId) step1Missing.push('Müşteri seçimi');
    if (!deviceId) step1Missing.push('Satılacak cihaz seçimi');
    if (deviceId && !(targetSalePriceTL > 0)) step1Missing.push('Cihaz satış tutarı (₺)');
    if (unconfirmedTradeIns.length > 0) step1Missing.push(`${unconfirmedTradeIns.length} adet takas cihazı onayı`);
    const canProceedStep2 = step1Missing.length === 0;

    // Select2 option lists (Satılacak cihaz prioritizes Stok Kodu search!)
    const customerSelectOptions = useMemo(
      () => customers.map((c) => ({ value: c.id, label: `${c.name} (${c.phone})`, searchKey: `${c.name} ${c.phone} ${c.type}` })),
      [customers]
    );

    const saleDeviceSelectOptions = useMemo(() => {
      const list = editingSaleId ? devices : inStockDevices;
      return list.map((d) => ({
        value: d.id,
        label: `#${d.stockCode} — ${d.brand} ${d.model} (${d.storage}) • ${formatTRY(d.salePriceTL)}`,
        searchKey: `${d.stockCode} #${d.stockCode} ${d.imei} ${d.brand} ${d.model}`,
      }));
    }, [editingSaleId, devices, inStockDevices]);

    const bankCardSelectOptions = useMemo(
      () => bankAccounts.map((a) => ({
        value: a.id,
        label: `${a.name} (${a.type === 'kredi_karti' ? 'Kredi Kartı • ' : ''}${a.cardNumber})`,
        searchKey: `${a.name} ${a.bankName} ${a.cardNumber} ${a.type === 'kredi_karti' ? 'kredi karti' : 'banka pos'}`,
      })),
      [bankAccounts]
    );

    const soldDeviceObj = useMemo(() => devices.find((d) => d.id === deviceId) || null, [devices, deviceId]);

    const giftModelSelectOptions = useMemo(() => {
      const modelSet = new Set();
      accessories.forEach((a) => {
        if (a.deviceModel && a.deviceModel !== 'Tüm Cihazlar' && a.deviceModel !== 'Tüm Modeller') {
          modelSet.add(a.deviceModel);
        }
      });
      const opts = [];
      if (soldDeviceObj) {
        opts.push({
          value: '__auto__',
          label: `Seçilen Telefon: ${soldDeviceObj.brand} ${soldDeviceObj.model} (+ Evrensel)`,
          searchKey: `${soldDeviceObj.brand} ${soldDeviceObj.model} secilen telefon uyumlu`,
        });
      }
      opts.push({ value: 'all', label: 'Tüm Telefon Modelleri (Filtresiz)', searchKey: 'tumu tum modeller hepsi' });
      opts.push({ value: '__evrensel__', label: 'Sadece Evrensel / Tüm Cihazlar', searchKey: 'evrensel genel' });
      Array.from(modelSet).sort().forEach((m) => {
        opts.push({ value: m, label: m, searchKey: m });
      });
      return opts;
    }, [accessories, soldDeviceObj]);

    const giftCategorySelectOptions = useMemo(() => {
      const seen = new Map();
      const norm = (s) => String(s || '').trim().toLocaleLowerCase('tr-TR');
      (catalog?.accessoryCategories || []).forEach((c) => {
        const k = norm(c);
        if (k && !seen.has(k)) seen.set(k, c);
      });
      accessories.forEach((a) => {
        const k = norm(a.category);
        if (k && !seen.has(k)) seen.set(k, a.category);
      });
      return [
        { value: 'all', label: 'Tüm Aksesuar Kategorileri', searchKey: 'tumu hepsi' },
        ...Array.from(seen.values()).map((c) => ({ value: c, label: c, searchKey: c })),
      ];
    }, [catalog, accessories]);

    const filteredGiftAccessories = useMemo(() => {
      return accessories.filter((a) => {
        if (giftCategoryFilter !== 'all' && String(a.category || '').trim().toLocaleLowerCase('tr-TR') !== String(giftCategoryFilter).trim().toLocaleLowerCase('tr-TR')) return false;
        const m = (a.deviceModel || '').toLowerCase();
        const isUniversal = a.devicePlatform === 'Evrensel' || m === 'tüm cihazlar' || m === 'tüm modeller';
        if (giftModelFilter === '__auto__' && soldDeviceObj) {
          const targetModel = (soldDeviceObj.model || '').toLowerCase();
          const targetBrand = (soldDeviceObj.brand || '').toLowerCase();
          const matchesExact = m === targetModel || (targetModel && m.includes(targetModel));
          const matchesBrandAll = m === 'tüm modeller' && (a.deviceBrand || '').toLowerCase() === targetBrand;
          const matchesPlatformAll = a.devicePlatform === soldDeviceObj.platform && (a.deviceBrand === 'Tüm Markalar' || m === 'tüm modeller');
          if (!matchesExact && !matchesBrandAll && !matchesPlatformAll && !isUniversal) return false;
        } else if (giftModelFilter === '__evrensel__') {
          if (!isUniversal) return false;
        } else if (giftModelFilter !== 'all' && giftModelFilter !== '__auto__') {
          if (a.deviceModel !== giftModelFilter && !isUniversal) return false;
        }
        return true;
      });
    }, [accessories, giftModelFilter, giftCategoryFilter, soldDeviceObj]);

    const getGiftAccessoryOptionsForRow = (currentSelectedId) => {
      const list = filteredGiftAccessories;
      const opts = list.map((a) => ({
        value: a.id,
        label: `${a.name} (${a.category} • ${a.deviceModel}) • Stok: ${a.stock} • Maliyet: ${formatTRY(a.purchasePrice)}`,
        searchKey: `${a.name} ${a.barcode} ${a.category} ${a.deviceModel} ${a.deviceBrand}`,
      }));
      if (currentSelectedId && !list.some((a) => a.id === currentSelectedId)) {
        const cur = accessories.find((a) => a.id === currentSelectedId);
        if (cur) {
          opts.unshift({
            value: cur.id,
            label: `${cur.name} (${cur.category} • ${cur.deviceModel}) • Stok: ${cur.stock} • Maliyet: ${formatTRY(cur.purchasePrice)}`,
            searchKey: `${cur.name} ${cur.barcode} ${cur.category} ${cur.deviceModel}`,
          });
        }
      }
      return opts;
    };

    const totalGiftCostPreview = useMemo(() => {
      return giftItems.reduce((sum, g) => {
        const item = accessories.find((a) => a.id === g.accessoryId);
        return sum + (Number(g.qty) || 0) * (Number(item?.purchasePrice) || 0);
      }, 0);
    }, [giftItems, accessories]);

    // Compute dynamic method label & totals
    const totalCashTL = cashItems.reduce((s, c) => s + (Number(c.totalTL) || 0), 0);
    const totalCardTL = cardItems.reduce((s, c) => s + (Number(c.amountTL) || 0), 0);
    const totalTradeInTL = tradeIns.reduce((s, t) => s + (Number(t.valueTL) || 0), 0);
    const computedTotalTL = totalCashTL + totalCardTL + totalTradeInTL;

    // Strict Step 2 payment validation: every added payment row MUST be filled!
    const step2Errors = useMemo(() => {
      const errs = [];
      if (cashItems.length === 0 && cardItems.length === 0 && tradeIns.length === 0) {
        errs.push('En az bir ödeme yöntemi (Nakit, Kart veya Takas Cihazı) ekleyin');
      }
      cashItems.forEach((ci, idx) => {
        if (ci.currency === 'TL') {
          if (!(Number(ci.totalTL) > 0)) errs.push(`${idx + 1}. Nakit tutarı zorunlu`);
        } else {
          if (!(Number(ci.qty) > 0) || !(Number(ci.rate) > 0)) {
            errs.push(`${idx + 1}. ${ci.currency} için miktar ve kur zorunlu`);
          }
        }
      });
      cardItems.forEach((card, idx) => {
        if (!card.accountId) errs.push(`${idx + 1}. Kart için banka/POS seçimi zorunlu`);
        if (!(Number(card.amountTL) > 0)) errs.push(`${idx + 1}. Kart çekim tutarı zorunlu`);
      });
      return errs;
    }, [cashItems, cardItems, tradeIns.length]);

    const canSubmitSale = canProceedStep2 && step2Errors.length === 0;

    const derivedMethodId = useMemo(() => {
      const hasCash = totalCashTL > 0 || (cashItems.length > 0 && totalCardTL === 0 && tradeIns.length === 0);
      const hasCard = totalCardTL > 0 || cardItems.length > 0;
      const tiCount = tradeIns.length;
      if (tiCount >= 2 && !hasCash && !hasCard) return 'cihaz+cihaz';
      if (hasCash && tiCount > 0 && hasCard) return 'nakit+cihaz+kart';
      if (hasCash && tiCount > 0) return 'nakit+cihaz';
      if (tiCount > 0 && hasCard) return 'cihaz+kart';
      if (hasCash && hasCard) return 'nakit+kart';
      if (hasCard) return 'kart';
      return 'nakit';
    }, [totalCashTL, totalCardTL, cashItems.length, cardItems.length, tradeIns.length]);

    const derivedMethodDisplay = useMemo(() => {
      const parts = [];
      if (cashItems.length > 0 && (totalCashTL > 0 || (cardItems.length === 0 && tradeIns.length === 0))) parts.push('Nakit');
      if (tradeIns.length === 1) parts.push('Cihaz');
      if (tradeIns.length > 1) parts.push(`${tradeIns.length} Cihaz`);
      if (cardItems.length > 0 && totalCardTL > 0) parts.push(cardItems.length > 1 ? `${cardItems.length} Kart` : 'Kart');
      return parts.length > 0 ? parts.join(' + ') : 'Nakit';
    }, [cashItems.length, cardItems.length, tradeIns.length, totalCashTL, totalCardTL]);

    const filteredSales = useMemo(() => {
      if (typeFilter === 'accessory') return [];
      return sales.filter((s) => {
        if (!isInPeriod(s.date, period)) return false;
        if (methodFilter !== 'all' && s.method !== methodFilter) return false;
        return true;
      });
    }, [sales, period, methodFilter, typeFilter]);

    const filteredAccessorySales = useMemo(() => {
      if (typeFilter === 'device') return [];
      return (accessorySales || []).filter((as) => {
        if (as.isGift) return false;
        if (!isInPeriod(as.date, period)) return false;
        if (methodFilter !== 'all') {
          if (methodFilter === 'nakit' && as.paymentMethod !== 'nakit') return false;
          if (methodFilter === 'kart' && as.paymentMethod !== 'kart') return false;
          if (methodFilter !== 'nakit' && methodFilter !== 'kart') return false;
        }
        return true;
      });
    }, [accessorySales, period, methodFilter, typeFilter]);

    const combinedSalesRows = useMemo(() => {
      const devRows = filteredSales.map((s) => ({ kind: 'device', date: s.date, id: s.id, data: s }));
      const accRows = filteredAccessorySales.map((as) => ({ kind: 'accessory', date: as.date, id: as.id, data: as }));
      return [...devRows, ...accRows].sort((a, b) => new Date(b.date) - new Date(a.date));
    }, [filteredSales, filteredAccessorySales]);

    const customerMap = useMemo(() => new Map(customers.map((c) => [c.id, c])), [customers]);
    const deviceMap = useMemo(() => new Map(devices.map((d) => [d.id, d])), [devices]);
    const accountMap = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);
    const getCustomerName = (id) => (customerMap.get(id) || { name: '-' }).name;
    const getDevice = (id) => deviceMap.get(id);
    const getAccountName = (id) => (accountMap.get(id) || { name: '-' }).name;

    // Build line-by-line device history for the pendingDevice confirmation modal
    const pendingDeviceHistory = useMemo(() => {
      if (!pendingDevice) return [];
      const matchingIds = new Set(
        devices
          .filter((d) => d.id === pendingDevice.id || (pendingDevice.imei && pendingDevice.imei !== '-' && d.imei === pendingDevice.imei))
          .map((d) => d.id)
      );

      let purchases = [];
      if (pendingDevice.purchaseHistory && pendingDevice.purchaseHistory.length > 0) {
        purchases = pendingDevice.purchaseHistory;
      } else {
        purchases = devices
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

      const devSales = sales.filter((s) => matchingIds.has(s.deviceId));
      const devReturns = returns.filter((r) => matchingIds.has(r.deviceId));

      return [
        ...purchases.map((p, idx) => ({
          id: `ph-${p.id || idx}`,
          type: 'purchase',
          badge: `${idx + 1}. Alış`,
          date: p.date,
          party: getCustomerName(p.fromCustomerId),
          summary: `${p.region || '-'} / ${p.invoiceType || '-'} • ${formatCurrencyDetail(p.currency, p.qty, p.rate, p.amountTL)}`,
          batteryHealth: p.batteryHealth != null ? p.batteryHealth : pendingDevice.batteryHealth,
          notes: Array.isArray(p.notes) && p.notes.length > 0 ? p.notes : (p.note ? [p.note] : []),
          amountTL: p.amountTL,
        })),
        ...devSales.map((s, idx) => {
          const cardInfo = Array.isArray(s.cardPayments) && s.cardPayments.length > 0
            ? s.cardPayments.filter((cp) => Number(cp.amountTL) > 0).map((cp) => `${getAccountName(cp.accountId)}: ${formatTRY(cp.amountTL)}`).join(', ')
            : (s.cardAmountTL > 0 ? `${getAccountName(s.cardAccountId)}: ${formatTRY(s.cardAmountTL)}` : '');
          return {
            id: `sh-${s.id || idx}`,
            type: 'sale',
            badge: `${idx + 1}. Satış`,
            date: s.date,
            party: getCustomerName(s.customerId),
            summary: `${s.methodLabel || getSaleMethodLabel(s.method)}${cardInfo ? ` • Kart: ${cardInfo}` : ''}${s.note ? ` • ${s.note}` : ''}`,
            batteryHealth: s.deviceSnapshot?.batteryHealth ?? null,
            notes: s.deviceSnapshot?.notes || [],
            amountTL: s.totalAmountTL,
          };
        }),
        ...devReturns.map((r, idx) => ({
          id: `rh-${r.id || idx}`,
          type: 'return',
          badge: `${idx + 1}. Geri Alım`,
          date: r.date,
          party: getCustomerName(r.customerId),
          summary: `${r.returnMethod}${r.refundAccountId ? ` (${getAccountName(r.refundAccountId)})` : ''}${r.exchange?.summary ? ` • ${r.exchange.summary}` : ''}${r.reason ? ` • ${r.reason}` : ''}`,
          batteryHealth: r.deviceSnapshot?.batteryHealth ?? null,
          notes: r.deviceSnapshot?.notes || [],
          amountTL: r.amountTL,
        })),
      ].sort((a, b) => new Date(b.date) - new Date(a.date));
    }, [pendingDevice, devices, sales, returns, customers]);

    const handleQuickCustomerSave = () => {
      if (!quickCustName.trim() || quickCustSaving) return;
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
        setCustomerId(created.id);
        setQuickCustName('');
        setQuickCustTc('');
        setQuickCustPhone('');
        setQuickCustType('Bireysel');
        setQuickCustSaving(false);
        setQuickCustOpen(false);
      }, 450);
    };

    const handleFinalSubmit = async (e) => {
      e.preventDefault();
      if (!canSubmitSale) return;

      const primaryCash = cashItems[0] || { currency: 'TL', qty: 0, rate: 0, totalTL: 0 };
      const primaryCard = cardItems[0] || { accountId: '', amountTL: 0 };
      const soldDev = devices.find((d) => d.id === deviceId);
      const custObj = customers.find((c) => c.id === customerId);

      if (window.App.confirm) {
        const ok = await window.App.confirm({
          title: editingSaleId ? 'Satış Güncellemesini Onayla' : 'Satışı Onayla',
          message: editingSaleId
            ? 'Satış bilgileri ve ilgili kasa/kart bakiyeleri güncellenecek.'
            : 'Cihaz satıldı olarak işaretlenecek ve ödeme kalemleri kasaya/kartlara işlenecek.',
          confirmText: editingSaleId ? 'Güncellemeyi Onayla' : 'Satışı Tamamla',
          tone: 'emerald',
          details: [
            { label: 'Müşteri', value: custObj?.name || '-' },
            { label: 'Cihaz', value: soldDev ? `${soldDev.brand} ${soldDev.model} (#${soldDev.stockCode})` : '-' },
            { label: 'Yöntem', value: derivedMethodDisplay },
            { label: 'Toplam Tutar', value: formatTRY(computedTotalTL) },
          ],
        });
        if (!ok) return;
      }

      const tradeInDevices = tradeIns.map((t) => {
        const sc = generateStockCode(t.imei, devices);
        const fBrand = t.brand === 'Özel Marka...' ? (t.customBrand || '').trim() : (t.brand || '').trim();
        const fModel = t.model === 'Özel Model...' ? (t.customModel || '').trim() : (t.model || '').trim();
        const fColor = t.color === 'Özel Renk...' ? (t.customColor || '').trim() : (t.color || '').trim();
        const fStorage = t.storage === 'Özel Hafıza...' ? (t.customStorage || '').trim() : (t.storage || '').trim();
        return {
          label: sc.code ? `${fBrand} ${fModel} (Stok: #${sc.code})` : `${fBrand} ${fModel}`,
          platform: t.platform,
          brand: fBrand,
          model: fModel,
          color: fColor,
          ram: t.ram,
          storage: fStorage,
          imei: t.imei.trim(),
          imei2: t.imei2.trim(),
          serialNo: (t.serialNo || '').trim(),
          stockCode: sc.code,
          region: t.region,
          invoiceType: t.invoiceType || '',
          condition: t.condition || 'İkinci El',
          batteryHealth: t.batteryHealth,
          warrantyEnd: t.warrantyEnd || '',
          note: (t.note || '').trim(),
          valueTL: Number(t.valueTL) || 0,
        };
      });

      const payload = {
        customerId,
        deviceId,
        method: derivedMethodId,
        methodLabel: derivedMethodDisplay,
        totalAmountTL: computedTotalTL,
        cashAmountTL: totalCashTL,
        cashCurrency: primaryCash.currency,
        cashQty: Number(primaryCash.qty) || 0,
        cashRate: Number(primaryCash.rate) || 0,
        cashPayments: cashItems,
        cardAmountTL: totalCardTL,
        cardAccountId: primaryCard.accountId,
        cardPayments: cardItems.map((cp) => {
          const toAccount = Number(cp.amountTL) || 0;
          const comm = Math.max(0, Number(cp.commissionTL) || 0);
          return {
            ...cp,
            amountTL: toAccount,
            commissionTL: comm,
            chargedTotalTL: Math.round((toAccount + comm) * 100) / 100,
          };
        }),
        tradeInDevices,
        giftAccessories: giftItems.filter((g) => g.accessoryId && Number(g.qty) > 0),
        note: note.trim(),
      };

      if (editingSaleId) {
        onEditSale(editingSaleId, payload);
      } else {
        onCreateSale(payload);
      }
      setModalOpen(false);
    };

    const totalRevenue =
      filteredSales.reduce((s, x) => s + (Number(x.totalAmountTL) || 0), 0) +
      filteredAccessorySales.reduce((s, x) => s + (Number(x.totalSaleTL) || 0), 0);
    const totalProfit =
      filteredSales.reduce((s, x) => s + ((Number(x.totalAmountTL) || 0) - (Number(x.purchaseCostTL) || 0)), 0) +
      filteredAccessorySales.reduce((s, x) => s + ((Number(x.totalSaleTL) || 0) - (Number(x.totalCostTL) || 0)), 0);

    return (
      <div className="space-y-4">
        {/* TOP FILTER BAR */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <PeriodFilter value={period} onChange={setPeriod} />
            <div className="inline-flex bg-slate-100 p-1 rounded-xl">
              {[
                { id: 'all', label: 'Tümü' },
                { id: 'device', label: 'Cihaz' },
                { id: 'accessory', label: 'Aksesuar' },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTypeFilter(t.id)}
                  className={`px-3 py-1 text-xs font-semibold rounded-lg transition ${
                    typeFilter === t.id ? 'bg-white text-brand-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <select
              value={methodFilter}
              onChange={(e) => setMethodFilter(e.target.value)}
              className="px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl"
            >
              <option value="all">Tüm Satış Yöntemleri</option>
              {SALE_METHODS.map((m) => (
                <option key={m.id} value={m.id}>{m.label}</option>
              ))}
            </select>
          </div>

          <button
            onClick={openNewModal}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-xl bg-brand-600 text-white hover:bg-brand-700"
          >
            <Icon name="plus" className="w-4 h-4" />
            <span>Yeni Satış Oluştur</span>
          </button>
        </div>

        {/* SALES SUMMARY STRIP */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <div className="bg-white rounded-xl border border-slate-200 p-3.5">
            <div className="text-[11px] text-slate-500 font-semibold">Satış Adedi</div>
            <div className="text-xl font-extrabold text-slate-900 mt-1">
              {combinedSalesRows.length}
              <span className="text-xs font-medium text-slate-500 ml-1.5">
                ({filteredSales.length} cihaz • {filteredAccessorySales.length} aksesuar)
              </span>
            </div>
          </div>
          <div className="bg-white rounded-xl border border-slate-200 p-3.5">
            <div className="text-[11px] text-slate-500 font-semibold">Toplam Ciro</div>
            <div className="text-xl font-extrabold text-brand-700 mt-1">{formatTRY(totalRevenue)}</div>
          </div>
          <div className="col-span-2 sm:col-span-1 bg-white rounded-xl border border-slate-200 p-3.5">
            <div className="text-[11px] text-slate-500 font-semibold">Toplam Net Kâr</div>
            <div className="text-xl font-extrabold text-emerald-600 mt-1">+{formatTRY(totalProfit)}</div>
          </div>
        </div>

        {/* SALES TABLE */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-100 text-xs text-slate-500">
            Satıra <strong>çift tıklayarak</strong> alışveriş özetini görebilir, cihaz satışlarında <strong>Düzenle</strong> ile güncelleme yapabilirsiniz.
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-slate-500 text-xs uppercase border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 font-semibold">Tarih</th>
                  <th className="px-4 py-3 font-semibold">Ürün / Cihaz & Alış Kaynağı</th>
                  <th className="px-4 py-3 font-semibold">Müşteri</th>
                  <th className="px-4 py-3 font-semibold">Satış Yöntemi & Ödeme Detayı</th>
                  <th className="px-4 py-3 font-semibold text-right">Satış</th>
                  <th className="px-4 py-3 font-semibold text-right">Kâr</th>
                  <th className="px-4 py-3 font-semibold text-right">İşlem</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {combinedSalesRows.slice((page - 1) * pageSize, page * pageSize).map((row) => {
                  if (row.kind === 'accessory') {
                    const as = row.data;
                    const profit = (Number(as.totalSaleTL) || 0) - (Number(as.totalCostTL) || 0);
                    return (
                      <tr
                        key={`acc-${as.id}`}
                        onDoubleClick={() => setDetailAccSale(as)}
                        onClick={() => { if (window.innerWidth < 768) setDetailAccSale(as); }}
                        className="clickable-row bg-emerald-50/20"
                      >
                        <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">{formatDateTimeTR(as.date)}</td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-1.5">
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                              Aksesuar
                            </span>
                            <span className="font-semibold text-slate-900">{as.accessoryName} (×{as.qty})</span>
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            {as.category} • {as.deviceModel || 'Evrensel'} • Maliyet: {formatTRY(as.totalCostTL)}
                          </div>
                        </td>
                        <td className="px-4 py-3 font-medium text-slate-800">{getCustomerName(as.customerId)}</td>
                        <td className="px-4 py-3">
                          <span className="inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            {as.paymentMethod === 'kart' ? 'Kart / POS' : 'Nakit'}
                          </span>
                          <div className="text-[11px] text-slate-500 mt-1">
                            {as.paymentMethod === 'kart' ? getAccountName(as.accountId) : 'Merkez Kasa'}
                            {as.note ? ` • ${as.note}` : ''}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right font-bold text-slate-900">{formatTRY(as.totalSaleTL)}</td>
                        <td className="px-4 py-3 text-right font-bold text-emerald-600">+{formatTRY(profit)}</td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={(e) => { e.stopPropagation(); setDetailAccSale(as); }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 text-slate-700 hover:bg-emerald-50 hover:text-emerald-700"
                          >
                            Detay
                          </button>
                        </td>
                      </tr>
                    );
                  }
                  const s = row.data;
                  const dev = getDevice(s.deviceId);
                  const profit = s.totalAmountTL - s.purchaseCostTL;
                  return (
                    <tr
                      key={s.id}
                      onDoubleClick={() => setDetailSale({ sale: s, device: dev })}
                      className="clickable-row"
                    >
                      <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">{formatDateTimeTR(s.date)}</td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-900">{dev ? `${dev.brand} ${dev.model} (#${dev.stockCode})` : 'Cihaz'}</div>
                        <div className="text-[11px] text-slate-500">
                          Alış: {dev ? `${getCustomerName(dev.purchasedFromId)} • ${formatCurrencyDetail(dev.purchaseCurrency, dev.purchaseQty, dev.purchaseRate, dev.purchasePriceTL)}` : formatTRY(s.purchaseCostTL)}
                        </div>
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-800">{getCustomerName(s.customerId)}</td>
                      <td className="px-4 py-3">
                        <span className="inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold bg-brand-50 text-brand-700 border border-brand-200">
                          {s.methodLabel || getSaleMethodLabel(s.method)}
                        </span>
                        <div className="text-[11px] text-slate-500 mt-1 space-x-2">
                          {s.cashAmountTL > 0 && <span>Nakit: {formatCurrencyDetail(s.cashCurrency, s.cashQty, s.cashRate, s.cashAmountTL)}</span>}
                          {s.cardAmountTL > 0 && <span>Kart ({getAccountName(s.cardAccountId)}): {formatTRY(s.cardAmountTL)}</span>}
                          {s.tradeInDevices?.length > 0 && <span>Takas: {s.tradeInDevices.length} cihaz</span>}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right font-bold text-slate-900">{formatTRY(s.totalAmountTL)}</td>
                      <td className="px-4 py-3 text-right font-bold text-emerald-600">+{formatTRY(profit)}</td>
                      <td className="px-4 py-3 text-right">
                        <button
                          onClick={(e) => { e.stopPropagation(); openEditModal(s); }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 text-slate-700 hover:bg-brand-50 hover:text-brand-700 hover:border-brand-200"
                        >
                          <Icon name="edit" className="w-3.5 h-3.5" />
                          <span>Düzenle</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
                {combinedSalesRows.length === 0 && (
                  <tr><td colSpan="7" className="px-4 py-8 text-center text-slate-400">Satış kaydı bulunamadı.</td></tr>
                )}
              </tbody>
            </table>
          </div>
          <Pagination
            totalItems={combinedSalesRows.length}
            page={page}
            pageSize={pageSize}
            onPageChange={setPage}
            onPageSizeChange={(sz) => { setPageSize(sz); setPage(1); }}
          />
        </div>

        {/* AKSESUAR SATIŞI DETAY MODAL */}
        <Modal
          open={!!detailAccSale}
          onClose={() => setDetailAccSale(null)}
          title="Aksesuar Satışı Özeti"
          subtitle={detailAccSale ? formatDateTimeTR(detailAccSale.date) : ''}
          size="md"
        >
          {detailAccSale && (
            <div className="space-y-4 text-xs">
              <div className="bg-emerald-900 text-white rounded-2xl p-4 flex items-center justify-between gap-3">
                <div>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white/15">Aksesuar Satışı</span>
                  <div className="text-base font-extrabold mt-1">{detailAccSale.accessoryName}</div>
                  <div className="text-emerald-200">{detailAccSale.category} • {detailAccSale.deviceModel || 'Evrensel'}</div>
                </div>
                <div className="text-right">
                  <div className="text-[10px] uppercase text-emerald-200">Toplam Satış</div>
                  <div className="text-lg font-extrabold">{formatTRY(detailAccSale.totalSaleTL)}</div>
                </div>
              </div>
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-1.5">
                <div className="flex justify-between"><span className="text-slate-500">Müşteri:</span><span className="font-bold text-slate-900">{getCustomerName(detailAccSale.customerId)}</span></div>
                <div className="flex justify-between"><span className="text-slate-500">Adet × Birim Fiyat:</span><span className="font-bold text-slate-900">{detailAccSale.qty} × {formatTRY(detailAccSale.unitSaleTL)}</span></div>
                <div className="flex justify-between"><span className="text-slate-500">Toplam Maliyet:</span><span className="font-semibold text-slate-700">{formatTRY(detailAccSale.totalCostTL)}</span></div>
                <div className="flex justify-between"><span className="text-slate-500">Net Kâr:</span><span className="font-extrabold text-emerald-600">+{formatTRY((detailAccSale.totalSaleTL || 0) - (detailAccSale.totalCostTL || 0))}</span></div>
                <div className="flex justify-between"><span className="text-slate-500">Tahsilat:</span><span className="font-bold text-brand-700">{detailAccSale.paymentMethod === 'kart' ? getAccountName(detailAccSale.accountId) : 'Nakit (Merkez Kasa)'}</span></div>
                {detailAccSale.note && <div className="pt-1 border-t border-slate-200 text-slate-600"><strong>Not:</strong> {detailAccSale.note}</div>}
              </div>
            </div>
          )}
        </Modal>

        {/* NEW / EDIT SALE 2-STEP DYNAMIC MODAL */}
        <Modal
          open={modalOpen}
          onClose={() => setModalOpen(false)}
          title={editingSaleId ? 'Satış Kaydını Düzenle' : 'Yeni Satış Oluştur'}
          subtitle="Dinamik Nakit / Kart / Çoklu Takas Cihazı • Önce takas cihaz bilgileri doğrulanır, sonra ödeme adımına geçilir"
          size="xl"
        >
          <form onSubmit={handleFinalSubmit} className="space-y-5">
            {/* STEP INDICATOR */}
            <div className="grid grid-cols-2 gap-2 bg-slate-100 p-1.5 rounded-xl">
              <button
                type="button"
                onClick={() => setStep(1)}
                className={`py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-2 transition ${
                  step === 1 ? 'bg-white text-brand-700 shadow-xs' : 'text-slate-600'
                }`}
              >
                <span className={`w-5 h-5 rounded-full text-[11px] flex items-center justify-center ${step === 1 ? 'bg-brand-600 text-white' : 'bg-emerald-600 text-white'}`}>
                  {step > 1 ? '✓' : '1'}
                </span>
                <span>1. Adım: Müşteri, Cihaz & Takas Kaydı</span>
              </button>
              <button
                type="button"
                disabled={!canProceedStep2}
                onClick={() => { if (canProceedStep2) setStep(2); }}
                className={`py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-2 transition disabled:opacity-50 disabled:cursor-not-allowed ${
                  step === 2 ? 'bg-white text-brand-700 shadow-xs' : 'text-slate-600'
                }`}
              >
                <span className={`w-5 h-5 rounded-full text-[11px] flex items-center justify-center ${step === 2 ? 'bg-brand-600 text-white' : 'bg-slate-300 text-slate-700'}`}>
                  2
                </span>
                <span>2. Adım: Dinamik Ödeme & Onay</span>
              </button>
            </div>

            {/* ================= STEP 1: MÜŞTERİ + SATILACAK CİHAZ + TAKAS CİHAZ KAYDI ================= */}
            {step === 1 && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-xs font-semibold text-slate-700">Müşteri Seçimi * (Zorunlu)</label>
                      <button type="button" onClick={() => setQuickCustOpen(!quickCustOpen)} className="text-[11px] font-semibold text-brand-600 hover:underline">
                        + Hızlı Müşteri Ekle
                      </button>
                    </div>
                    <Select2
                      required
                      value={customerId}
                      onChange={(val) => setCustomerId(val)}
                      options={customerSelectOptions}
                      placeholder="Müşteri seçiniz..."
                      searchPlaceholder="Müşteri adı veya telefon ara..."
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Satılacak Cihaz * <span className="font-normal text-brand-600">(Stok kodu ile filtrele)</span>
                    </label>
                    <Select2
                      required
                      disabled={!!editingSaleId}
                      value={deviceId}
                      syncKey={`${deviceResetTick}-${pendingDevice ? 'pending' : 'idle'}`}
                      onChange={(val) => {
                        if (!val) {
                          setDeviceId('');
                          return;
                        }
                        if (val === deviceId) return;
                        const dev = devices.find((d) => d.id === val);
                        if (dev) {
                          triggerDeviceCheck(dev);
                        }
                      }}
                      options={saleDeviceSelectOptions}
                      placeholder="Stok kodu veya model ara (Örn: 8820)..."
                      searchPlaceholder="Stok kodu yazın (Örn: 8820, 4446)..."
                    />
                    {deviceId && (() => {
                      const sel = devices.find((d) => d.id === deviceId);
                      if (!sel) return null;
                      return (
                        <div className="mt-1.5 px-2.5 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-[11px] text-emerald-800 flex items-center justify-between gap-2">
                          <span>✓ Onaylı Cihaz: <strong>#{sel.stockCode} {sel.brand} {sel.model}</strong> ({sel.imei})</span>
                          <button type="button" onClick={() => triggerDeviceCheck(sel)} className="font-bold underline shrink-0">Bilgiler</button>
                        </div>
                      );
                    })()}
                  </div>
                </div>

                {/* CİHAZ SATIŞ TUTARI (SEÇİLDİKTEN SONRA ANLIK BELİRLENİR — 0 İSE MANUEL GİRİŞ ZORUNLU) */}
                {deviceId && (() => {
                  const sel = devices.find((d) => d.id === deviceId);
                  const missingPrice = !(targetSalePriceTL > 0);
                  const remainingPreview = targetSalePriceTL - totalTradeInTL;
                  return (
                    <div className={`rounded-2xl p-4 border-2 space-y-2.5 ${missingPrice ? 'bg-amber-50 border-amber-400' : 'bg-brand-50/50 border-brand-200'}`}>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="text-xs font-bold uppercase text-slate-900">
                            Cihaz Satış Tutarı (Müşteriye Satılacak Fiyat) <span className="text-rose-500">*</span>
                          </div>
                          <div className="text-[11px] text-slate-600">
                            {missingPrice
                              ? '⚠ Bu cihazın satış fiyatı 0 ₺. Devam etmek için anlaştığınız satış tutarını girin (Örn: 60000).'
                              : `Alış Maliyeti: ${formatTRY(sel?.purchasePriceTL || 0)} • Tahmini Kâr: ${formatTRY(targetSalePriceTL - (Number(sel?.purchasePriceTL) || 0))}`}
                          </div>
                        </div>
                        {sel && Number(sel.salePriceTL) > 0 && Number(agreedSalePriceTL) !== Number(sel.salePriceTL) && (
                          <button
                            type="button"
                            onClick={() => setAgreedSalePriceTL(String(sel.salePriceTL))}
                            className="text-[11px] font-semibold text-brand-700 bg-white border border-brand-200 px-2.5 py-1 rounded-lg hover:bg-brand-50"
                          >
                            Liste Fiyatını Al ({formatTRY(sel.salePriceTL)})
                          </button>
                        )}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                        <div className="relative">
                          <input
                            type="number"
                            min="1"
                            required
                            value={agreedSalePriceTL}
                            onChange={(e) => setAgreedSalePriceTL(e.target.value)}
                            placeholder="Örn: 60000"
                            className={`w-full px-3.5 py-2.5 text-base font-extrabold bg-white border-2 rounded-xl focus:outline-none focus:ring-2 ${
                              missingPrice ? 'border-amber-400 focus:ring-amber-500' : 'border-brand-300 focus:ring-brand-500 text-brand-900'
                            }`}
                          />
                          <span className="absolute right-3.5 top-3 text-sm font-bold text-slate-400">₺</span>
                        </div>
                        <div className="bg-white/90 border border-slate-200 rounded-xl px-3.5 py-2 text-xs space-y-0.5">
                          <div className="flex justify-between">
                            <span className="text-slate-500">Satış Tutarı:</span>
                            <strong className="text-slate-900">{formatTRY(targetSalePriceTL)}</strong>
                          </div>
                          {totalTradeInTL > 0 && (
                            <>
                              <div className="flex justify-between">
                                <span className="text-amber-700">Takas Cihazı Düşülen:</span>
                                <strong className="text-amber-800">-{formatTRY(totalTradeInTL)}</strong>
                              </div>
                              <div className="flex justify-between pt-1 border-t border-slate-100">
                                <span className="font-bold text-emerald-700">Kalan Nakit / Kart Tahsilatı:</span>
                                <strong className="text-emerald-700">{formatTRY(Math.max(0, remainingPreview))}</strong>
                              </div>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })()}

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

                {/* TAKAS / ALINAN CİHAZLAR BÖLÜMÜ (BİRDEN FAZLA CİHAZ BUTONLA EKLENİR) */}
                <div className="border border-amber-200 bg-amber-50/40 rounded-2xl p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-bold uppercase text-amber-900">
                        Takas / Alınan Cihazlar ({tradeIns.length} Cihaz)
                      </div>
                      <div className="text-[11px] text-amber-800/80">
                        Cihaz alımı varsa önce cihaz bilgilerini eksiksiz doldurup <strong>Stoğa Hazırla ✓</strong> ile onaylayın; sonra 2. adıma geçebilirsiniz.
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={addTradeInDevice}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-xl bg-amber-600 text-white hover:bg-amber-700 shadow-xs"
                    >
                      <Icon name="plus" className="w-4 h-4" />
                      <span>{tradeIns.length === 0 ? 'Takas Cihazı Ekle' : 'Başka Cihaz Daha Ekle'}</span>
                    </button>
                  </div>

                  {tradeIns.length === 0 && (
                    <div className="text-xs text-slate-500 bg-white/80 border border-dashed border-amber-300 rounded-xl p-3 text-center">
                      Bu satışta takas cihazı yoksa doğrudan <strong>2. Adım: Ödeme & Onay</strong> ekranına geçebilirsiniz.
                    </div>
                  )}

                  {tradeIns.map((t, index) => {
                    const missing = validateTradeIn(t);
                    const sc = generateStockCode(t.imei, devices);
                    const availBrands = (catalog?.brands || []).filter((b) => b.platform === t.platform);
                    const selBrandObj = availBrands.find((b) => b.name === t.brand);
                    const availModels = (catalog?.models || []).filter(
                      (m) => m.platform === t.platform && (!selBrandObj || m.brandId === selBrandObj.id)
                    );

                    if (t.ready) {
                      return (
                        <div key={t.uid} className="bg-emerald-50 border border-emerald-300 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-600 text-white">
                                {index + 1}. Cihaz Hazır ✓
                              </span>
                              <span className="font-bold text-sm text-slate-900">
                                {t.brand} {t.model} {sc.code ? `(#${sc.code})` : ''}
                              </span>
                            </div>
                            <div className="text-xs text-slate-600 mt-1">
                              IMEI 1: <span className="font-mono">{t.imei}</span>
                              {t.imei2 ? ` • IMEI 2: ${t.imei2}` : ''}
                              {' • '}{t.region} / {t.invoiceType} • {t.storage || '-'} {t.color || ''}
                              {t.platform === 'iPhone' && ` • Pil %${t.batteryHealth}`}
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="font-extrabold text-sm text-emerald-800">{formatTRY(t.valueTL)}</span>
                            <button
                              type="button"
                              onClick={() => updateTradeIn(t.uid, { ready: false })}
                              className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-white border border-slate-200 text-slate-700 hover:bg-slate-50"
                            >
                              Düzenle
                            </button>
                            <button
                              type="button"
                              onClick={() => removeTradeIn(t.uid)}
                              className="px-2 py-1 text-xs font-semibold rounded-lg text-rose-600 hover:bg-rose-50"
                            >
                              Kaldır
                            </button>
                          </div>
                        </div>
                      );
                    }

                    return (
                      <div key={t.uid} className="bg-white border-2 border-amber-300 rounded-xl p-4 space-y-3 shadow-xs">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-amber-900 uppercase">
                            {index + 1}. Takas Cihazı Bilgileri (Stoğa Kayıt İçin Zorunlu)
                          </span>
                          <button type="button" onClick={() => removeTradeIn(t.uid)} className="text-xs font-semibold text-rose-600 hover:underline">
                            Kaldır
                          </button>
                        </div>

                        {/* Platform */}
                        <div className="grid grid-cols-2 gap-2">
                          {['Android', 'iPhone'].map((p) => (
                            <button
                              key={p}
                              type="button"
                              onClick={() => updateTradeIn(t.uid, { platform: p, brand: p === 'iPhone' ? 'Apple' : '', model: '' })}
                              className={`py-1.5 text-xs font-bold rounded-lg border ${
                                t.platform === p
                                  ? (p === 'Android' ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-brand-700 text-white border-brand-700')
                                  : 'bg-slate-50 text-slate-600 border-slate-200'
                              }`}
                            >
                              {p}
                            </button>
                          ))}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Marka *</label>
                            <Select2
                              value={t.brand}
                              onChange={(val) => updateTradeIn(t.uid, { brand: val, model: val === 'Özel Marka...' ? 'Özel Model...' : '' })}
                              options={[
                                ...availBrands.map((b) => ({ value: b.name, label: b.name })),
                                ...(t.platform !== 'iPhone' ? [{ value: 'Özel Marka...', label: '+ Özel Marka Gir...' }] : []),
                              ]}
                              placeholder="Marka seçiniz"
                              searchPlaceholder="Marka ara..."
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Model *</label>
                            <Select2
                              value={t.model}
                              onChange={(val) => updateTradeIn(t.uid, { model: val })}
                              options={[
                                ...availModels.map((m) => ({ value: m.name, label: m.name })),
                                { value: 'Özel Model...', label: '+ Özel Model Gir...' },
                              ]}
                              placeholder="Model seçiniz"
                              searchPlaceholder="Model ara..."
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Renk</label>
                            <Select2
                              value={t.color}
                              onChange={(val) => updateTradeIn(t.uid, { color: val })}
                              options={[
                                ...(catalog?.colors || []).map((c) => ({ value: c, label: c })),
                                { value: 'Özel Renk...', label: '+ Özel Renk Gir...' },
                              ]}
                              placeholder="Renk seçiniz"
                              searchPlaceholder="Renk ara..."
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Depolama</label>
                            <Select2
                              value={t.storage}
                              onChange={(val) => updateTradeIn(t.uid, { storage: val })}
                              options={[
                                ...(catalog?.storages || []).map((s) => ({ value: s, label: s })),
                                { value: 'Özel Hafıza...', label: '+ Özel Hafıza Gir...' },
                              ]}
                              placeholder="Depolama seçiniz"
                              searchPlaceholder="Depolama ara..."
                            />
                          </div>
                        </div>

                        {(t.brand === 'Özel Marka...' || t.model === 'Özel Model...' || t.color === 'Özel Renk...' || t.storage === 'Özel Hafıza...') && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 bg-amber-50/60 border border-amber-200 rounded-xl p-2.5">
                            {t.brand === 'Özel Marka...' && (
                              <input value={t.customBrand || ''} onChange={(e) => updateTradeIn(t.uid, { customBrand: e.target.value })} placeholder="Özel marka *" className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg" />
                            )}
                            {t.model === 'Özel Model...' && (
                              <input value={t.customModel || ''} onChange={(e) => updateTradeIn(t.uid, { customModel: e.target.value })} placeholder="Özel model *" className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg" />
                            )}
                            {t.color === 'Özel Renk...' && (
                              <input value={t.customColor || ''} onChange={(e) => updateTradeIn(t.uid, { customColor: e.target.value })} placeholder="Özel renk" className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg" />
                            )}
                            {t.storage === 'Özel Hafıza...' && (
                              <input value={t.customStorage || ''} onChange={(e) => updateTradeIn(t.uid, { customStorage: e.target.value })} placeholder="Özel hafıza" className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg" />
                            )}
                          </div>
                        )}

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Seri No</label>
                            <input
                              value={t.serialNo || ''}
                              onChange={(e) => updateTradeIn(t.uid, { serialNo: e.target.value })}
                              placeholder="Cihaz seri numarası"
                              className="w-full px-2.5 py-2 text-xs font-mono border border-slate-300 rounded-xl"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">IMEI 1 * {sc.code && <span className="text-brand-700 font-mono">(Stok: #{sc.code})</span>}</label>
                            <input
                              value={t.imei}
                              onChange={(e) => updateTradeIn(t.uid, { imei: e.target.value })}
                              placeholder="15 haneli IMEI 1"
                              className="w-full px-2.5 py-2 text-xs font-mono border border-slate-300 rounded-xl"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">IMEI 2 (Çift SIM / eSIM)</label>
                            <input
                              value={t.imei2}
                              onChange={(e) => updateTradeIn(t.uid, { imei2: e.target.value })}
                              placeholder="Varsa IMEI 2"
                              className="w-full px-2.5 py-2 text-xs font-mono border border-slate-300 rounded-xl"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-amber-900 mb-1">Takas Alış Değeri (₺) *</label>
                            <input
                              type="number"
                              min="1"
                              value={t.valueTL}
                              onChange={(e) => updateTradeIn(t.uid, { valueTL: e.target.value })}
                              placeholder="Örn: 25000"
                              className="w-full px-2.5 py-2 text-xs font-bold border border-amber-300 rounded-xl bg-amber-50/40"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Cihaz Durumu</label>
                            <select
                              value={t.condition || 'İkinci El'}
                              onChange={(e) => {
                                const nextCond = e.target.value;
                                updateTradeIn(t.uid, {
                                  condition: nextCond,
                                  invoiceType: nextCond === 'İkinci El' && (t.invoiceType === 'AF' || t.invoiceType === 'MF') ? '' : t.invoiceType,
                                });
                              }}
                              className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-xl bg-white"
                            >
                              <option value="İkinci El">İkinci El</option>
                              <option value="Sıfır">Sıfır</option>
                              <option value="Teşhir">Teşhir</option>
                              <option value="Yenilenmiş">Yenilenmiş</option>
                            </select>
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Yurt İçi / Yurt Dışı</label>
                            <select value={t.region} onChange={(e) => updateTradeIn(t.uid, { region: e.target.value })} className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-xl bg-white">
                              {DEVICE_REGIONS.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
                            </select>
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Alış Tipi (Opsiyonel)</label>
                            <select value={t.invoiceType || ''} onChange={(e) => updateTradeIn(t.uid, { invoiceType: e.target.value })} className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-xl bg-white">
                              <option value="">Seçilmedi (2. El)</option>
                              {DEVICE_INVOICE_TYPES.map((i) => <option key={i.id} value={i.id}>{i.label}</option>)}
                            </select>
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Garanti Bitiş Tarihi</label>
                            <input type="date" value={t.warrantyEnd || ''} onChange={(e) => updateTradeIn(t.uid, { warrantyEnd: e.target.value })} className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-xl bg-white" />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                          {t.platform === 'iPhone' && (
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Pil Sağlığı (%)</label>
                              <input type="number" min="50" max="100" value={t.batteryHealth} onChange={(e) => updateTradeIn(t.uid, { batteryHealth: e.target.value })} className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-xl bg-white" />
                            </div>
                          )}
                          <div className={t.platform === 'iPhone' ? 'sm:col-span-2' : 'sm:col-span-3'}>
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Açıklama / Cihaz Notu</label>
                            <input
                              type="text"
                              value={t.note || ''}
                              onChange={(e) => updateTradeIn(t.uid, { note: e.target.value })}
                              placeholder="Örn: Kutu fatura tam, kasa temiz, ekran koruyuculu..."
                              className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-xl bg-white"
                            />
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                          {missing.length > 0 ? (
                            <span className="text-[11px] font-semibold text-rose-600">
                              Eksik alanlar: {missing.join(', ')}
                            </span>
                          ) : (
                            <span className="text-[11px] font-semibold text-emerald-700">
                              Tüm zorunlu alanlar tamam — onaylayıp sonraki adıma geçebilirsiniz.
                            </span>
                          )}
                          <button
                            type="button"
                            disabled={missing.length > 0}
                            onClick={() => confirmTradeIn(t.uid)}
                            className="px-4 py-1.5 text-xs font-bold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 disabled:bg-slate-300 disabled:cursor-not-allowed"
                          >
                            Cihaz Bilgilerini Onayla & Stoğa Hazırla ✓
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* STEP 1 FOOTER */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-3 border-t border-slate-200">
                  <div className="text-xs">
                    {!canProceedStep2 ? (
                      <span className="text-rose-600 font-semibold">
                        2. adıma geçmek için eksik: {step1Missing.join(', ')}
                      </span>
                    ) : (
                      <span className="text-emerald-700 font-semibold">1. adım tamamlandı ✓ — ödeme ekranına geçebilirsiniz.</span>
                    )}
                  </div>
                  <div className="flex justify-end gap-2">
                    <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-xs font-semibold rounded-xl border border-slate-200">
                      Vazgeç
                    </button>
                    <button
                      type="button"
                      disabled={!canProceedStep2}
                      onClick={() => {
                        if (!editingSaleId && totalCashTL === 0 && totalCardTL === 0) {
                          const rem = Math.max(0, targetSalePriceTL - totalTradeInTL);
                          if (rem > 0) {
                            setCashItems([createEmptyCashItem(rem)]);
                          } else {
                            setCashItems([]);
                          }
                        }
                        setStep(2);
                      }}
                      className="px-5 py-2.5 text-xs font-bold rounded-xl bg-brand-600 text-white hover:bg-brand-700 disabled:bg-slate-300 disabled:cursor-not-allowed"
                    >
                      Sonraki Adım: Ödeme Detayları →
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* ================= STEP 2: DİNAMİK ÖDEME KALEMLERİ & SATIŞ ONAY ================= */}
            {step === 2 && (
              <div className="space-y-4">
                {/* ANLAŞILAN SATIŞ TUTARI & KALAN ÖZET BAR */}
                {(() => {
                  const diff = targetSalePriceTL - computedTotalTL; // >0 eksik, <0 fazla, 0 tam
                  return (
                    <div className={`rounded-2xl p-3.5 border-2 space-y-2.5 ${
                      diff === 0
                        ? 'bg-emerald-50/70 border-emerald-300'
                        : diff > 0
                        ? 'bg-amber-50/80 border-amber-300'
                        : 'bg-rose-50/70 border-rose-300'
                    }`}>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                        <div className="bg-white/90 rounded-xl p-2.5 border border-slate-200">
                          <div className="text-[10px] text-slate-500 font-semibold uppercase">Anlaşılan Satış</div>
                          <div className="text-sm font-extrabold text-brand-900 mt-0.5">{formatTRY(targetSalePriceTL)}</div>
                        </div>
                        <div className="bg-white/90 rounded-xl p-2.5 border border-slate-200">
                          <div className="text-[10px] text-amber-700 font-semibold uppercase">Takas Cihazı</div>
                          <div className="text-sm font-extrabold text-amber-800 mt-0.5">{formatTRY(totalTradeInTL)}</div>
                        </div>
                        <div className="bg-white/90 rounded-xl p-2.5 border border-slate-200">
                          <div className="text-[10px] text-emerald-700 font-semibold uppercase">Nakit + Kart</div>
                          <div className="text-sm font-extrabold text-emerald-700 mt-0.5">{formatTRY(totalCashTL + totalCardTL)}</div>
                        </div>
                        <div className="bg-white/90 rounded-xl p-2.5 border border-slate-200">
                          <div className="text-[10px] text-slate-500 font-semibold uppercase">
                            {diff === 0 ? 'Durum' : diff > 0 ? 'Eksik Kalan' : 'Fazla Girilen'}
                          </div>
                          <div className={`text-sm font-extrabold mt-0.5 ${diff === 0 ? 'text-emerald-700' : diff > 0 ? 'text-amber-800' : 'text-rose-700'}`}>
                            {diff === 0 ? '✓ Tam Eşleşti' : diff > 0 ? formatTRY(diff) : `+${formatTRY(Math.abs(diff))}`}
                          </div>
                        </div>
                      </div>
                      {diff !== 0 && (
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs pt-1">
                          <span className={diff > 0 ? 'text-amber-900 font-semibold' : 'text-rose-800 font-semibold'}>
                            {diff > 0
                              ? `Anlaşılan satış tutarına ulaşmak için ${formatTRY(diff)} daha tahsilat girmelisiniz:`
                              : `Girilen toplam (${formatTRY(computedTotalTL)}) anlaşılan satış tutarından ${formatTRY(Math.abs(diff))} fazla:`}
                          </span>
                          <div className="flex flex-wrap gap-1.5">
                            {diff > 0 && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => setCashItems((prev) => [...prev, createEmptyCashItem(diff)])}
                                  className="px-2.5 py-1 text-[11px] font-bold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700"
                                >
                                  + Kalanı Nakite Ekle ({formatTRY(diff)})
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setCardItems((prev) => [...prev, { ...createEmptyCardItem(bankAccounts[0]?.id || ''), amountTL: String(diff) }])}
                                  className="px-2.5 py-1 text-[11px] font-bold rounded-lg bg-brand-600 text-white hover:bg-brand-700"
                                >
                                  + Kalanı Karta Ekle ({formatTRY(diff)})
                                </button>
                              </>
                            )}
                            {computedTotalTL > 0 && (
                              <button
                                type="button"
                                onClick={() => setAgreedSalePriceTL(String(computedTotalTL))}
                                className="px-2.5 py-1 text-[11px] font-bold rounded-lg bg-white border border-slate-300 text-slate-700 hover:bg-slate-50"
                              >
                                Satış Tutarını {formatTRY(computedTotalTL)} Yap
                              </button>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })()}

                {/* DYNAMIC ADD PAYMENT BUTTONS */}
                <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold text-slate-800">Dinamik Ödeme Kalemi Ekle</div>
                    <div className="text-[11px] text-slate-500">Oluşan Yöntem: <strong className="text-brand-700">{derivedMethodDisplay}</strong></div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setCashItems((prev) => [...prev, createEmptyCashItem(0)])}
                      className="px-3 py-1.5 text-xs font-bold rounded-xl bg-emerald-600 text-white hover:bg-emerald-700"
                    >
                      + Nakit / Döviz / Altın
                    </button>
                    <button
                      type="button"
                      onClick={() => setCardItems((prev) => [...prev, createEmptyCardItem(bankAccounts[0]?.id || '')])}
                      className="px-3 py-1.5 text-xs font-bold rounded-xl bg-brand-600 text-white hover:bg-brand-700"
                    >
                      + Kart / POS
                    </button>
                    <button
                      type="button"
                      onClick={() => { addTradeInDevice(); setStep(1); }}
                      className="px-3 py-1.5 text-xs font-bold rounded-xl bg-amber-600 text-white hover:bg-amber-700"
                    >
                      + Cihaz Ekle
                    </button>
                  </div>
                </div>

                {/* CASH / CURRENCY / GOLD LINES */}
                {cashItems.map((ci, idx) => {
                  const cashInvalid = ci.currency === 'TL'
                    ? !(Number(ci.totalTL) > 0)
                    : !(Number(ci.qty) > 0) || !(Number(ci.rate) > 0);
                  return (
                    <CurrencyAmountInput
                      key={ci.uid}
                      label={`${idx + 1}. Nakit / Döviz Tahsilatı — Merkez Kasaya GİRECEK (+) *`}
                      currency={ci.currency}
                      qty={ci.qty}
                      rate={ci.rate}
                      hasError={cashInvalid}
                      onRemove={() => setCashItems((prev) => prev.filter((x) => x.uid !== ci.uid))}
                      onChange={({ currency, qty, rate, totalTL }) =>
                        setCashItems((prev) =>
                          prev.map((x) => (x.uid === ci.uid ? { ...x, currency, qty, rate, totalTL } : x))
                        )
                      }
                    />
                  );
                })}

                {/* CARD / BANK POS LINES */}
                {cardItems.map((card, idx) => {
                  const toAccount = Number(card.amountTL) || 0;
                  const comm = Math.max(0, Number(card.commissionTL) || 0);
                  const totalCharged = Math.round((toAccount + comm) * 100) / 100;
                  const cardInvalid = !card.accountId || !(toAccount > 0);
                  return (
                  <div key={card.uid} className={`rounded-xl p-3.5 space-y-2.5 border ${cardInvalid ? 'bg-rose-50/40 border-rose-300' : 'bg-emerald-50/50 border-emerald-200'}`}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-emerald-900">{idx + 1}. Kart / POS — Para Hangi Hesaba GİRECEK? *</span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-100 text-emerald-800 border border-emerald-300">
                          ↑ PARA GİRİŞİ (+)
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setCardItems((prev) => prev.filter((x) => x.uid !== card.uid))}
                        className="px-2.5 py-1 text-[11px] font-bold text-rose-600 bg-white border border-rose-200 rounded-lg hover:bg-rose-50"
                      >
                        Kaldır
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">Banka / Kredi Kartı *</label>
                        <Select2
                          required
                          value={card.accountId}
                          onChange={(val) =>
                            setCardItems((prev) => prev.map((x) => (x.uid === card.uid ? { ...x, accountId: val } : x)))
                          }
                          options={bankCardSelectOptions}
                          placeholder="Hesap seçin..."
                          searchPlaceholder="Banka veya kart ara..."
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-emerald-800 mb-1">Hesaba Geçecek Tutar (₺) *</label>
                        <input
                          type="number"
                          required
                          min="1"
                          value={card.amountTL}
                          onChange={(e) =>
                            setCardItems((prev) => prev.map((x) => (x.uid === card.uid ? { ...x, amountTL: e.target.value } : x)))
                          }
                          placeholder="Örn: 30000"
                          className="w-full px-3 py-2 text-sm font-bold bg-white border border-slate-300 rounded-xl"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-amber-800 mb-1">Kart Komisyonu (₺ — Banka)</label>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={card.commissionTL || ''}
                          onChange={(e) =>
                            setCardItems((prev) => prev.map((x) => (x.uid === card.uid ? { ...x, commissionTL: e.target.value } : x)))
                          }
                          placeholder="Örn: 2000 (Opsiyonel)"
                          className="w-full px-3 py-2 text-sm bg-white border border-amber-300 rounded-xl"
                        />
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] pt-1 border-t border-emerald-200/70">
                      <span className="text-emerald-800 font-medium">
                        {comm > 0
                          ? `Hesabınıza +${formatTRY(toAccount)} geçer; ${formatTRY(comm)} komisyon banka kesintisi olarak sadece geçmişte görünür.`
                          : '↑ Bu tutar seçtiğiniz banka/POS veya kredi kartı hesabına ARTI (+) olarak eklenecek.'}
                      </span>
                      {toAccount > 0 && comm > 0 && (
                        <span className="font-extrabold text-amber-900 bg-amber-50 px-2.5 py-0.5 rounded-lg border border-amber-200">
                          Karttan Çekilen: {formatTRY(totalCharged)} ({formatTRY(toAccount)} + {formatTRY(comm)} komisyon)
                        </span>
                      )}
                    </div>
                  </div>
                  );
                })}

                {/* CONFIRMED TRADE-IN SUMMARY */}
                {tradeIns.length > 0 && (
                  <div className="bg-emerald-50/60 border border-emerald-200 rounded-xl p-3.5 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-emerald-900">Onaylı Takas Cihazları ({tradeIns.length})</span>
                      <button type="button" onClick={() => setStep(1)} className="text-[11px] font-semibold text-brand-700 hover:underline">
                        1. Adımda Düzenle
                      </button>
                    </div>
                    {tradeIns.map((t, i) => (
                      <div key={t.uid} className="text-xs flex items-center justify-between text-slate-700">
                        <span>{i + 1}. {t.brand} {t.model} (IMEI: {t.imei})</span>
                        <strong className="text-emerald-800">{formatTRY(t.valueTL)}</strong>
                      </div>
                    ))}
                  </div>
                )}

                {/* YANINDA VERİLEN AKSESUAR HEDİYESİ (STOKTAN VE KASADAN MALİYET DÜŞER) */}
                <div className="bg-purple-50/50 border border-purple-200 rounded-xl p-3.5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-bold text-purple-900 flex items-center gap-1.5">
                        <span className="px-2 py-0.5 rounded-full bg-purple-600 text-white text-[10px]">HEDİYE</span>
                        <span>Yanında Verilen Aksesuar Hediyesi</span>
                      </div>
                      <div className="text-[11px] text-purple-800/80">
                        Seçilen hediye aksesuar stoktan düşer ve alış maliyeti net kârdan otomatik düşülür (nakit kasadan tekrar düşülmez).
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setGiftItems((prev) => [...prev, { uid: 'g-' + Date.now() + Math.random(), accessoryId: '', qty: 1 }])}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold rounded-xl bg-purple-600 text-white hover:bg-purple-700"
                    >
                      <Icon name="plus" className="w-3.5 h-3.5" />
                      <span>Hediye Aksesuar Ekle</span>
                    </button>
                  </div>

                  {/* HEDİYE FİLTRELEME: TELEFON MODELİ -> AKSESUAR KATEGORİSİ */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 bg-white/80 border border-purple-200/80 rounded-xl p-2.5">
                    <div>
                      <label className="block text-[11px] font-semibold text-purple-900 mb-1">1. Telefon Modeli Filtresi</label>
                      <Select2
                        value={giftModelFilter}
                        onChange={(val) => setGiftModelFilter(val || '__auto__')}
                        options={giftModelSelectOptions}
                        placeholder="Telefon modeli seçin..."
                        searchPlaceholder="Telefon modeli ara..."
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-purple-900 mb-1">
                        2. Aksesuar Kategorisi <span className="font-normal text-purple-700">({filteredGiftAccessories.length} uygun ürün)</span>
                      </label>
                      <Select2
                        value={giftCategoryFilter}
                        onChange={(val) => setGiftCategoryFilter(val || 'all')}
                        options={giftCategorySelectOptions}
                        placeholder="Kategori seçin..."
                        searchPlaceholder="Kategori ara..."
                      />
                    </div>
                  </div>

                  {giftItems.map((g) => {
                    const acc = accessories.find((a) => a.id === g.accessoryId);
                    const rowCost = (Number(g.qty) || 0) * (Number(acc?.purchasePrice) || 0);
                    return (
                      <div key={g.uid} className="bg-white border border-purple-200 rounded-xl p-2.5 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                        <div className="sm:col-span-7">
                          <Select2
                            value={g.accessoryId}
                            onChange={(val) => setGiftItems((prev) => prev.map((x) => (x.uid === g.uid ? { ...x, accessoryId: val } : x)))}
                            options={getGiftAccessoryOptionsForRow(g.accessoryId)}
                            placeholder="Filtrelenen hediye aksesuardan seçin..."
                            searchPlaceholder="Aksesuar veya cihaz modeli ara..."
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <input
                            type="number"
                            min="1"
                            value={g.qty}
                            onChange={(e) => setGiftItems((prev) => prev.map((x) => (x.uid === g.uid ? { ...x, qty: e.target.value } : x)))}
                            className="w-full px-2.5 py-2 text-xs font-bold border border-slate-300 rounded-xl text-center"
                            title="Hediye Adedi"
                          />
                        </div>
                        <div className="sm:col-span-2 text-right text-xs font-bold text-purple-800">
                          -{formatTRY(rowCost)}
                        </div>
                        <div className="sm:col-span-1 text-right">
                          <button
                            type="button"
                            onClick={() => setGiftItems((prev) => prev.filter((x) => x.uid !== g.uid))}
                            className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg"
                          >
                            <Icon name="x" className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}

                  {totalGiftCostPreview > 0 && (
                    <div className="text-xs font-bold text-purple-900 flex justify-between pt-1 border-t border-purple-200/70">
                      <span>Toplam Hediye Maliyeti (Stoktan & Net Kârdan Düşülecek):</span>
                      <span>-{formatTRY(totalGiftCostPreview)}</span>
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Satış Notu</label>
                  <input
                    type="text"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Ödeme veya teslimat notu..."
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
                  />
                </div>

                {/* STEP 2 VALIDATION WARNING */}
                {step2Errors.length > 0 && (
                  <div className="bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2.5 text-xs font-semibold text-rose-700">
                    Satışı tamamlamak için eksik alanlar: {step2Errors.join(' • ')}
                  </div>
                )}

                {/* STEP 2 FOOTER */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-slate-200">
                  <div className="bg-brand-900 text-white px-4 py-2.5 rounded-xl">
                    <span className="text-xs text-blue-200 mr-2">Toplam ({derivedMethodDisplay}):</span>
                    <span className="text-lg font-extrabold">{formatTRY(computedTotalTL)}</span>
                  </div>
                  <div className="flex justify-end gap-2">
                    <button type="button" onClick={() => setStep(1)} className="px-4 py-2.5 text-xs font-semibold rounded-xl border border-slate-200">
                      ← Geri
                    </button>
                    <button
                      type="submit"
                      disabled={!canSubmitSale}
                      className="px-6 py-2.5 text-xs font-bold rounded-xl bg-brand-600 text-white hover:bg-brand-700 disabled:bg-slate-300 disabled:cursor-not-allowed"
                    >
                      {editingSaleId ? 'Değişiklikleri Kaydet' : 'Satışı Tamamla'}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </form>
        </Modal>

        {/* DEVICE SELECTION CONFIRMATION MODAL (ONLY CLOSABLE VIA CANCEL OR CONFIRM) */}
        <Modal
          open={!!pendingDevice}
          onClose={() => {}}
          dismissible={false}
          title="Satılacak Cihazı Doğrula & Onayla"
          subtitle="Cihaz bilgileri ve önceki tüm alış / satış / iade geçmişi"
          size="lg"
        >
          {pendingDevice && pendingLoading && (
            <div className="space-y-4">
              <LoadingBanner text="Cihaz bilgileri ve alış/satış geçmişi sorgulanıyor, lütfen bekleyin..." />
              <div className="flex justify-end pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={handleCancelDeviceSelection}
                  className="px-4 py-2 text-xs font-semibold rounded-xl border border-slate-300 text-slate-700 hover:bg-slate-50"
                >
                  İptal Et (Seçme)
                </button>
              </div>
            </div>
          )}

          {pendingDevice && !pendingLoading && (
            <div className="space-y-4 text-sm">
              <div className="bg-brand-50/70 border border-brand-200 rounded-2xl p-4 flex items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono text-xs font-extrabold px-2 py-0.5 rounded-md bg-brand-700 text-white">
                      #{pendingDevice.stockCode}
                    </span>
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-white border border-brand-200 text-brand-800">
                      {pendingDevice.region} • {pendingDevice.invoiceType}
                    </span>
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-white border border-slate-200 text-slate-700">
                      {pendingDevice.condition}
                    </span>
                  </div>
                  <div className="text-base font-extrabold text-slate-900 mt-2">
                    {pendingDevice.brand} {pendingDevice.model}
                  </div>
                  <div className="text-xs text-slate-600 mt-0.5">
                    {pendingDevice.ram ? `${pendingDevice.ram} RAM • ` : ''}{pendingDevice.storage} • {pendingDevice.color}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-[11px] text-slate-500">Hedef Satış</div>
                  <div className="text-lg font-extrabold text-brand-700">{formatTRY(pendingDevice.salePriceTL)}</div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                  <div className="text-[11px] text-slate-500">IMEI 1 / IMEI 2</div>
                  <div className="font-mono font-bold text-slate-900 mt-0.5">{pendingDevice.imei}</div>
                  {pendingDevice.imei2 && <div className="font-mono text-slate-500 mt-0.5">2: {pendingDevice.imei2}</div>}
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                  <div className="text-[11px] text-slate-500">Alış Kaynağı & Maliyet</div>
                  <div className="font-bold text-slate-900 mt-0.5">{getCustomerName(pendingDevice.purchasedFromId)}</div>
                  <div className="text-slate-600 mt-0.5">
                    {formatCurrencyDetail(pendingDevice.purchaseCurrency, pendingDevice.purchaseQty, pendingDevice.purchaseRate, pendingDevice.purchasePriceTL)}
                  </div>
                </div>
              </div>

              {pendingDevice.platform === 'iPhone' && (
                <div className="grid grid-cols-2 gap-2.5 text-xs">
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex items-center justify-between">
                    <span className="text-slate-500 font-semibold">Pil Durumu</span>
                    <span className={`px-2 py-0.5 rounded-full font-bold ${getBatteryBadgeClass(pendingDevice.batteryHealth)}`}>
                      %{pendingDevice.batteryHealth || '-'}
                    </span>
                  </div>
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                    <div className="text-[11px] text-slate-500">Garanti</div>
                    <div className="font-bold text-slate-900 mt-0.5">
                      {pendingDevice.warrantyEnd ? `${formatDateTR(pendingDevice.warrantyEnd)} (${calcRemainingWarranty(pendingDevice.warrantyEnd).text})` : 'Garanti Yok'}
                    </div>
                  </div>
                </div>
              )}

              {(() => {
                const noteLines = Array.isArray(pendingDevice.notes) && pendingDevice.notes.length > 0
                  ? pendingDevice.notes
                  : (pendingDevice.note ? String(pendingDevice.note).split('\n').map((s) => s.trim()).filter(Boolean) : []);
                if (noteLines.length === 0) return null;
                return (
                  <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-900 space-y-1.5">
                    <div className="font-bold">Cihaz Notları ({noteLines.length}):</div>
                    <ul className="space-y-1">
                      {noteLines.map((line, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <span className="w-4 h-4 rounded-full bg-amber-200 text-amber-900 text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                            {i + 1}
                          </span>
                          <span>{line}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })()}

              {/* LINE-BY-LINE DEVICE HISTORY */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold uppercase tracking-wide text-slate-700">
                    Cihaz Geçmişi ({pendingDeviceHistory.length} Hareket)
                  </h4>
                  <span className="text-[11px] text-slate-400">Yeniden eskiye sıralı</span>
                </div>
                <div className="border border-slate-200 rounded-xl overflow-hidden">
                  <div className="overflow-x-auto max-h-52 overflow-y-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 text-slate-500 uppercase border-b border-slate-200 sticky top-0">
                        <tr>
                          <th className="px-3 py-2 font-semibold">İşlem</th>
                          <th className="px-3 py-2 font-semibold">Tarih</th>
                          <th className="px-3 py-2 font-semibold">Kimden / Kime</th>
                          <th className="px-3 py-2 font-semibold">Detay (Kur / Yöntem)</th>
                          <th className="px-3 py-2 font-semibold text-right">Tutar</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {pendingDeviceHistory.map((h) => {
                          const badgeCls =
                            h.type === 'purchase'
                              ? 'bg-emerald-100 text-emerald-800'
                              : h.type === 'sale'
                              ? 'bg-brand-100 text-brand-800'
                              : 'bg-rose-100 text-rose-800';
                          return (
                            <tr key={h.id} className="hover:bg-slate-50">
                              <td className="px-3 py-2 whitespace-nowrap">
                                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${badgeCls}`}>
                                  {h.badge}
                                </span>
                              </td>
                              <td className="px-3 py-2 text-slate-500 whitespace-nowrap">{formatDateTimeTR(h.date)}</td>
                              <td className="px-3 py-2 font-semibold text-slate-900 whitespace-nowrap">{h.party}</td>
                              <td className="px-3 py-2 text-slate-600">
                                <div>{h.summary}</div>
                                <div className="flex flex-wrap items-center gap-1.5 mt-1">
                                  {pendingDevice.platform === 'iPhone' && h.batteryHealth != null && (
                                    <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${getBatteryBadgeClass(h.batteryHealth)}`}>
                                      Pil %{h.batteryHealth}
                                    </span>
                                  )}
                                  {h.notes && h.notes.length > 0 && (
                                    <span className="text-[11px] text-slate-500">{h.notes.join(' • ')}</span>
                                  )}
                                </div>
                              </td>
                              <td className="px-3 py-2 text-right font-bold text-slate-900 whitespace-nowrap">
                                {formatTRY(h.amountTL)}
                              </td>
                            </tr>
                          );
                        })}
                        {pendingDeviceHistory.length === 0 && (
                          <tr>
                            <td colSpan="5" className="px-3 py-4 text-center text-slate-400">Geçmiş hareket bulunamadı.</td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={handleCancelDeviceSelection}
                  className="px-4 py-2 text-xs font-semibold rounded-xl border border-slate-300 text-slate-700 hover:bg-slate-50"
                >
                  İptal Et (Seçme)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const confirmed = pendingDevice;
                    setDeviceId(confirmed.id);
                    const presetSale = Number(confirmed.salePriceTL) > 0 ? String(confirmed.salePriceTL) : '';
                    setAgreedSalePriceTL(presetSale);
                    setCashItems([createEmptyCashItem(0)]);
                    setPendingDevice(null);
                  }}
                  className="px-5 py-2 text-xs font-bold rounded-xl bg-emerald-600 text-white hover:bg-emerald-700 shadow-xs"
                >
                  Bu Cihazı Onayla & Seç ✓
                </button>
              </div>
            </div>
          )}
        </Modal>

        {/* SALE DETAIL MODAL (DOUBLE CLICK — FULL SHOPPING SUMMARY) */}
        <Modal
          open={!!detailSale}
          onClose={() => setDetailSale(null)}
          title="Alışveriş Özeti & Ödeme Kalemleri"
          subtitle={detailSale ? `${getCustomerName(detailSale.sale.customerId)} • ${formatDateTimeTR(detailSale.sale.date)}` : ''}
          size="xl"
        >
          {detailSale && (() => {
            const s = detailSale.sale;
            const dev = detailSale.device;
            const cust = customers.find((c) => c.id === s.customerId);
            const profit = s.totalAmountTL - s.purchaseCostTL;

            // Normalize cash & card payment rows (supports both multi-line new sales & legacy mock sales)
            const cashRows = Array.isArray(s.cashPayments) && s.cashPayments.length > 0
              ? s.cashPayments.filter((c) => Number(c.totalTL) > 0)
              : (s.cashAmountTL > 0 ? [{ currency: s.cashCurrency, qty: s.cashQty, rate: s.cashRate, totalTL: s.cashAmountTL }] : []);

            const cardRows = Array.isArray(s.cardPayments) && s.cardPayments.length > 0
              ? s.cardPayments.filter((c) => Number(c.amountTL) > 0)
              : (s.cardAmountTL > 0 ? [{ accountId: s.cardAccountId, amountTL: s.cardAmountTL }] : []);

            const tradeRows = s.tradeInDevices || [];
            const tradeTotalTL = tradeRows.reduce((sum, t) => sum + (Number(t.valueTL) || 0), 0);

            return (
              <div className="space-y-5 text-sm">
                {/* 1. TOP SUMMARY BANNER */}
                <div className="bg-brand-900 text-white rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-white/15 text-blue-100">
                        {s.methodLabel || getSaleMethodLabel(s.method)}
                      </span>
                      <span className="text-xs text-blue-200">{formatDateTimeTR(s.date)}</span>
                    </div>
                    <div className="text-base sm:text-lg font-extrabold mt-1.5">{cust?.name || getCustomerName(s.customerId)}</div>
                    {cust?.phone && <div className="text-xs text-blue-200 font-mono">{cust.phone}</div>}
                  </div>
                  <div className="grid grid-cols-3 gap-3 sm:text-right">
                    <div>
                      <div className="text-[10px] text-blue-200 uppercase">Satış Toplamı</div>
                      <div className="text-base sm:text-lg font-extrabold">{formatTRY(s.totalAmountTL)}</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-blue-200 uppercase">Maliyet</div>
                      <div className="text-base sm:text-lg font-bold text-blue-100">{formatTRY(s.purchaseCostTL)}</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-emerald-300 uppercase">Net Kâr</div>
                      <div className="text-base sm:text-lg font-extrabold text-emerald-300">+{formatTRY(profit)}</div>
                    </div>
                  </div>
                </div>

                {/* 2. SATILAN CİHAZ ÖZELLİKLERİ & ALIŞ KAYNAĞI */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 text-xs">
                  <div className="bg-brand-50/50 border border-brand-200 rounded-xl p-4 space-y-1.5">
                    <div className="text-[11px] font-bold uppercase text-brand-700">Satılan Cihaz Özellikleri</div>
                    <div className="text-sm font-extrabold text-slate-900">
                      {dev ? `${dev.brand} ${dev.model}` : 'Cihaz'} {dev?.stockCode && <span className="font-mono text-brand-700">(#{dev.stockCode})</span>}
                    </div>
                    {dev && (
                      <div className="space-y-1 text-slate-700 pt-1">
                        <div><strong>Özellikler:</strong> {dev.platform} • {dev.ram ? `${dev.ram} RAM • ` : ''}{dev.storage} • {dev.color} • {dev.condition}</div>
                        <div><strong>IMEI 1:</strong> <span className="font-mono">{dev.imei}</span>{dev.imei2 ? ` • IMEI 2: ${dev.imei2}` : ''}</div>
                        <div><strong>Bölge / Alış Tipi:</strong> {dev.region} • {dev.invoiceType}</div>
                        {(dev.platform === 'iPhone' || dev.warrantyEnd) && (
                          <div className="flex flex-wrap items-center gap-2 pt-0.5">
                            {dev.platform === 'iPhone' && (
                              <span className={`px-2 py-0.5 rounded-full font-bold ${getBatteryBadgeClass(dev.batteryHealth)}`}>Pil %{dev.batteryHealth || '-'}</span>
                            )}
                            <span className="text-slate-600">Garanti: {dev.warrantyEnd ? `${formatDateTR(dev.warrantyEnd)} (${calcRemainingWarranty(dev.warrantyEnd).text})` : 'Yok'}</span>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-1.5">
                    <div className="text-[11px] font-bold uppercase text-slate-500">Alış Kaynağı (Maliyet Bilgisi)</div>
                    <div className="text-sm font-bold text-slate-900">{dev ? getCustomerName(dev.purchasedFromId) : '-'}</div>
                    <div className="space-y-1 text-slate-700 pt-1">
                      <div><strong>Alış Tarihi:</strong> {dev ? formatDateTR(dev.purchaseDate) : '-'}</div>
                      <div><strong>Alış Şekli & Kur:</strong> {dev ? formatCurrencyDetail(dev.purchaseCurrency, dev.purchaseQty, dev.purchaseRate, dev.purchasePriceTL) : formatTRY(s.purchaseCostTL)}</div>
                      {s.note && (
                        <div className="mt-2 p-2 rounded-lg bg-amber-50 border border-amber-200 text-amber-900">
                          <strong>Satış Notu:</strong> {s.note}
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* 3. TÜM ÖDEME KALEMLERİ (NAKİT + KART + TAKAS CİHAZLARI) */}
                <div className="space-y-3">
                  <h4 className="text-xs font-bold uppercase tracking-wide text-slate-700">
                    Ödeme Kalemleri Detayı ({cashRows.length + cardRows.length + tradeRows.length} Kalem)
                  </h4>

                  <div className="space-y-2.5">
                    {/* Nakit / Döviz / Altın Kalemleri */}
                    {cashRows.map((c, idx) => (
                      <div key={`c-${idx}`} className="bg-emerald-50/50 border border-emerald-200 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="px-2 py-0.5 rounded-full bg-emerald-600 text-white font-bold text-[10px]">
                              {cashRows.length > 1 ? `${idx + 1}. Nakit / Döviz` : 'Nakit / Döviz'}
                            </span>
                            <span className="font-bold text-slate-900">Merkez Kasa Tahsilatı</span>
                          </div>
                          <div className="text-slate-600 mt-1 font-medium">
                            {formatCurrencyDetail(c.currency, c.qty, c.rate, c.totalTL)}
                          </div>
                        </div>
                        <div className="text-base font-extrabold text-emerald-700 shrink-0">{formatTRY(c.totalTL)}</div>
                      </div>
                    ))}

                    {/* Kart / POS Kalemleri */}
                    {cardRows.map((card, idx) => {
                      const toAccount = Number(card.amountTL) || 0;
                      const comm = Math.max(0, Number(card.commissionTL) || 0);
                      const totalCharged = Math.round((toAccount + comm) * 100) / 100;
                      return (
                        <div key={`k-${idx}`} className="bg-brand-50/50 border border-brand-200 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="px-2 py-0.5 rounded-full bg-brand-600 text-white font-bold text-[10px]">
                                {cardRows.length > 1 ? `${idx + 1}. Kart / POS` : 'Kart / POS'}
                              </span>
                              <span className="font-bold text-slate-900">{getAccountName(card.accountId)}</span>
                              {comm > 0 && (
                                <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 font-bold text-[10px]">
                                  Komisyon: {formatTRY(comm)}
                                </span>
                              )}
                            </div>
                            <div className="text-slate-600 mt-1">
                              {comm > 0
                                ? `Hesaba geçen: ${formatTRY(toAccount)} • Banka komisyonu: ${formatTRY(comm)} (Karttan toplam çekilen: ${formatTRY(totalCharged)})`
                                : 'Banka / POS veya kredi kartından çekim yapıldı'}
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <div className="text-base font-extrabold text-brand-700">{formatTRY(toAccount)}</div>
                            {comm > 0 && (
                              <div className="text-[11px] font-bold text-amber-800">+{formatTRY(comm)} komisyon</div>
                            )}
                          </div>
                        </div>
                      );
                    })}

                    {/* Takas Alınan Cihazlar (TÜM ÖZELLİKLERİYLE) */}
                    {tradeRows.map((t, idx) => (
                      <div key={`ti-${idx}`} className="bg-amber-50/60 border border-amber-300 rounded-xl p-4 space-y-2 text-xs">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="px-2 py-0.5 rounded-full bg-amber-600 text-white font-bold text-[10px]">
                              {tradeRows.length > 1 ? `${idx + 1}. Takas Cihazı` : 'Takas Alınan Cihaz'}
                            </span>
                            <span className="font-extrabold text-sm text-slate-900">
                              {t.brand && t.model ? `${t.brand} ${t.model}` : t.label}
                            </span>
                            {t.stockCode && (
                              <span className="font-mono font-bold px-2 py-0.5 rounded bg-white border border-amber-300 text-amber-900">
                                #{t.stockCode}
                              </span>
                            )}
                          </div>
                          <div className="text-base font-extrabold text-amber-800 shrink-0">{formatTRY(t.valueTL)}</div>
                        </div>

                        {/* Alınan Cihazın Tüm Özellikleri Grid */}
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-amber-200/80 text-[11px]">
                          <div className="bg-white/80 rounded-lg p-2 border border-amber-200/60">
                            <div className="text-slate-400">Tip / Durum</div>
                            <div className="font-bold text-slate-800">{t.platform || '-'} • {t.condition || 'İkinci El'}</div>
                          </div>
                          <div className="bg-white/80 rounded-lg p-2 border border-amber-200/60">
                            <div className="text-slate-400">Hafıza / Renk</div>
                            <div className="font-bold text-slate-800">
                              {t.ram ? `${t.ram} / ` : ''}{t.storage || '-'} • {t.color || '-'}
                            </div>
                          </div>
                          <div className="bg-white/80 rounded-lg p-2 border border-amber-200/60">
                            <div className="text-slate-400">Bölge / Alış Tipi</div>
                            <div className="font-bold text-slate-800">{t.region || 'Yurt İçi'} • {t.invoiceType || 'MF'}</div>
                          </div>
                          <div className="bg-white/80 rounded-lg p-2 border border-amber-200/60">
                            <div className="text-slate-400">IMEI 1 / IMEI 2</div>
                            <div className="font-mono font-bold text-slate-800 truncate">{t.imei || '-'}</div>
                            {t.imei2 && <div className="font-mono text-slate-500 truncate">2: {t.imei2}</div>}
                          </div>
                        </div>

                        {((t.platform === 'iPhone' && t.batteryHealth) || t.warrantyEnd) && (
                          <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px]">
                            {t.platform === 'iPhone' && t.batteryHealth && (
                              <span className={`px-2 py-0.5 rounded-full font-bold ${getBatteryBadgeClass(t.batteryHealth)}`}>
                                Pil Sağlığı: %{t.batteryHealth}
                              </span>
                            )}
                            {t.warrantyEnd && (
                              <span className="px-2 py-0.5 rounded-full bg-white border border-amber-200 font-semibold text-slate-700">
                                Garanti: {formatDateTR(t.warrantyEnd)} ({calcRemainingWarranty(t.warrantyEnd).text})
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>

                  {/* Hediye Verilen Aksesuarlar (HEDİYE ROZETLİ) */}
                  {Array.isArray(s.giftAccessories) && s.giftAccessories.length > 0 && (
                    <div className="bg-purple-50/70 border border-purple-200 rounded-xl p-3.5 space-y-2 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-purple-900 flex items-center gap-1.5">
                          <span className="px-2 py-0.5 rounded-full bg-purple-600 text-white text-[10px]">HEDİYE</span>
                          <span>Yanında Verilen Aksesuar Hediyeleri</span>
                        </span>
                        <span className="font-bold text-purple-800">Maliyet: -{formatTRY(s.giftCostTL || 0)}</span>
                      </div>
                      <div className="space-y-1">
                        {s.giftAccessories.map((g, gi) => (
                          <div key={gi} className="flex items-center justify-between text-slate-700">
                            <span>• {g.name} <strong>× {g.qty} adet</strong></span>
                            <span className="text-purple-700 font-semibold">Maliyet: {formatTRY(g.totalCostTL)}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Ödeme Toplam Dağılım Çubuğu */}
                  <div className="bg-slate-100 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-slate-700">
                    <div className="flex flex-wrap gap-4">
                      {s.cashAmountTL > 0 && <span className="text-emerald-700">Nakit: {formatTRY(s.cashAmountTL)}</span>}
                      {s.cardAmountTL > 0 && <span className="text-brand-700">Kart: {formatTRY(s.cardAmountTL)}</span>}
                      {tradeTotalTL > 0 && <span className="text-amber-800">Takas: {formatTRY(tradeTotalTL)}</span>}
                    </div>
                    <div className="text-sm font-extrabold text-slate-900">
                      Genel Toplam: {formatTRY(s.totalAmountTL)}
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}
        </Modal>
      </div>
    );
  }

  window.App.Pages = window.App.Pages || {};
  window.App.Pages.SalesPage = SalesPage;
})();
