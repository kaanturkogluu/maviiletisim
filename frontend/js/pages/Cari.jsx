(function () {
  const { useState, useEffect, useMemo } = React;
  const { formatTRY, parseAmount, normalizeTcNo, formatNumber, formatDateTR, formatDateTimeTR, formatCurrencyDetail, getSaleMethodLabel, isInPeriod, formatPhoneTR, normalizePhoneDigits, findCustomerByPhone, getDaysUntilDueDay } = window.App.Utils;
  const { Icon, Spinner, Modal, Pagination, PeriodFilter } = window.App.Components;

  const CARD_COLORS = [
    { label: 'Kurumsal Mavi', cls: 'from-brand-800 to-brand-600' },
    { label: 'Kırmızı (Ziraat)', cls: 'from-rose-700 to-rose-500' },
    { label: 'Yeşil (Garanti)', cls: 'from-emerald-700 to-emerald-500' },
    { label: 'Lacivert (İş Bankası)', cls: 'from-slate-800 to-blue-800' },
    { label: 'Mor (QNB / Enpara)', cls: 'from-purple-800 to-indigo-600' },
  ];

  function CariPage({
    customers,
    accounts,
    virmans,
    expenses = [],
    returns = [],
    accessories = [],
    accessorySales = [],
    debtPayments = [],
    catalog,
    devices,
    sales,
    initialFilter,
    onAddCustomer,
    onAddCustomerDebt,
    onPayCustomerDebt,
    onAddAccount,
    onEditAccount,
    onSoftDeleteAccount,
    onRestoreAccount,
    onAddBank,
    onCreateVirman,
    onCreateExpense,
    onGoToDataCenter,
    securityPin = '1234',
  }) {
    const [tab, setTab] = useState(initialFilter?.tab || 'cards'); // cards | virman | expenses | customers
    const [period, setPeriod] = useState('monthly');
    const [search, setSearch] = useState('');
    const [custPage, setCustPage] = useState(1);
    const [custPageSize, setCustPageSize] = useState(25);
    const [selectedCustomer, setSelectedCustomer] = useState(null);
    const [statementAccount, setStatementAccount] = useState(null);
    const [stmtPeriod, setStmtPeriod] = useState('all');
    const [stmtDirection, setStmtDirection] = useState('all'); // all | in | out
    const [stmtKind, setStmtKind] = useState('all'); // all | satis | virman | gider | iade
    const [expenseTypeFilter, setExpenseTypeFilter] = useState('all');
    const [expenseAccountFilter, setExpenseAccountFilter] = useState('all');

    const [custModal, setCustModal] = useState(false);
    const [custForm, setCustForm] = useState({ name: '', tcNo: '', phone: '', type: 'Bireysel', note: '' });
    const [custSaving, setCustSaving] = useState(false);
    const [custError, setCustError] = useState('');
    const [addDebtTarget, setAddDebtTarget] = useState(null);
    const [addDebtForm, setAddDebtForm] = useState({ customerId: '', amountTL: '', note: '' });

    const bankOptions = catalog?.banks || [
      'Ziraat Bankası', 'Garanti BBVA', 'Türkiye İş Bankası', 'Yapı Kredi', 'Akbank', 'QNB Finansbank', 'Halkbank', 'VakıfBank',
    ];

    const activeAccounts = useMemo(() => accounts.filter((a) => !a.deletedAt), [accounts]);
    const deletedAccounts = useMemo(() => accounts.filter((a) => !!a.deletedAt), [accounts]);
    const [showDeletedCards, setShowDeletedCards] = useState(false);

    const [cardModal, setCardModal] = useState(false);
    const [editingAccountId, setEditingAccountId] = useState(null);
    const [cardForm, setCardForm] = useState({
      name: '',
      bankName: bankOptions[0] || '',
      customBankName: '',
      type: 'banka',
      cardNumber: '',
      defaultEftFee: 0,
      balance: 0,
      creditLimit: 200000,
      statementDay: 15,
      dueDay: 25,
      color: CARD_COLORS[0].cls,
    });

    // Password protection modal for Edit / Soft Delete / Restore on cards
    const [pinAction, setPinAction] = useState(null); // { mode: 'edit' | 'delete' | 'restore', account }
    const [pinInput, setPinInput] = useState('');
    const [pinError, setPinError] = useState('');

    const requestPinForCard = (e, mode, acc) => {
      e.stopPropagation();
      setPinInput('');
      setPinError('');
      setPinAction({ mode, account: acc });
    };

    const handlePinConfirm = (e) => {
      e.preventDefault();
      if (pinInput.trim() !== String(securityPin)) {
        setPinError('Hatalı şifre! Lütfen tekrar deneyin.');
        return;
      }
      const { mode, account } = pinAction;
      setPinAction(null);
      setPinInput('');
      setPinError('');

      if (mode === 'delete' && onSoftDeleteAccount) {
        onSoftDeleteAccount(account.id);
      } else if (mode === 'restore' && onRestoreAccount) {
        onRestoreAccount(account.id);
      } else if (mode === 'edit') {
        const isKnownBank = bankOptions.includes(account.bankName);
        setEditingAccountId(account.id);
        setCardForm({
          name: account.name || '',
          bankName: account.type === 'merkez_kasa' ? account.bankName : (isKnownBank ? account.bankName : '__other__'),
          customBankName: isKnownBank ? '' : (account.bankName || ''),
          type: account.type || 'banka',
          cardNumber: (account.cardNumber || '').replace(/[^0-9]/g, '').slice(-4),
          defaultEftFee: account.defaultEftFee || 0,
          balance: account.type === 'kredi_karti' ? Math.abs(account.balance || 0) : (account.balance || 0),
          creditLimit: account.creditLimit || 200000,
          statementDay: account.statementDay || 15,
          dueDay: account.dueDay || 25,
          color: account.color || CARD_COLORS[0].cls,
        });
        setCardModal(true);
      }
    };

    const initialFromAcc = activeAccounts[1] || activeAccounts[0];
    const [virmanForm, setVirmanForm] = useState({
      fromAccountId: initialFromAcc?.id || '',
      toAccountId: activeAccounts[0]?.id || '',
      amountTL: '',
      eftFeeTL: initialFromAcc?.defaultEftFee || 0,
      note: '',
    });

    // Keep virmanForm accounts & default EFT fee synced when cards are added/edited/deleted
    useEffect(() => {
      if (activeAccounts.length === 0) return;
      setVirmanForm((prev) => {
        const fromExists = activeAccounts.some((a) => a.id === prev.fromAccountId);
        const toExists = activeAccounts.some((a) => a.id === prev.toAccountId);
        let nextFrom = fromExists ? prev.fromAccountId : (activeAccounts[1]?.id || activeAccounts[0]?.id || '');
        let nextTo = toExists ? prev.toAccountId : (activeAccounts[0]?.id || '');
        if (nextFrom === nextTo && activeAccounts.length > 1) {
          const other = activeAccounts.find((a) => a.id !== nextFrom);
          if (other) nextTo = other.id;
        }
        const fromAcc = activeAccounts.find((a) => a.id === nextFrom);
        const nextEft = fromExists ? prev.eftFeeTL : (fromAcc?.defaultEftFee || 0);
        if (nextFrom === prev.fromAccountId && nextTo === prev.toAccountId && nextEft === prev.eftFeeTL) return prev;
        return { ...prev, fromAccountId: nextFrom, toAccountId: nextTo, eftFeeTL: nextEft };
      });
    }, [activeAccounts]);

    const expenseTypes = catalog?.expenseTypes || [];
    const [expenseForm, setExpenseForm] = useState({
      expenseType: expenseTypes[0] || '',
      accountId: accounts[0]?.id || '',
      amountTL: '',
      note: '',
    });

    useEffect(() => {
      if (initialFilter?.tab) setTab(initialFilter.tab);
    }, [initialFilter]);

    const filteredCustomers = useMemo(() => {
      if (!search.trim()) return customers;
      const q = search.toLowerCase();
      return customers.filter((c) => `${c.name} ${c.phone} ${c.type}`.toLowerCase().includes(q));
    }, [customers, search]);

    const filteredVirmans = useMemo(() => virmans.filter((v) => isInPeriod(v.date, period)), [virmans, period]);

    const filteredExpenses = useMemo(() => {
      return expenses.filter((ex) => {
        if (!isInPeriod(ex.date, period)) return false;
        if (expenseTypeFilter !== 'all' && ex.expenseType !== expenseTypeFilter) return false;
        if (expenseAccountFilter !== 'all' && ex.accountId !== expenseAccountFilter) return false;
        return true;
      });
    }, [expenses, period, expenseTypeFilter, expenseAccountFilter]);

    const totalFilteredExpenses = useMemo(
      () => filteredExpenses.reduce((s, e) => s + (Number(e.amountTL) || 0), 0),
      [filteredExpenses]
    );

    const accountMap = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);
    const customerMap = useMemo(() => new Map(customers.map((c) => [c.id, c])), [customers]);
    const deviceMap = useMemo(() => new Map(devices.map((d) => [d.id, d])), [devices]);

    const cariCustStats = useMemo(() => {
      const salesMap = new Map();
      for (let i = 0; i < sales.length; i++) {
        const s = sales[i];
        if (!s.customerId) continue;
        const cur = salesMap.get(s.customerId) || { count: 0, total: 0 };
        cur.count += 1;
        cur.total += Number(s.totalAmountTL) || 0;
        salesMap.set(s.customerId, cur);
      }
      const devMap = new Map();
      const accBuyMap = new Map();
      const debtMap = new Map();
      for (let i = 0; i < devices.length; i++) {
        const d = devices[i];
        if (!d.purchasedFromId) continue;
        const cur = devMap.get(d.purchasedFromId) || { count: 0, total: 0 };
        cur.count += 1;
        cur.total += Number(d.purchasePriceTL) || 0;
        devMap.set(d.purchasedFromId, cur);
        if (d.purchasePaymentAccountId === 'borc') {
          debtMap.set(d.purchasedFromId, (debtMap.get(d.purchasedFromId) || 0) + (Number(d.purchasePriceTL) || 0));
        }
      }
      for (let i = 0; i < (accessories || []).length; i++) {
        const a = accessories[i];
        if (!a.purchasedFromId) continue;
        const cur = accBuyMap.get(a.purchasedFromId) || { count: 0, total: 0 };
        cur.count += 1;
        cur.total += (Number(a.stock) || 0) * (Number(a.purchasePrice) || 0);
        accBuyMap.set(a.purchasedFromId, cur);
      }
      for (let i = 0; i < (returns || []).length; i++) {
        const r = returns[i];
        if (!r.customerId) continue;
        if (r.settlement && Number(r.settlement.cariDebtTL) > 0) {
          debtMap.set(r.customerId, (debtMap.get(r.customerId) || 0) + Number(r.settlement.cariDebtTL));
        } else if (r.returnMethod === 'Cariye Alacak Kaydı') {
          debtMap.set(r.customerId, (debtMap.get(r.customerId) || 0) + (Number(r.amountTL) || 0));
        }
      }
      for (let i = 0; i < (debtPayments || []).length; i++) {
        const dp = debtPayments[i];
        if (!dp.customerId) continue;
        debtMap.set(dp.customerId, (debtMap.get(dp.customerId) || 0) - (Number(dp.amountTL) || 0));
      }
      return { salesMap, devMap, accBuyMap, debtMap };
    }, [sales, devices, accessories, returns, debtPayments]);

    const getAccountName = (id) => {
      const found = accountMap.get(id);
      if (!found) return '-';
      return found.deletedAt ? `${found.name} (Silinmiş)` : found.name;
    };
    const getCustomerName = (id) => (customerMap.get(id) || { name: '-' }).name;
    const getDevice = (id) => deviceMap.get(id);

    // Format exact TL with kuruş for EFT fees (e.g. "15,50 ₺")
    const formatFeeTL = (val) => `${formatNumber(Number(val) || 0, 2)} ₺`;

    // Outgoing EFT fee totals per account & grand total
    const eftTotalsByAccount = useMemo(() => {
      const map = {};
      virmans.forEach((v) => {
        const fee = Number(v.eftFeeTL) || 0;
        if (fee > 0 && v.fromAccountId) {
          map[v.fromAccountId] = (map[v.fromAccountId] || 0) + fee;
        }
      });
      return map;
    }, [virmans]);

    const grandTotalEftFees = useMemo(
      () => Object.values(eftTotalsByAccount).reduce((s, x) => s + x, 0),
      [eftTotalsByAccount]
    );

    const periodEftFees = useMemo(
      () => filteredVirmans.reduce((s, v) => s + (Number(v.eftFeeTL) || 0), 0),
      [filteredVirmans]
    );

    // Malzeme / Aksesuar & Hediye Detaylı Raporu (Cari içinde)
    const materialReport = useMemo(() => {
      const periodItems = accessorySales.filter((a) => isInPeriod(a.date, period));
      const byProduct = new Map();
      let totalSoldQty = 0;
      let totalGiftQty = 0;
      let totalSoldRevenue = 0;
      let totalGiftCost = 0;

      periodItems.forEach((item) => {
        const key = item.accessoryName;
        if (!byProduct.has(key)) {
          byProduct.set(key, {
            name: item.accessoryName,
            category: item.category,
            deviceModel: item.deviceModel,
            soldQty: 0,
            giftQty: 0,
            totalQty: 0,
            soldRevenueTL: 0,
            giftCostTL: 0,
          });
        }
        const p = byProduct.get(key);
        const q = Number(item.qty) || 0;
        p.totalQty += q;
        if (item.isGift) {
          p.giftQty += q;
          p.giftCostTL += Number(item.totalCostTL) || 0;
          totalGiftQty += q;
          totalGiftCost += Number(item.totalCostTL) || 0;
        } else {
          p.soldQty += q;
          p.soldRevenueTL += Number(item.totalSaleTL) || 0;
          totalSoldQty += q;
          totalSoldRevenue += Number(item.totalSaleTL) || 0;
        }
      });

      const ranked = Array.from(byProduct.values()).sort((a, b) => b.totalQty - a.totalQty);
      return {
        periodItems,
        ranked,
        topProduct: ranked[0] || null,
        totalSoldQty,
        totalGiftQty,
        totalSoldRevenue,
        totalGiftCost,
      };
    }, [accessorySales, period]);

    // Build live statement (Ekstre) rows for the clicked card/account
    const statementData = useMemo(() => {
      if (!statementAccount) return { rows: [], totalIn: 0, totalOut: 0, net: 0 };
      const acc = accounts.find((a) => a.id === statementAccount.id) || statementAccount;
      const isMerkez = acc.type === 'merkez_kasa';
      const items = [];

      // 1. Satış tahsilatları
      sales.forEach((s) => {
        const dev = getDevice(s.deviceId);
        const custName = getCustomerName(s.customerId);
        const devLabel = dev ? `${dev.brand} ${dev.model} (#${dev.stockCode})` : 'Cihaz';
        if (isMerkez && s.cashAmountTL > 0) {
          items.push({
            id: `sale-cash-${s.id}`,
            date: s.date,
            kind: 'satis',
            kindLabel: 'Satış (Nakit)',
            direction: 'in',
            amountTL: s.cashAmountTL,
            title: `${custName} — ${devLabel}`,
            detail: `${getSaleMethodLabel(s.method)} • ${formatCurrencyDetail(s.cashCurrency, s.cashQty, s.cashRate, s.cashAmountTL)}`,
          });
        }
        if (!isMerkez) {
          if (Array.isArray(s.cardPayments) && s.cardPayments.length > 0) {
            s.cardPayments.forEach((cp, idx) => {
              const gross = Number(cp.amountTL) || 0;
              const comm = Math.max(0, Number(cp.commissionTL) || 0);
              const netAmt = Math.max(0, Math.round((gross - comm) * 100) / 100);
              if (cp.accountId === acc.id && gross > 0) {
                items.push({
                  id: `sale-card-${s.id}-${idx}`,
                  date: s.date,
                  kind: 'satis',
                  kindLabel: 'Satış (Kart/POS)',
                  direction: 'in',
                  amountTL: netAmt,
                  title: `${custName} — ${devLabel}`,
                  detail: `${s.methodLabel || getSaleMethodLabel(s.method)}${comm > 0 ? ` • Çekilen: ${formatTRY(gross)} • Banka Komisyonu: -${formatTRY(comm)}` : ''}${s.note ? ` • ${s.note}` : ''}`,
                });
              }
            });
          } else if (s.cardAccountId === acc.id && s.cardAmountTL > 0) {
            items.push({
              id: `sale-card-${s.id}`,
              date: s.date,
              kind: 'satis',
              kindLabel: 'Satış (Kart/POS)',
              direction: 'in',
              amountTL: s.cardAmountTL,
              title: `${custName} — ${devLabel}`,
              detail: `${s.methodLabel || getSaleMethodLabel(s.method)}${s.note ? ` • ${s.note}` : ''}`,
            });
          }
        }
      });

      // 2. Virmanlar (ve varsa EFT ücreti ayrı kalem olarak!)
      virmans.forEach((v) => {
        if (v.fromAccountId === acc.id) {
          items.push({
            id: `virman-out-${v.id}`,
            date: v.date,
            kind: 'virman',
            kindLabel: 'Virman Çıkış',
            direction: 'out',
            amountTL: Number(v.amountTL) || 0,
            title: `→ ${getAccountName(v.toAccountId)}`,
            detail: v.note || 'Hesaplar arası virman',
          });
          if (Number(v.eftFeeTL) > 0) {
            items.push({
              id: `virman-eft-${v.id}`,
              date: v.date,
              kind: 'eft',
              kindLabel: 'EFT Ücreti',
              direction: 'out',
              amountTL: Number(v.eftFeeTL) || 0,
              title: `EFT Masrafı (→ ${getAccountName(v.toAccountId)})`,
              detail: `${formatTRY(v.amountTL)} virman işlemine ait banka EFT ücreti`,
            });
          }
        }
        if (v.toAccountId === acc.id) {
          items.push({
            id: `virman-in-${v.id}`,
            date: v.date,
            kind: 'virman',
            kindLabel: 'Virman Giriş',
            direction: 'in',
            amountTL: Number(v.amountTL) || 0,
            title: `← ${getAccountName(v.fromAccountId)}`,
            detail: v.note || 'Hesaplar arası virman',
          });
        }
      });

      // 3. Giderler
      expenses.forEach((ex) => {
        if (ex.accountId === acc.id) {
          items.push({
            id: `exp-${ex.id}`,
            date: ex.date,
            kind: 'gider',
            kindLabel: 'Gider',
            direction: 'out',
            amountTL: Number(ex.amountTL) || 0,
            title: ex.expenseType,
            detail: ex.note || 'Gider ödemesi',
          });
        }
      });

      // 4. Geri Alım / İade Ödemeleri (Merkez Kasa veya ilgili Banka/POS kartı — çok parçalı & eski format)
      returns.forEach((r) => {
        const dev = getDevice(r.deviceId);
        const devLabel = dev ? `${dev.brand} ${dev.model}` : 'Cihaz';
        if (r.settlement) {
          const s = r.settlement;
          if (isMerkez) {
            const cashOut = (s.cashItems || []).reduce((sum, x) => sum + (Number(x.totalTL) || 0), 0);
            if (cashOut > 0) {
              items.push({
                id: `ret-scash-${r.id}`,
                date: r.date,
                kind: 'iade',
                kindLabel: 'Cihaz Geri Alım (Nakit)',
                direction: 'out',
                amountTL: cashOut,
                title: `${getCustomerName(r.customerId)} — ${devLabel}`,
                detail: `${r.returnMethod}${r.reason ? ` • ${r.reason}` : ''}`,
              });
            }
            const diffCashIn = (s.incomingDiffItems || []).filter((x) => x.method !== 'kart').reduce((sum, x) => sum + (Number(x.amountTL) || 0), 0);
            if (diffCashIn > 0) {
              items.push({
                id: `ret-sdiff-in-${r.id}`,
                date: r.date,
                kind: 'iade',
                kindLabel: 'Değişim Fark Girişi',
                direction: 'in',
                amountTL: diffCashIn,
                title: `${getCustomerName(r.customerId)} — ${devLabel}`,
                detail: 'Cihaz değişimi fark tahsilatı (Nakit)',
              });
            }
          } else {
            (s.cardItems || []).forEach((ci, idx) => {
              if (ci.accountId === acc.id && Number(ci.amountTL) > 0) {
                items.push({
                  id: `ret-scard-${r.id}-${idx}`,
                  date: r.date,
                  kind: 'iade',
                  kindLabel: 'Geri Alım (Kart İade)',
                  direction: 'out',
                  amountTL: Number(ci.amountTL),
                  title: `${getCustomerName(r.customerId)} — ${devLabel}`,
                  detail: `${r.returnMethod}${r.reason ? ` • ${r.reason}` : ''}`,
                });
              }
            });
            (s.incomingDiffItems || []).forEach((inc, idx) => {
              if (inc.method === 'kart' && inc.accountId === acc.id && Number(inc.amountTL) > 0) {
                items.push({
                  id: `ret-sdiff-card-${r.id}-${idx}`,
                  date: r.date,
                  kind: 'iade',
                  kindLabel: 'Değişim Fark Girişi',
                  direction: 'in',
                  amountTL: Number(inc.amountTL),
                  title: `${getCustomerName(r.customerId)} — ${devLabel}`,
                  detail: 'Cihaz değişimi fark tahsilatı (Kart)',
                });
              }
            });
          }
          return;
        }
        if (isMerkez && r.returnMethod && r.returnMethod.includes('Merkez Kasa') && r.amountTL > 0) {
          items.push({
            id: `ret-cash-${r.id}`,
            date: r.date,
            kind: 'iade',
            kindLabel: 'Cihaz Geri Alım',
            direction: 'out',
            amountTL: Number(r.amountTL) || 0,
            title: `${getCustomerName(r.customerId)} — ${devLabel}`,
            detail: `${r.returnMethod}${r.reason ? ` • ${r.reason}` : ''}`,
          });
        }
        if (!isMerkez && r.refundAccountId === acc.id && r.amountTL > 0) {
          items.push({
            id: `ret-card-${r.id}`,
            date: r.date,
            kind: 'iade',
            kindLabel: 'Geri Alım (Kart İade)',
            direction: 'out',
            amountTL: Number(r.amountTL) || 0,
            title: `${getCustomerName(r.customerId)} — ${devLabel}`,
            detail: `${r.returnMethod}${r.reason ? ` • ${r.reason}` : ''}`,
          });
        }
        // Cihaz Değişimi fark ödemesi
        if (r.exchange && r.exchange.diffAmountTL !== 0) {
          const isIncoming = r.exchange.diffAmountTL > 0;
          const absDiff = Math.abs(r.exchange.diffAmountTL);
          const matchesMerkez = isMerkez && r.exchange.diffPaymentMethod === 'nakit';
          const matchesCard = !isMerkez && r.exchange.diffPaymentMethod === 'kart' && r.exchange.diffAccountId === acc.id;
          if (matchesMerkez || matchesCard) {
            items.push({
              id: `ret-ex-${r.id}`,
              date: r.date,
              kind: 'iade',
              kindLabel: isIncoming ? 'Değişim Fark Girişi' : 'Değişim Fark Çıkışı',
              direction: isIncoming ? 'in' : 'out',
              amountTL: absDiff,
              title: `${getCustomerName(r.customerId)} — Cihaz Değişimi`,
              detail: r.exchange.summary || 'Cihaz değişimi fark ödemesi',
            });
          }
        }
      });

      // 5. Aksesuar Satışları, Cihaz Alışları & Müşteri Borç Ödemeleri
      // (Hediye aksesuarlar stoktan & net kârdan düşülür, kasadan nakit çıkışı yapılmaz)
      accessorySales.forEach((as) => {
        if (!as.isGift && as.accountId === acc.id && as.totalSaleTL > 0) {
          items.push({
            id: `accsale-${as.id}`,
            date: as.date,
            kind: 'satis',
            kindLabel: 'Aksesuar Satışı',
            direction: 'in',
            amountTL: Number(as.totalSaleTL) || 0,
            title: `${getCustomerName(as.customerId)} — ${as.accessoryName} (×${as.qty})`,
            detail: as.note || 'Aksesuar satışı',
          });
        }
      });

      devices.forEach((d) => {
        if (d.purchasePaymentAccountId === acc.id && d.purchasePriceTL > 0) {
          items.push({
            id: `devbuy-${d.id}`,
            date: d.purchaseDate,
            kind: 'gider',
            kindLabel: 'Cihaz Alışı',
            direction: 'out',
            amountTL: Number(d.purchasePriceTL) || 0,
            title: `${d.brand} ${d.model} (#${d.stockCode})`,
            detail: `Kimden: ${getCustomerName(d.purchasedFromId)} • ${formatCurrencyDetail(d.purchaseCurrency, d.purchaseQty, d.purchaseRate, d.purchasePriceTL)}`,
          });
        }
      });

      debtPayments.forEach((dp) => {
        if (dp.accountId === acc.id && dp.amountTL > 0) {
          items.push({
            id: `dp-${dp.id}`,
            date: dp.date,
            kind: 'gider',
            kindLabel: 'Müşteri Borç Ödemesi',
            direction: 'out',
            amountTL: Number(dp.amountTL) || 0,
            title: getCustomerName(dp.customerId),
            detail: dp.note || 'Cari borç kapatma ödemesi',
          });
        }
      });

      const filteredRows = items
        .filter((item) => {
          if (!isInPeriod(item.date, stmtPeriod)) return false;
          if (stmtDirection !== 'all' && item.direction !== stmtDirection) return false;
          if (stmtKind !== 'all' && item.kind !== stmtKind) return false;
          return true;
        })
        .sort((a, b) => new Date(b.date) - new Date(a.date));

      const totalIn = filteredRows.filter((r) => r.direction === 'in').reduce((s, r) => s + r.amountTL, 0);
      const totalOut = filteredRows.filter((r) => r.direction === 'out').reduce((s, r) => s + r.amountTL, 0);
      const totalEftOut = filteredRows.filter((r) => r.kind === 'eft').reduce((s, r) => s + r.amountTL, 0);

      return { account: acc, rows: filteredRows, totalIn, totalOut, totalEftOut, net: totalIn - totalOut };
    }, [statementAccount, accounts, sales, virmans, expenses, returns, devices, customers, stmtPeriod, stmtDirection, stmtKind]);

    const openStatement = (acc) => {
      setStmtPeriod('all');
      setStmtDirection('all');
      setStmtKind('all');
      setStatementAccount(acc);
    };

    const handleCustomerSubmit = (e) => {
      e.preventDefault();
      if (!custForm.name.trim() || custSaving) return;
      const digits = normalizePhoneDigits(custForm.phone);
      if (digits.length !== 11) {
        setCustError('Lütfen 11 haneli telefon numarası girin (Örn: 0505 712 88 31).');
        return;
      }
      setCustError('');
      setCustSaving(true);
      const formatted = formatPhoneTR(digits);

      setTimeout(() => {
        const dup = findCustomerByPhone(customers, formatted);
        if (dup) {
          setCustSaving(false);
          setCustError(`Bu telefon numarası zaten kayıtlı: ${dup.name} (${formatPhoneTR(dup.phone)}). Kayıt eklenmedi.`);
          return;
        }
        onAddCustomer({
          name: custForm.name.trim(),
          tcNo: normalizeTcNo(custForm.tcNo),
          phone: formatted,
          type: custForm.type,
          note: custForm.note.trim(),
        });
        setCustForm({ name: '', tcNo: '', phone: '', type: 'Bireysel', note: '' });
        setCustSaving(false);
        setCustModal(false);
      }, 450);
    };

    const handleCardSubmit = (e) => {
      e.preventDefault();
      const editingAcc = editingAccountId ? accounts.find((a) => a.id === editingAccountId) : null;
      const isMerkezEdit = editingAcc?.type === 'merkez_kasa';
      const finalBank = isMerkezEdit
        ? editingAcc.bankName
        : (cardForm.bankName === '__other__' ? cardForm.customBankName.trim() : cardForm.bankName.trim());
      if (!cardForm.name.trim() || !finalBank) return;
      if (!isMerkezEdit && cardForm.bankName === '__other__' && onAddBank) {
        onAddBank(finalBank);
      }

      if (editingAccountId && onEditAccount) {
        onEditAccount(editingAccountId, {
          name: cardForm.name.trim(),
          bankName: finalBank,
          type: isMerkezEdit ? 'merkez_kasa' : cardForm.type,
          cardNumber: isMerkezEdit ? 'NAKİT KASA' : (cardForm.cardNumber.trim() ? `•••• ${cardForm.cardNumber.trim().slice(-4)}` : '•••• 0000'),
          defaultEftFee: isMerkezEdit ? 0 : (Number(cardForm.defaultEftFee) || 0),
          balance: cardForm.type === 'kredi_karti' ? -Math.abs(Number(cardForm.balance) || 0) : (Number(cardForm.balance) || 0),
          creditLimit: cardForm.type === 'kredi_karti' ? (Number(cardForm.creditLimit) || 0) : null,
          statementDay: cardForm.type === 'kredi_karti' ? (Number(cardForm.statementDay) || 15) : null,
          dueDay: cardForm.type === 'kredi_karti' ? (Number(cardForm.dueDay) || 25) : null,
          color: cardForm.color,
        });
      } else {
        onAddAccount({
          id: 'acc-' + Date.now(),
          name: cardForm.name.trim(),
          bankName: finalBank,
          type: cardForm.type,
          cardNumber: cardForm.cardNumber.trim() ? `•••• ${cardForm.cardNumber.trim().slice(-4)}` : '•••• 0000',
          defaultEftFee: Number(cardForm.defaultEftFee) || 0,
          balance: cardForm.type === 'kredi_karti' ? -Math.abs(Number(cardForm.balance) || 0) : (Number(cardForm.balance) || 0),
          lastMonthBalance: cardForm.type === 'kredi_karti' ? -Math.abs(Number(cardForm.balance) || 0) : (Number(cardForm.balance) || 0),
          creditLimit: cardForm.type === 'kredi_karti' ? (Number(cardForm.creditLimit) || 0) : null,
          statementDay: cardForm.type === 'kredi_karti' ? (Number(cardForm.statementDay) || 15) : null,
          dueDay: cardForm.type === 'kredi_karti' ? (Number(cardForm.dueDay) || 25) : null,
          monthIn: 0,
          monthOut: 0,
          color: cardForm.color,
        });
      }

      setEditingAccountId(null);
      setCardForm({
        name: '',
        bankName: bankOptions[0] || '',
        customBankName: '',
        type: 'banka',
        cardNumber: '',
        defaultEftFee: 0,
        balance: 0,
        creditLimit: 200000,
        statementDay: 15,
        dueDay: 25,
        color: CARD_COLORS[0].cls,
      });
      setCardModal(false);
    };

    const handleVirmanSubmit = async (e) => {
      e.preventDefault();
      const amt = parseAmount(virmanForm.amountTL);
      const eft = parseAmount(virmanForm.eftFeeTL);
      if (!virmanForm.fromAccountId || !virmanForm.toAccountId || virmanForm.fromAccountId === virmanForm.toAccountId || amt <= 0) return;
      const totalOut = Math.round((amt + eft) * 100) / 100;
      if (window.App.confirm) {
        const ok = await window.App.confirm({
          title: 'Virman İşlemini Onayla',
          message: 'Çıkış hesabından transfer tutarı ve EFT ücreti birlikte düşülecektir.',
          confirmText: 'Virmanı Onayla',
          details: [
            { label: 'Çıkış Hesabı', value: getAccountName(virmanForm.fromAccountId) },
            { label: 'Giriş Hesabı', value: getAccountName(virmanForm.toAccountId) },
            { label: 'Transfer Tutarı', value: formatTRY(amt) },
            { label: 'EFT Ücreti', value: eft > 0 ? `-${formatFeeTL(eft)}` : '0 ₺' },
            { label: 'Çıkıştan Düşecek Toplam', value: formatTRY(totalOut) },
          ],
        });
        if (!ok) return;
      }
      onCreateVirman({
        fromAccountId: virmanForm.fromAccountId,
        toAccountId: virmanForm.toAccountId,
        amountTL: amt,
        eftFeeTL: eft,
        note: virmanForm.note.trim() || 'Hesaplar arası virman',
      });
      setVirmanForm((v) => ({ ...v, amountTL: '', note: '' }));
    };

    const handleExpenseSubmit = async (e) => {
      e.preventDefault();
      const amt = parseAmount(expenseForm.amountTL);
      if (!expenseForm.expenseType || !expenseForm.accountId || amt <= 0) return;
      if (window.App.confirm) {
        const ok = await window.App.confirm({
          title: 'Gider Kaydını Onayla',
          message: 'Girilen tutar seçili hesap/kart bakiyesinden düşülecektir.',
          confirmText: 'Gideri Kaydet',
          tone: 'rose',
          details: [
            { label: 'Gider Türü', value: expenseForm.expenseType },
            { label: 'Ödeme Hesabı', value: getAccountName(expenseForm.accountId) },
            { label: 'Tutar', value: `-${formatTRY(amt)}` },
          ],
        });
        if (!ok) return;
      }
      onCreateExpense({
        expenseType: expenseForm.expenseType,
        accountId: expenseForm.accountId,
        amountTL: amt,
        note: expenseForm.note.trim(),
      });
      setExpenseForm((prev) => ({ ...prev, amountTL: '', note: '' }));
    };

    const customerHistory = useMemo(() => {
      if (!selectedCustomer) return { boughtFromUs: [], soldToUs: [], soldAccessories: [], debtList: [], debtTL: 0 };
      const boughtFromUs = sales.filter((s) => s.customerId === selectedCustomer.id);
      const soldToUs = devices.filter((d) => d.purchasedFromId === selectedCustomer.id);
      const soldAccessories = (accessories || []).filter((a) => a.purchasedFromId === selectedCustomer.id);
      const debtList = (debtPayments || []).filter((dp) => dp.customerId === selectedCustomer.id);
      const debtTL = Math.max(0, cariCustStats.debtMap.get(selectedCustomer.id) || 0);
      return { boughtFromUs, soldToUs, soldAccessories, debtList, debtTL };
    }, [selectedCustomer, sales, devices, accessories, debtPayments, cariCustStats]);

    const totalCashAndBankAssets = activeAccounts.filter((a) => a.type !== 'kredi_karti').reduce((s, a) => s + (Number(a.balance) || 0), 0);
    const totalCreditCardDebt = activeAccounts.filter((a) => a.type === 'kredi_karti' && Number(a.balance) < 0).reduce((s, a) => s + Math.abs(Number(a.balance) || 0), 0);
    const totalAllBalances = totalCashAndBankAssets - totalCreditCardDebt;

    const openQuickPayCreditCard = (e, ccAcc) => {
      e.stopPropagation();
      const source = activeAccounts.find((a) => a.type === 'merkez_kasa') || activeAccounts.find((a) => a.type === 'banka') || activeAccounts[0];
      setVirmanForm({
        fromAccountId: source?.id || '',
        toAccountId: ccAcc.id,
        amountTL: String(Math.abs(ccAcc.balance || 0)),
        eftFeeTL: source?.defaultEftFee || 0,
        note: `${ccAcc.name} kredi kartı ekstre ödemesi`,
      });
      setTab('virman');
    };

    return (
      <div className="space-y-4">
        {/* SUB-NAVIGATION TABS */}
        <div className="bg-white rounded-2xl border border-slate-200 p-2 shadow-xs flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1">
            {[
              { id: 'cards', label: `Kasa & Banka Kartları (${activeAccounts.length})` },
              { id: 'virman', label: 'Virman & Ay Sonu Karşılaştırma' },
              { id: 'expenses', label: `Giderler (${expenses.length})` },
              { id: 'materials', label: `Malzeme & Hediye Raporu (${accessorySales.length})` },
              { id: 'customers', label: `Cari Hesaplar (${customers.length})` },
            ].map((t) => (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`px-4 py-2 text-xs sm:text-sm font-semibold rounded-xl transition ${
                  tab === t.id ? 'bg-brand-600 text-white shadow-xs' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
          {tab === 'customers' && (
            <div className="flex flex-wrap items-center gap-2">
              {onAddCustomerDebt && (
                <button
                  type="button"
                  onClick={() => {
                    setAddDebtTarget({ id: '', name: '' });
                    setAddDebtForm({ customerId: customers[0]?.id || '', amountTL: '', note: '' });
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl bg-amber-600 text-white hover:bg-amber-700"
                >
                  <Icon name="plus" className="w-4 h-4" /> Cariye Borç Ekle
                </button>
              )}
              <button onClick={() => setCustModal(true)} className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl bg-brand-600 text-white hover:bg-brand-700">
                <Icon name="plus" className="w-4 h-4" /> Yeni Müşteri
              </button>
            </div>
          )}
          {tab === 'cards' && (
            <div className="flex items-center gap-2">
              {deletedAccounts.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowDeletedCards(!showDeletedCards)}
                  className={`px-3 py-2 text-xs font-semibold rounded-xl border transition ${
                    showDeletedCards ? 'bg-slate-800 text-white border-slate-800' : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  Silinen Kartlar ({deletedAccounts.length})
                </button>
              )}
              <button
                onClick={() => {
                  setEditingAccountId(null);
                  setCardForm({ name: '', bankName: bankOptions[0] || '', customBankName: '', type: 'banka', cardNumber: '', defaultEftFee: 0, balance: 0, color: CARD_COLORS[0].cls });
                  setCardModal(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl bg-brand-600 text-white hover:bg-brand-700"
              >
                <Icon name="plus" className="w-4 h-4" /> Yeni Kart / Banka Tanımla
              </button>
            </div>
          )}
        </div>

        {/* TAB 1: MÜŞTERİLER (DOUBLE-CLICK GEÇMİŞ) */}
        {tab === 'customers' && (
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="relative flex-1 max-w-md">
                <span className="absolute left-3 top-2.5 text-slate-400"><Icon name="search" className="w-4 h-4" /></span>
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Müşteri adı veya telefon ara..."
                  className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-500"
                />
              </div>
              <div className="text-xs text-slate-500">
                Müşteri geçmişini görmek için satıra <strong>çift tıklayın</strong> (mobilde dokunun).
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-slate-500 text-xs uppercase border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Müşteri / Cari Adı</th>
                    <th className="px-4 py-3 font-semibold">Telefon</th>
                    <th className="px-4 py-3 font-semibold">Tip</th>
                    <th className="px-4 py-3 font-semibold text-center">Alınan / Satılan Cihaz</th>
                    <th className="px-4 py-3 font-semibold text-right">Gelir / Gider</th>
                    <th className="px-4 py-3 font-semibold text-right">Müşteriye Borcumuz</th>
                    <th className="px-4 py-3 font-semibold text-right">İşlem</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredCustomers.slice((custPage - 1) * custPageSize, custPage * custPageSize).map((c) => {
                    const bStat = cariCustStats.salesMap.get(c.id) || { count: 0, total: 0 };
                    const sStat = cariCustStats.devMap.get(c.id) || { count: 0, total: 0 };
                    const aStat = cariCustStats.accBuyMap.get(c.id) || { count: 0, total: 0 };
                    const debtTL = Math.max(0, cariCustStats.debtMap.get(c.id) || 0);
                    const boughtList = { length: bStat.count };
                    const soldList = { length: sStat.count };
                    const incomeTL = bStat.total;
                    const expenseTL = sStat.total + aStat.total;
                    return (
                      <tr
                        key={c.id}
                        onDoubleClick={() => setSelectedCustomer(c)}
                        onClick={() => { if (window.innerWidth < 768) setSelectedCustomer(c); }}
                        className="clickable-row"
                      >
                        <td className="px-4 py-3">
                          <div className="font-bold text-slate-900">{c.name}</div>
                          {c.note && <div className="text-[11px] text-slate-500">{c.note}</div>}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600">{c.phone}</td>
                        <td className="px-4 py-3">
                          <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${c.type.includes('Esnaf') ? 'bg-indigo-50 text-indigo-700' : 'bg-slate-100 text-slate-700'}`}>
                            {c.type}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-center text-xs font-semibold text-slate-700">
                          {soldList.length} bize sattı • {boughtList.length} bizden aldı
                        </td>
                        <td className="px-4 py-3 text-right text-xs font-bold">
                          <div className="text-emerald-700">+{formatTRY(incomeTL)}</div>
                          <div className="text-rose-600">-{formatTRY(expenseTL)}</div>
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          {debtTL > 0 ? (
                            <span className="inline-flex px-2.5 py-1 rounded-full text-xs font-extrabold bg-amber-100 text-amber-900 border border-amber-300">
                              {formatTRY(debtTL)}
                            </span>
                          ) : (
                            <span className="text-xs text-slate-400">0 ₺</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap space-x-2">
                          {onAddCustomerDebt && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setAddDebtTarget(c);
                                setAddDebtForm({ customerId: c.id, amountTL: '', note: '' });
                              }}
                              className="px-2 py-1 text-xs font-bold rounded-lg bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100"
                            >
                              + Borç
                            </button>
                          )}
                          <button
                            onClick={(e) => { e.stopPropagation(); setSelectedCustomer(c); }}
                            className="text-xs font-semibold text-brand-600 hover:underline"
                          >
                            Geçmiş →
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <Pagination
              totalItems={filteredCustomers.length}
              page={custPage}
              pageSize={custPageSize}
              onPageChange={setCustPage}
              onPageSizeChange={(sz) => { setCustPageSize(sz); setCustPage(1); }}
            />
          </div>
        )}

        {/* TAB 2: KASA & BANKA / KREDİ KARTLARI */}
        {tab === 'cards' && (
          <div className="space-y-4">
            <div className="bg-brand-900 text-white rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 flex-1">
                <div className="bg-white/10 border border-white/15 rounded-xl px-3.5 py-2.5">
                  <div className="text-[10px] text-blue-200 uppercase font-semibold">Kasa + Banka Varlığı</div>
                  <div className="text-lg sm:text-xl font-extrabold text-white mt-0.5">{formatTRY(totalCashAndBankAssets)}</div>
                </div>
                <div className="bg-rose-500/20 border border-rose-400/30 rounded-xl px-3.5 py-2.5">
                  <div className="text-[10px] text-rose-200 uppercase font-semibold">Kredi Kartı Borcu</div>
                  <div className="text-lg sm:text-xl font-extrabold text-rose-300 mt-0.5">
                    {totalCreditCardDebt > 0 ? `-${formatTRY(totalCreditCardDebt)}` : '0 ₺'}
                  </div>
                </div>
                <div className="bg-emerald-500/20 border border-emerald-400/30 rounded-xl px-3.5 py-2.5">
                  <div className="text-[10px] text-emerald-200 uppercase font-semibold">Net Durum</div>
                  <div className="text-lg sm:text-xl font-extrabold text-emerald-300 mt-0.5">{formatTRY(totalAllBalances)}</div>
                </div>
                <div className="bg-amber-500/20 border border-amber-400/30 rounded-xl px-3.5 py-2.5">
                  <div className="text-[10px] text-amber-200 uppercase font-semibold">Giden Toplam EFT</div>
                  <div className="text-lg sm:text-xl font-extrabold text-amber-300 mt-0.5">-{formatFeeTL(grandTotalEftFees)}</div>
                </div>
              </div>
              <button
                onClick={() => setTab('virman')}
                className="px-4 py-2.5 text-xs font-bold rounded-xl bg-white text-brand-900 hover:bg-blue-50 self-start lg:self-auto shrink-0"
              >
                Virman / Ekstre Öde →
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {activeAccounts.map((acc) => {
                const diff = acc.balance - acc.lastMonthBalance;
                return (
                  <div
                    key={acc.id}
                    onClick={() => openStatement(acc)}
                    className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs hover:shadow-md hover:border-brand-300 hover:-translate-y-0.5 transition cursor-pointer group"
                    title="Kart ekstresini görmek için tıklayın"
                  >
                    <div className={`p-5 text-white bg-gradient-to-br ${acc.color}`}>
                      <div className="flex items-center justify-between text-xs opacity-90 gap-2">
                        <span className="font-semibold truncate">{acc.bankName}</span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="px-2 py-0.5 rounded-full bg-white/20 text-[10px] font-bold uppercase">
                            {acc.type === 'merkez_kasa' ? 'Merkez Kasa' : acc.type === 'kredi_karti' ? 'Kredi Kartı' : 'Banka / POS'}
                          </span>
                          <button
                            type="button"
                            onClick={(e) => requestPinForCard(e, 'edit', acc)}
                            className="p-1.5 rounded-lg bg-white/15 hover:bg-white/30 transition"
                            title="Kartı Düzenle (Şifre Gerekli)"
                          >
                            <Icon name="edit" className="w-3.5 h-3.5 text-white" />
                          </button>
                          {acc.type !== 'merkez_kasa' && (
                            <button
                              type="button"
                              onClick={(e) => requestPinForCard(e, 'delete', acc)}
                              className="p-1.5 rounded-lg bg-rose-500/40 hover:bg-rose-500/70 transition"
                              title="Kartı Sil — Soft Delete (Şifre Gerekli)"
                            >
                              <Icon name="x" className="w-3.5 h-3.5 text-white" />
                            </button>
                          )}
                        </div>
                      </div>
                      <div className="font-bold text-base mt-3">{acc.name}</div>
                      <div className="flex items-center justify-between text-xs opacity-85 mt-0.5">
                        <span className="font-mono">{acc.cardNumber}</span>
                        {acc.type !== 'merkez_kasa' && (
                          <span className="bg-black/20 px-2 py-0.5 rounded-md text-[10px] font-semibold">
                            Varsayılan EFT: {acc.defaultEftFee > 0 ? `${acc.defaultEftFee} ₺` : 'Ücretsiz'}
                          </span>
                        )}
                      </div>
                      <div className="flex items-end justify-between mt-4 gap-2">
                        <div>
                          {acc.type === 'kredi_karti' && (
                            <div className="text-[10px] uppercase font-bold opacity-80">
                              {acc.balance < 0 ? 'Güncel Kredi Kartı Borcu' : 'Kart Bakiyesi'}
                            </div>
                          )}
                          <div className="text-2xl font-extrabold">{formatTRY(acc.balance)}</div>
                          {acc.type === 'kredi_karti' && acc.creditLimit > 0 && (
                            <div className="text-[11px] opacity-90 mt-0.5">
                              Kalan Limit: <strong>{formatTRY(Math.max(0, acc.creditLimit + Math.min(0, acc.balance)))}</strong> / {formatTRY(acc.creditLimit)}
                            </div>
                          )}
                        </div>
                        <div className="flex flex-col items-end gap-1.5 shrink-0">
                          {acc.type === 'kredi_karti' && acc.balance < 0 && (
                            <button
                              type="button"
                              onClick={(e) => openQuickPayCreditCard(e, acc)}
                              className="text-[11px] font-bold bg-amber-400 text-slate-900 hover:bg-amber-300 px-2.5 py-1 rounded-lg shadow-xs transition"
                            >
                              Ekstre Öde
                            </button>
                          )}
                          <span className="text-[11px] font-bold bg-white/20 group-hover:bg-white/30 px-2.5 py-1 rounded-lg transition">
                            Ekstreyi Gör →
                          </span>
                        </div>
                      </div>
                      {acc.type === 'kredi_karti' && acc.dueDay && (() => {
                        const dueInfo = getDaysUntilDueDay(acc.dueDay);
                        const urgent = acc.balance < 0 && dueInfo && dueInfo.daysLeft <= 5;
                        return (
                          <div className={`mt-3 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold flex items-center justify-between ${urgent ? 'bg-rose-600/90 text-white' : 'bg-black/20 text-white/95'}`}>
                            <span>Kesim: Ayın {acc.statementDay || '-'}’i • Son Ödeme: Ayın {acc.dueDay}’i</span>
                            {dueInfo && (
                              <span className="font-extrabold">
                                {dueInfo.daysLeft === 0 ? 'BUGÜN!' : `${dueInfo.daysLeft} gün`}
                              </span>
                            )}
                          </div>
                        );
                      })()}
                    </div>
                    <div className="p-3.5 grid grid-cols-2 sm:grid-cols-4 gap-2 text-center bg-slate-50 text-xs">
                      <div>
                        <div className="text-[10px] text-slate-500">Bu Ay Giriş</div>
                        <div className="font-bold text-emerald-700">+{formatTRY(acc.monthIn)}</div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-500">Bu Ay Çıkış</div>
                        <div className="font-bold text-rose-700">-{formatTRY(acc.monthOut)}</div>
                      </div>
                      <div>
                        <div className="text-[10px] text-amber-700 font-semibold">Giden EFT</div>
                        <div className="font-bold text-amber-700">-{formatFeeTL(eftTotalsByAccount[acc.id] || 0)}</div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-500">Geçen Aya Fark</div>
                        <div className={`font-bold ${diff >= 0 ? 'text-brand-700' : 'text-rose-700'}`}>
                          {diff >= 0 ? '+' : ''}{formatTRY(diff)}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* SİLİNEN KARTLAR (SOFT DELETE ARŞİVİ — GEÇMİŞ EKSTRELER KORUNUR) */}
            {showDeletedCards && deletedAccounts.length > 0 && (
              <div className="bg-slate-100/80 border border-slate-300 rounded-2xl p-4 space-y-3">
                <div className="text-xs font-bold uppercase text-slate-600">
                  Silinen (Pasif) Kartlar — Geçmiş Verileri Korunur ({deletedAccounts.length})
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {deletedAccounts.map((acc) => (
                    <div key={acc.id} className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col justify-between gap-3 opacity-85">
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-sm text-slate-800 line-through">{acc.name}</span>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200">Silindi</span>
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5">{acc.bankName} • {acc.cardNumber}</div>
                        <div className="text-[11px] text-slate-400 mt-1">Silinme: {formatDateTimeTR(acc.deletedAt)}</div>
                      </div>
                      <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                        <button
                          type="button"
                          onClick={() => openStatement(acc)}
                          className="text-xs font-semibold text-brand-700 hover:underline"
                        >
                          Geçmiş Ekstre →
                        </button>
                        <button
                          type="button"
                          onClick={(e) => requestPinForCard(e, 'restore', acc)}
                          className="px-2.5 py-1 text-xs font-bold rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100"
                        >
                          Geri Yükle
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 3: VİRMAN & AY SONU KARŞILAŞTIRMA */}
        {tab === 'virman' && (
          <div className="space-y-5">
            {/* Virman Form */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
              <h3 className="text-sm font-bold text-slate-900 mb-3">Kartlar / Merkez Kasa Arası Virman İşlemi</h3>
              <form onSubmit={handleVirmanSubmit} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Çıkış Hesabı (Kimden)</label>
                  <select
                    value={virmanForm.fromAccountId}
                    onChange={(e) => {
                      const acc = accounts.find((a) => a.id === e.target.value);
                      setVirmanForm({ ...virmanForm, fromAccountId: e.target.value, eftFeeTL: acc?.defaultEftFee || 0 });
                    }}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl bg-white"
                  >
                    {activeAccounts.map((a) => (
                      <option key={a.id} value={a.id}>{a.name} ({formatTRY(a.balance)})</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Giriş Hesabı (Kime)</label>
                  <select
                    value={virmanForm.toAccountId}
                    onChange={(e) => setVirmanForm({ ...virmanForm, toAccountId: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl bg-white"
                  >
                    {activeAccounts.map((a) => (
                      <option key={a.id} value={a.id}>{a.name} ({formatTRY(a.balance)})</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Tutar (TL)</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={virmanForm.amountTL}
                    onChange={(e) => setVirmanForm({ ...virmanForm, amountTL: e.target.value })}
                    placeholder="Örn: 25000"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">EFT Ücreti (₺)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={virmanForm.eftFeeTL}
                    onChange={(e) => setVirmanForm({ ...virmanForm, eftFeeTL: e.target.value })}
                    placeholder="0"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Açıklama</label>
                  <input
                    type="text"
                    value={virmanForm.note}
                    onChange={(e) => setVirmanForm({ ...virmanForm, note: e.target.value })}
                    placeholder="Gün sonu aktarım..."
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
                  />
                </div>
                <button type="submit" className="w-full py-2.5 px-4 text-xs font-bold rounded-xl bg-brand-600 text-white hover:bg-brand-700">
                  Virmanı Gerçekleştir
                </button>
              </form>
              {(parseAmount(virmanForm.amountTL) > 0 || parseAmount(virmanForm.eftFeeTL) > 0) && (
                <div className="mt-3 px-3.5 py-2 rounded-xl bg-amber-50 border border-amber-200 text-xs flex flex-wrap items-center justify-between gap-2 text-amber-950">
                  <span>
                    <strong>{getAccountName(virmanForm.fromAccountId)}</strong> hesabından düşecek toplam:{' '}
                    <strong>{formatTRY(parseAmount(virmanForm.amountTL) + parseAmount(virmanForm.eftFeeTL))}</strong>
                    {parseAmount(virmanForm.eftFeeTL) > 0 ? ` (${formatTRY(parseAmount(virmanForm.amountTL))} + ${formatFeeTL(parseAmount(virmanForm.eftFeeTL))} EFT)` : ''}
                  </span>
                  <span className="font-bold text-emerald-700">
                    {getAccountName(virmanForm.toAccountId)} giriş: +{formatTRY(parseAmount(virmanForm.amountTL))}
                  </span>
                </div>
              )}
            </div>

            {/* Ay Sonu Karşılaştırmalı Tablo */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Ay Sonu Hesap & Kart Karşılaştırması</h3>
                  <p className="text-xs text-slate-500">Geçen ay kapanış bakiyesi ile bu ay güncel bakiye ve net değişim karşılaştırması</p>
                </div>
                <PeriodFilter value={period} onChange={setPeriod} />
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 text-slate-500 text-xs uppercase border-b border-slate-200">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Hesap / Kart</th>
                      <th className="px-4 py-3 font-semibold text-right">Geçen Ay Kapanış</th>
                      <th className="px-4 py-3 font-semibold text-right">Bu Ay Giriş</th>
                      <th className="px-4 py-3 font-semibold text-right">Bu Ay Çıkış</th>
                      <th className="px-4 py-3 font-semibold text-right">Giden EFT</th>
                      <th className="px-4 py-3 font-semibold text-right">Güncel Bakiye</th>
                      <th className="px-4 py-3 font-semibold text-right">Aylık Fark</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {activeAccounts.map((a) => {
                      const diff = a.balance - a.lastMonthBalance;
                      const pct = a.lastMonthBalance > 0 ? Math.round((diff / a.lastMonthBalance) * 100) : 0;
                      return (
                        <tr
                          key={a.id}
                          onClick={() => openStatement(a)}
                          className="clickable-row"
                          title="Ekstreyi görmek için tıklayın"
                        >
                          <td className="px-4 py-3 font-bold text-slate-900">
                            {a.name} <span className="text-xs font-normal text-slate-500">({a.bankName})</span>
                            <span className="ml-2 text-[11px] font-semibold text-brand-600">Ekstre →</span>
                          </td>
                          <td className="px-4 py-3 text-right text-slate-600">{formatTRY(a.lastMonthBalance)}</td>
                          <td className="px-4 py-3 text-right text-emerald-700 font-semibold">+{formatTRY(a.monthIn)}</td>
                          <td className="px-4 py-3 text-right text-rose-700 font-semibold">-{formatTRY(a.monthOut)}</td>
                          <td className="px-4 py-3 text-right text-amber-700 font-bold">-{formatFeeTL(eftTotalsByAccount[a.id] || 0)}</td>
                          <td className="px-4 py-3 text-right font-extrabold text-slate-900">{formatTRY(a.balance)}</td>
                          <td className={`px-4 py-3 text-right font-bold ${diff >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                            {diff >= 0 ? '+' : ''}{formatTRY(diff)} ({diff >= 0 ? '+' : ''}{pct}%)
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot className="bg-brand-900 text-white text-xs sm:text-sm">
                    <tr>
                      <td colSpan="4" className="px-4 py-3 font-bold">TOPLAM GİDEN EFT ÜCRETLERİ & GÜNCEL BAKİYE</td>
                      <td className="px-4 py-3 text-right font-extrabold text-amber-300">-{formatFeeTL(grandTotalEftFees)}</td>
                      <td className="px-4 py-3 text-right font-extrabold text-emerald-300">{formatTRY(totalAllBalances)}</td>
                      <td className="px-4 py-3 text-right text-blue-200 font-semibold">Tüm Hesaplar</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>

            {/* Virman History */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2 text-sm font-bold text-slate-900">
                <span>Virman Hareketleri ({filteredVirmans.length})</span>
                <span className="text-xs px-2.5 py-1 rounded-lg bg-amber-50 text-amber-800 border border-amber-200">
                  Dönem Giden EFT Toplamı: -{formatFeeTL(periodEftFees)}
                </span>
              </div>
              <div className="divide-y divide-slate-100">
                {filteredVirmans.map((v) => (
                  <div key={v.id} className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm">
                    <div>
                      <div className="font-semibold text-slate-900">
                        {getAccountName(v.fromAccountId)} <span className="text-brand-600 mx-1">→</span> {getAccountName(v.toAccountId)}
                      </div>
                      <div className="text-xs text-slate-500">{formatDateTimeTR(v.date)} • {v.note}</div>
                    </div>
                    <div className="text-right">
                      <div className="font-extrabold text-brand-700">{formatTRY(v.amountTL)}</div>
                      {Number(v.eftFeeTL) > 0 && (
                        <div className="text-[11px] font-bold text-amber-700">EFT Ücreti: -{formatFeeTL(v.eftFeeTL)}</div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: GİDERLER (VERİ MERKEZİNDEN GİDER TÜRÜ + HESAPTAN / KARTTAN DÜŞÜM) */}
        {tab === 'expenses' && (
          <div className="space-y-5">
            {/* Gider Ekleme Formu */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Yeni Gider Kaydı (Hesaptan / Karttan Otomatik Düşer)</h3>
                  <p className="text-xs text-slate-500">Gider türleri Veri Merkezi'nden gelir; seçilen kasa veya kart bakiyesinden anında düşülür.</p>
                </div>
                {onGoToDataCenter && (
                  <button
                    type="button"
                    onClick={onGoToDataCenter}
                    className="text-xs font-semibold text-brand-700 bg-brand-50 border border-brand-200 px-3 py-1.5 rounded-xl hover:bg-brand-100"
                  >
                    Veri Merkezinde Gider Türü Ekle →
                  </button>
                )}
              </div>

              <form onSubmit={handleExpenseSubmit} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Gider Türü *</label>
                  <select
                    required
                    value={expenseForm.expenseType}
                    onChange={(e) => setExpenseForm({ ...expenseForm, expenseType: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl bg-white"
                  >
                    <option value="">Seçiniz</option>
                    {expenseTypes.map((et) => (
                      <option key={et} value={et}>{et}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Tahsil Edilecek Kart / Hesap *</label>
                  <select
                    required
                    value={expenseForm.accountId}
                    onChange={(e) => setExpenseForm({ ...expenseForm, accountId: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl bg-white"
                  >
                    {activeAccounts.map((a) => (
                      <option key={a.id} value={a.id}>{a.name} ({formatTRY(a.balance)})</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Gider Tutarı (₺) *</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={expenseForm.amountTL}
                    onChange={(e) => setExpenseForm({ ...expenseForm, amountTL: e.target.value })}
                    placeholder="Örn: 2500"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Açıklama</label>
                  <input
                    type="text"
                    value={expenseForm.note}
                    onChange={(e) => setExpenseForm({ ...expenseForm, note: e.target.value })}
                    placeholder="Fatura / kira / kargo detayı..."
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
                  />
                </div>

                <button type="submit" className="w-full py-2.5 px-4 text-xs font-bold rounded-xl bg-rose-600 text-white hover:bg-rose-700">
                  Gideri Düş & Kaydet
                </button>
              </form>
            </div>

            {/* Gider Listesi */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <PeriodFilter value={period} onChange={setPeriod} />
                <div className="flex flex-wrap gap-2">
                  <select
                    value={expenseTypeFilter}
                    onChange={(e) => setExpenseTypeFilter(e.target.value)}
                    className="px-3 py-1.5 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl"
                  >
                    <option value="all">Tüm Gider Türleri</option>
                    {expenseTypes.map((et) => <option key={et} value={et}>{et}</option>)}
                  </select>
                  <select
                    value={expenseAccountFilter}
                    onChange={(e) => setExpenseAccountFilter(e.target.value)}
                    className="px-3 py-1.5 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl"
                  >
                    <option value="all">Tüm Hesaplar / Kartlar</option>
                    {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                  </select>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 text-slate-500 text-xs uppercase border-b border-slate-200">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Tarih</th>
                      <th className="px-4 py-3 font-semibold">Gider Türü</th>
                      <th className="px-4 py-3 font-semibold">Ödenen Hesap / Kart</th>
                      <th className="px-4 py-3 font-semibold">Açıklama</th>
                      <th className="px-4 py-3 font-semibold text-right">Tutar</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredExpenses.map((ex) => (
                      <tr key={ex.id} className="hover:bg-slate-50">
                        <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">{formatDateTimeTR(ex.date)}</td>
                        <td className="px-4 py-3">
                          <span className="inline-flex px-2.5 py-0.5 rounded-full text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200">
                            {ex.expenseType}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-semibold text-slate-800">{getAccountName(ex.accountId)}</td>
                        <td className="px-4 py-3 text-xs text-slate-600">{ex.note || '-'}</td>
                        <td className="px-4 py-3 text-right font-extrabold text-rose-600">-{formatTRY(ex.amountTL)}</td>
                      </tr>
                    ))}
                    {filteredExpenses.length === 0 && (
                      <tr><td colSpan="5" className="px-4 py-8 text-center text-slate-400">Seçili filtrede gider kaydı bulunamadı.</td></tr>
                    )}
                  </tbody>
                  <tfoot className="bg-brand-900 text-white">
                    <tr>
                      <td colSpan="4" className="px-4 py-3 text-xs sm:text-sm font-bold">
                        TOPLAM GİDER ({filteredExpenses.length} Kayıt)
                      </td>
                      <td className="px-4 py-3 text-right text-sm font-extrabold text-rose-300">
                        -{formatTRY(totalFilteredExpenses)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 5: MALZEME / AKSESUAR & HEDİYE DETAYLI RAPORU */}
        {tab === 'materials' && (
          <div className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Malzeme / Aksesuar Satış & Hediye Raporu</h3>
                <p className="text-xs text-slate-500">Hangi malzemeden ne kadar satılmış, kaç adet hediye verilmiş ve en çok hangi ürünler gidiyor</p>
              </div>
              <PeriodFilter value={period} onChange={setPeriod} />
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="bg-white rounded-2xl border border-slate-200 p-4">
                <div className="text-[11px] font-semibold text-emerald-700 uppercase">Satılan Aksesuar</div>
                <div className="text-2xl font-extrabold text-emerald-700 mt-1">{materialReport.totalSoldQty} Adet</div>
                <div className="text-xs text-slate-500 mt-0.5">Gelir: {formatTRY(materialReport.totalSoldRevenue)}</div>
              </div>
              <div className="bg-white rounded-2xl border border-purple-200 bg-purple-50/30 p-4">
                <div className="text-[11px] font-semibold text-purple-700 uppercase">Hediye Verilen</div>
                <div className="text-2xl font-extrabold text-purple-700 mt-1">{materialReport.totalGiftQty} Adet</div>
                <div className="text-xs text-purple-700 mt-0.5">Kasa Maliyeti: -{formatTRY(materialReport.totalGiftCost)}</div>
              </div>
              <div className="bg-white rounded-2xl border border-slate-200 p-4">
                <div className="text-[11px] font-semibold text-brand-700 uppercase">Toplam Ürün Çıkışı</div>
                <div className="text-2xl font-extrabold text-brand-800 mt-1">{materialReport.totalSoldQty + materialReport.totalGiftQty} Adet</div>
                <div className="text-xs text-slate-500 mt-0.5">Satış + Hediye</div>
              </div>
              <div className="bg-white rounded-2xl border border-brand-200 bg-brand-50/40 p-4">
                <div className="text-[11px] font-semibold text-brand-700 uppercase">En Çok Giden Ürün</div>
                <div className="text-sm font-extrabold text-slate-900 mt-1 truncate">{materialReport.topProduct ? materialReport.topProduct.name : '-'}</div>
                <div className="text-xs text-brand-700 mt-0.5">
                  {materialReport.topProduct ? `${materialReport.topProduct.totalQty} adet (${materialReport.topProduct.soldQty} satış, ${materialReport.topProduct.giftQty} hediye)` : 'Kayıt yok'}
                </div>
              </div>
            </div>

            {/* En Çok Giden Malzemeler Tablosu */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-100 text-sm font-bold text-slate-900">
                En Çok Giden Ürünler Sıralaması ({materialReport.ranked.length} Ürün)
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 text-slate-500 text-xs uppercase border-b border-slate-200">
                    <tr>
                      <th className="px-4 py-3 font-semibold">#</th>
                      <th className="px-4 py-3 font-semibold">Malzeme / Aksesuar</th>
                      <th className="px-4 py-3 font-semibold">Kategori / Uyumlu</th>
                      <th className="px-4 py-3 font-semibold text-center">Satış Adet</th>
                      <th className="px-4 py-3 font-semibold text-center">Hediye Adet</th>
                      <th className="px-4 py-3 font-semibold text-center">Toplam Çıkış</th>
                      <th className="px-4 py-3 font-semibold text-right">Satış Geliri</th>
                      <th className="px-4 py-3 font-semibold text-right">Hediye Maliyeti</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {materialReport.ranked.map((p, idx) => (
                      <tr key={p.name} className="hover:bg-slate-50">
                        <td className="px-4 py-3 font-bold text-slate-400">{idx + 1}</td>
                        <td className="px-4 py-3 font-bold text-slate-900">{p.name}</td>
                        <td className="px-4 py-3 text-xs text-slate-600">{p.category} • {p.deviceModel}</td>
                        <td className="px-4 py-3 text-center font-bold text-emerald-700">{p.soldQty}</td>
                        <td className="px-4 py-3 text-center font-bold text-purple-700">{p.giftQty}</td>
                        <td className="px-4 py-3 text-center font-extrabold text-brand-800">{p.totalQty}</td>
                        <td className="px-4 py-3 text-right font-bold text-emerald-700">{formatTRY(p.soldRevenueTL)}</td>
                        <td className="px-4 py-3 text-right font-bold text-purple-700">-{formatTRY(p.giftCostTL)}</td>
                      </tr>
                    ))}
                    {materialReport.ranked.length === 0 && (
                      <tr><td colSpan="8" className="px-4 py-8 text-center text-slate-400">Seçili dönemde malzeme hareketi yok.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Geçmiş Aksesuar Satış & Hediye Hareketleri */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-100 text-sm font-bold text-slate-900">
                Malzeme Çıkış Geçmişi ({materialReport.periodItems.length} İşlem)
              </div>
              <div className="divide-y divide-slate-100">
                {materialReport.periodItems.map((item) => (
                  <div key={item.id} className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${item.isGift ? 'bg-purple-600 text-white' : 'bg-emerald-600 text-white'}`}>
                          {item.isGift ? 'HEDİYE' : 'SATIŞ'}
                        </span>
                        <span className="font-bold text-sm text-slate-900">{item.accessoryName} (×{item.qty})</span>
                        <span className="text-slate-500">• {getCustomerName(item.customerId)}</span>
                      </div>
                      <div className="text-slate-500 mt-0.5">{formatDateTimeTR(item.date)} • {item.note}</div>
                    </div>
                    <div className={`font-extrabold text-sm ${item.isGift ? 'text-purple-700' : 'text-emerald-700'}`}>
                      {item.isGift ? `Maliyet: -${formatTRY(item.totalCostTL)}` : `+${formatTRY(item.totalSaleTL)}`}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* CARD / ACCOUNT STATEMENT (EKSTRE) MODAL */}
        <Modal
          open={!!statementAccount}
          onClose={() => setStatementAccount(null)}
          title={statementData.account ? `${statementData.account.name} — Hesap / Kart Ekstresi` : 'Ekstre'}
          subtitle={statementData.account ? `${statementData.account.bankName} • ${statementData.account.cardNumber}` : ''}
          size="xl"
        >
          {statementData.account && (
            <div className="space-y-4">
              {/* Top Gradient Summary Banner */}
              <div className={`rounded-2xl p-4 sm:p-5 text-white bg-gradient-to-r ${statementData.account.color} flex flex-col sm:flex-row sm:items-center justify-between gap-3`}>
                <div>
                  <div className="text-xs opacity-85 font-semibold">{statementData.account.bankName} • {statementData.account.cardNumber}</div>
                  <div className="text-lg font-bold mt-0.5">{statementData.account.name}</div>
                  {statementData.account.type !== 'merkez_kasa' && (
                    <div className="text-[11px] opacity-85 mt-1">
                      Varsayılan EFT Ücreti: {statementData.account.defaultEftFee > 0 ? `${statementData.account.defaultEftFee} ₺` : 'Ücretsiz'}
                    </div>
                  )}
                </div>
                <div className="sm:text-right">
                  <div className="text-xs opacity-80">Güncel Bakiye</div>
                  <div className="text-2xl sm:text-3xl font-extrabold">{formatTRY(statementData.account.balance)}</div>
                </div>
              </div>

              {/* Statement KPI Row */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3">
                  <div className="text-[11px] font-semibold text-emerald-700">Toplam Giriş</div>
                  <div className="text-base font-extrabold text-emerald-700 mt-0.5">+{formatTRY(statementData.totalIn)}</div>
                </div>
                <div className="bg-rose-50 border border-rose-200 rounded-xl p-3">
                  <div className="text-[11px] font-semibold text-rose-700">Toplam Çıkış</div>
                  <div className="text-base font-extrabold text-rose-700 mt-0.5">-{formatTRY(statementData.totalOut)}</div>
                </div>
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-3">
                  <div className="text-[11px] font-semibold text-amber-800">Giden EFT Ücreti</div>
                  <div className="text-base font-extrabold text-amber-800 mt-0.5">-{formatFeeTL(statementData.totalEftOut)}</div>
                </div>
                <div className="bg-brand-50 border border-brand-200 rounded-xl p-3">
                  <div className="text-[11px] font-semibold text-brand-700">Net Hareket</div>
                  <div className={`text-base font-extrabold mt-0.5 ${statementData.net >= 0 ? 'text-brand-800' : 'text-rose-700'}`}>
                    {statementData.net >= 0 ? '+' : ''}{formatTRY(statementData.net)}
                  </div>
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                  <div className="text-[11px] font-semibold text-slate-500">İşlem Adedi</div>
                  <div className="text-base font-extrabold text-slate-900 mt-0.5">{statementData.rows.length} İşlem</div>
                </div>
              </div>

              {/* Filter Bar */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-slate-50 p-3 rounded-xl border border-slate-200">
                <PeriodFilter value={stmtPeriod} onChange={setStmtPeriod} />
                <div className="flex flex-wrap gap-2">
                  <select
                    value={stmtDirection}
                    onChange={(e) => setStmtDirection(e.target.value)}
                    className="px-2.5 py-1.5 text-xs font-semibold bg-white border border-slate-200 rounded-lg"
                  >
                    <option value="all">Giriş & Çıkış</option>
                    <option value="in">Sadece Girişler (+)</option>
                    <option value="out">Sadece Çıkışlar (-)</option>
                  </select>
                  <select
                    value={stmtKind}
                    onChange={(e) => setStmtKind(e.target.value)}
                    className="px-2.5 py-1.5 text-xs font-semibold bg-white border border-slate-200 rounded-lg"
                  >
                    <option value="all">Tüm İşlem Türleri</option>
                    <option value="satis">Satış Tahsilatı</option>
                    <option value="virman">Virman</option>
                    <option value="eft">EFT Ücreti</option>
                    <option value="gider">Gider</option>
                    <option value="iade">Geri Alım / İade</option>
                  </select>
                </div>
              </div>

              {/* Statement Transactions Table */}
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs sm:text-sm">
                    <thead className="bg-slate-50 text-slate-500 text-[11px] uppercase border-b border-slate-200">
                      <tr>
                        <th className="px-3.5 py-2.5 font-semibold">Tarih</th>
                        <th className="px-3.5 py-2.5 font-semibold">İşlem Türü</th>
                        <th className="px-3.5 py-2.5 font-semibold">Açıklama / Detay</th>
                        <th className="px-3.5 py-2.5 font-semibold text-right">Tutar</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {statementData.rows.map((r) => {
                        const isIn = r.direction === 'in';
                        const badgeCls =
                          r.kind === 'satis'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : r.kind === 'virman'
                            ? 'bg-brand-50 text-brand-700 border-brand-200'
                            : r.kind === 'eft'
                            ? 'bg-amber-50 text-amber-800 border-amber-200'
                            : 'bg-rose-50 text-rose-700 border-rose-200';
                        return (
                          <tr key={r.id} className="hover:bg-slate-50">
                            <td className="px-3.5 py-3 text-xs text-slate-500 whitespace-nowrap">{formatDateTimeTR(r.date)}</td>
                            <td className="px-3.5 py-3 whitespace-nowrap">
                              <span className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-bold border ${badgeCls}`}>
                                {r.kindLabel}
                              </span>
                            </td>
                            <td className="px-3.5 py-3">
                              <div className="font-semibold text-slate-900">{r.title}</div>
                              <div className="text-[11px] text-slate-500">{r.detail}</div>
                            </td>
                            <td className={`px-3.5 py-3 text-right font-extrabold whitespace-nowrap ${isIn ? 'text-emerald-600' : r.kind === 'eft' ? 'text-amber-700' : 'text-rose-600'}`}>
                              {isIn ? '+' : '-'}{r.kind === 'eft' ? formatFeeTL(r.amountTL) : formatTRY(r.amountTL)}
                            </td>
                          </tr>
                        );
                      })}
                      {statementData.rows.length === 0 && (
                        <tr>
                          <td colSpan="4" className="px-4 py-8 text-center text-sm text-slate-400">
                            Bu kart / hesap için seçili filtrede işlem bulunamadı.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </Modal>

        {/* CUSTOMER HISTORY MODAL (DOUBLE CLICK) */}
        <Modal
          open={!!selectedCustomer}
          onClose={() => setSelectedCustomer(null)}
          title={selectedCustomer ? `${selectedCustomer.name} — Müşteri Geçmişi` : ''}
          subtitle={selectedCustomer ? `${selectedCustomer.phone} • ${selectedCustomer.type}` : ''}
          size="xl"
        >
          {selectedCustomer && (
            <div className="space-y-5">
              {customerHistory.debtTL > 0 && (
                <div className="bg-amber-50 border border-amber-300 rounded-xl p-3.5 flex items-center justify-between gap-2">
                  <div>
                    <div className="text-[11px] font-bold uppercase text-amber-800">Müşteriye Güncel Borcumuz</div>
                    <div className="text-xl font-extrabold text-amber-900">{formatTRY(customerHistory.debtTL)}</div>
                  </div>
                </div>
              )}

              <div>
                <h4 className="text-xs font-bold uppercase text-brand-700 mb-2">Bizden Aldığı Cihazlar ({customerHistory.boughtFromUs.length})</h4>
                {customerHistory.boughtFromUs.length === 0 ? (
                  <p className="text-xs text-slate-400 bg-slate-50 p-3 rounded-xl">Henüz satış kaydı yok.</p>
                ) : (
                  <div className="space-y-2">
                    {customerHistory.boughtFromUs.map((s) => {
                      const dev = getDevice(s.deviceId);
                      return (
                        <div key={s.id} className="p-3 rounded-xl border border-slate-200 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                          <div>
                            <div className="font-bold text-slate-900 text-sm">{dev ? `${dev.brand} ${dev.model} (#${dev.stockCode})` : 'Cihaz'}</div>
                            <div className="text-slate-600 mt-0.5">
                              {formatDateTimeTR(s.date)} • <strong>{getSaleMethodLabel(s.method)}</strong>
                              {s.cashAmountTL > 0 && ` • Nakit: ${formatCurrencyDetail(s.cashCurrency, s.cashQty, s.cashRate, s.cashAmountTL)}`}
                            </div>
                          </div>
                          <div className="font-extrabold text-brand-700 text-sm">{formatTRY(s.totalAmountTL)}</div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div>
                <h4 className="text-xs font-bold uppercase text-emerald-700 mb-2">Bize Sattığı / Bıraktığı Cihazlar ({customerHistory.soldToUs.length})</h4>
                {customerHistory.soldToUs.length === 0 ? (
                  <p className="text-xs text-slate-400 bg-slate-50 p-3 rounded-xl">Henüz alış kaydı yok.</p>
                ) : (
                  <div className="space-y-2">
                    {customerHistory.soldToUs.map((d) => (
                      <div key={d.id} className="p-3 rounded-xl border border-emerald-200 bg-emerald-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                        <div>
                          <div className="font-bold text-slate-900 text-sm">{d.brand} {d.model} (#{d.stockCode})</div>
                          <div className="text-slate-600 mt-0.5">
                            {formatDateTR(d.purchaseDate)} • {d.region} / {d.invoiceType} • {formatCurrencyDetail(d.purchaseCurrency, d.purchaseQty, d.purchaseRate, d.purchasePriceTL)}
                          </div>
                        </div>
                        <span className="px-2.5 py-1 rounded-full bg-white border border-slate-200 font-semibold text-slate-700">{d.status}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {customerHistory.soldAccessories.length > 0 && (
                <div>
                  <h4 className="text-xs font-bold uppercase text-indigo-700 mb-2">Bize Sattığı Aksesuarlar ({customerHistory.soldAccessories.length})</h4>
                  <div className="space-y-2">
                    {customerHistory.soldAccessories.map((a) => (
                      <div key={a.id} className="p-3 rounded-xl border border-indigo-200 bg-indigo-50/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                        <div>
                          <div className="font-bold text-slate-900 text-sm">{a.name} ({a.category})</div>
                          <div className="text-slate-600 mt-0.5">
                            Uyumlu: {a.deviceBrand} {a.deviceModel} • Stok: {a.stock} adet • Birim Alış: {formatTRY(a.purchasePrice)}
                          </div>
                        </div>
                        <span className={`px-2.5 py-1 rounded-full font-bold border ${
                          a.purchasePaymentAccountId === 'borc'
                            ? 'bg-amber-50 text-amber-800 border-amber-200'
                            : 'bg-white text-slate-700 border-slate-200'
                        }`}>
                          {a.purchasePaymentAccountId === 'borc' ? 'Cari Borç' : a.purchasePaymentAccountId === 'mevcut_stok' ? 'Açılış Stoğu' : 'Hesaptan Ödendi'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {customerHistory.debtList.length > 0 && (
                <div>
                  <h4 className="text-xs font-bold uppercase text-amber-700 mb-2">Cari Borç & Ödeme Hareketleri ({customerHistory.debtList.length})</h4>
                  <div className="space-y-2">
                    {customerHistory.debtList.map((dp) => {
                      const isDebtAdd = dp.accountId === 'manual_debt' || Number(dp.amountTL) < 0;
                      const absAmt = Math.abs(Number(dp.amountTL) || 0);
                      return (
                        <div
                          key={dp.id}
                          className={`p-3 rounded-xl border flex items-center justify-between text-xs ${
                            isDebtAdd ? 'border-amber-200 bg-amber-50/60' : 'border-emerald-200 bg-emerald-50/50'
                          }`}
                        >
                          <div>
                            <div className="font-bold text-slate-900">
                              {isDebtAdd ? 'Borç Eklendi' : 'Borç Ödemesi Yapıldı'}
                            </div>
                            <div className="text-slate-600">{formatDateTimeTR(dp.date)}{dp.note ? ` • ${dp.note}` : ''}</div>
                          </div>
                          <div className={`font-extrabold ${isDebtAdd ? 'text-amber-800' : 'text-emerald-700'}`}>
                            {isDebtAdd ? `+${formatTRY(absAmt)}` : `-${formatTRY(absAmt)}`}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </Modal>

        {/* ADD CUSTOMER MODAL */}
        <Modal open={custModal} onClose={() => { if (!custSaving) setCustModal(false); }} dismissible={!custSaving} title="Yeni Müşteri / Cari Ekle">
          <form onSubmit={handleCustomerSubmit} className="space-y-3">
            {custError && (
              <div className="bg-rose-50 border border-rose-300 text-rose-700 text-xs font-semibold px-3.5 py-2.5 rounded-xl">
                ⚠ {custError}
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Ad Soyad / Firma Ünvanı *</label>
                <input required disabled={custSaving} value={custForm.name} onChange={(e) => setCustForm({ ...custForm, name: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl disabled:bg-slate-100" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">T.C. Kimlik No (11 Hane)</label>
                <input
                  disabled={custSaving}
                  value={custForm.tcNo}
                  onChange={(e) => setCustForm({ ...custForm, tcNo: normalizeTcNo(e.target.value) })}
                  placeholder="Örn: 12345678901"
                  maxLength="11"
                  inputMode="numeric"
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-xl disabled:bg-slate-100"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Telefon *</label>
                <input
                  required
                  disabled={custSaving}
                  value={custForm.phone}
                  onChange={(e) => {
                    setCustError('');
                    setCustForm({ ...custForm, phone: formatPhoneTR(e.target.value) });
                  }}
                  placeholder="0505 712 88 31"
                  maxLength="14"
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-xl disabled:bg-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Cari Tipi</label>
                <select disabled={custSaving} value={custForm.type} onChange={(e) => setCustForm({ ...custForm, type: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl disabled:bg-slate-100">
                  <option>Bireysel</option>
                  <option>Esnaf / Toptancı</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Not</label>
              <input disabled={custSaving} value={custForm.note} onChange={(e) => setCustForm({ ...custForm, note: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl disabled:bg-slate-100" />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" disabled={custSaving} onClick={() => setCustModal(false)} className="px-4 py-2 text-xs font-semibold rounded-xl border border-slate-200 disabled:opacity-50">Vazgeç</button>
              <button type="submit" disabled={custSaving} className="inline-flex items-center gap-2 px-5 py-2 text-xs font-semibold rounded-xl bg-brand-600 text-white disabled:opacity-70">
                {custSaving && <Spinner className="w-3.5 h-3.5 text-white" />}
                <span>{custSaving ? 'Kontrol ediliyor...' : 'Kaydet'}</span>
              </button>
            </div>
          </form>
        </Modal>

        {/* ADD / EDIT CARD / BANK MODAL */}
        <Modal
          open={cardModal}
          onClose={() => { setCardModal(false); setEditingAccountId(null); }}
          title={editingAccountId ? 'Kart / Hesap Bilgilerini Düzenle' : 'Yeni Banka / Kredi Kartı Tanımla'}
          subtitle="Banka veya kredi kartı seçimi, varsayılan EFT ücreti ve özel banka ekleme"
        >
          <form onSubmit={handleCardSubmit} className="space-y-4">
            {/* BANKA MI KREDİ KARTI MI? */}
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1.5">Kart Tipi *</label>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setCardForm({ ...cardForm, type: 'banka' })}
                  className={`py-2.5 px-3 rounded-xl border-2 text-xs sm:text-sm font-bold transition ${
                    cardForm.type === 'banka'
                      ? 'bg-brand-600 text-white border-brand-600 shadow-xs'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  Banka Kartı / Hesap
                </button>
                <button
                  type="button"
                  onClick={() => setCardForm({ ...cardForm, type: 'kredi_karti' })}
                  className={`py-2.5 px-3 rounded-xl border-2 text-xs sm:text-sm font-bold transition ${
                    cardForm.type === 'kredi_karti'
                      ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  Kredi Kartı
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* BANKA SEÇİMİ + DİĞER BANKA EKLEME */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Banka Seçimi *</label>
                <select
                  required
                  value={cardForm.bankName}
                  onChange={(e) => setCardForm({ ...cardForm, bankName: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl bg-white focus:ring-2 focus:ring-brand-500 focus:outline-none"
                >
                  <option value="">Banka seçiniz...</option>
                  {bankOptions.map((b) => (
                    <option key={b} value={b}>{b}</option>
                  ))}
                  <option value="__other__">+ Diğer Banka Ekle...</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Kart / Hesap Adı *</label>
                <input
                  required
                  value={cardForm.name}
                  onChange={(e) => setCardForm({ ...cardForm, name: e.target.value })}
                  placeholder={cardForm.type === 'kredi_karti' ? 'Örn: Akbank Ticari Kredi Kartı' : 'Örn: Akbank POS / Vadesiz'}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-brand-500 focus:outline-none"
                />
              </div>
            </div>

            {/* DİĞER BANKA ADI GİRİŞİ */}
            {cardForm.bankName === '__other__' && (
              <div className="bg-amber-50 border border-amber-200 rounded-xl p-3">
                <label className="block text-xs font-semibold text-amber-900 mb-1">Yeni Banka Adı *</label>
                <input
                  required
                  value={cardForm.customBankName}
                  onChange={(e) => setCardForm({ ...cardForm, customBankName: e.target.value })}
                  placeholder="Örn: Şekerbank, Odeabank, Fibabanka..."
                  className="w-full px-3 py-2 text-sm bg-white border border-amber-300 rounded-xl focus:ring-2 focus:ring-brand-500 focus:outline-none"
                />
                <div className="text-[11px] text-amber-800 mt-1">Kaydettiğinizde bu banka sonraki kart eklemeleri için listeye otomatik eklenir.</div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Son 4 Hane</label>
                <input
                  maxLength="4"
                  value={cardForm.cardNumber}
                  onChange={(e) => setCardForm({ ...cardForm, cardNumber: e.target.value })}
                  placeholder="Örn: 5412"
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {cardForm.type === 'kredi_karti' ? 'Mevcut Borç (₺) (Otomatik - yazılır)' : 'Başlangıç Bakiyesi (₺)'}
                </label>
                <input
                  type="number"
                  value={cardForm.balance}
                  onChange={(e) => setCardForm({ ...cardForm, balance: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-brand-800 mb-1">Varsayılan EFT Ücreti (₺)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={cardForm.defaultEftFee}
                  onChange={(e) => setCardForm({ ...cardForm, defaultEftFee: e.target.value })}
                  placeholder="Örn: 6.50"
                  className="w-full px-3 py-2 text-sm bg-brand-50/40 border border-brand-300 rounded-xl focus:ring-2 focus:ring-brand-500 focus:outline-none"
                />
              </div>
            </div>

            {/* KREDİ KARTI ÖZEL ALANLARI: LİMİT + HESAP KESİM + SON ÖDEME GÜNÜ */}
            {cardForm.type === 'kredi_karti' && (
              <div className="bg-indigo-50/60 border border-indigo-200 rounded-xl p-3.5 space-y-2.5">
                <div className="text-xs font-bold uppercase text-indigo-900">Kredi Kartı Limit & Ekstre Bildirim Tarihleri</div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Kart Limiti (₺)</label>
                    <input
                      type="number"
                      min="0"
                      value={cardForm.creditLimit}
                      onChange={(e) => setCardForm({ ...cardForm, creditLimit: e.target.value })}
                      placeholder="Örn: 200000"
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-xl"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Hesap Kesim Günü (1-31)</label>
                    <input
                      type="number"
                      min="1"
                      max="31"
                      value={cardForm.statementDay}
                      onChange={(e) => setCardForm({ ...cardForm, statementDay: e.target.value })}
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-xl"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-indigo-900 mb-1">Son Ödeme Günü (1-31) *</label>
                    <input
                      type="number"
                      min="1"
                      max="31"
                      required
                      value={cardForm.dueDay}
                      onChange={(e) => setCardForm({ ...cardForm, dueDay: e.target.value })}
                      className="w-full px-3 py-2 text-sm bg-white border border-indigo-300 rounded-xl"
                    />
                  </div>
                </div>
                <div className="text-[11px] text-indigo-800">
                  Kredi kartından yapılan harcamalar <strong>eksi (-) borç</strong> olarak yazılır; son ödeme gününe 5 gün kala Anasayfa ve üst barda otomatik bildirim çıkar.
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="text-slate-500 font-medium">Hızlı EFT ücreti:</span>
              {[0, 6.5, 8.5, 15, 25].map((fee) => (
                <button
                  key={fee}
                  type="button"
                  onClick={() => setCardForm({ ...cardForm, defaultEftFee: fee })}
                  className={`px-2.5 py-1 rounded-lg border font-semibold transition ${
                    Number(cardForm.defaultEftFee) === fee
                      ? 'bg-brand-600 text-white border-brand-600'
                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {fee === 0 ? 'Ücretsiz (0 ₺)' : `${fee} ₺`}
                </button>
              ))}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Kart Rengi</label>
              <div className="flex flex-wrap gap-2">
                {CARD_COLORS.map((c) => (
                  <button
                    key={c.cls}
                    type="button"
                    onClick={() => setCardForm({ ...cardForm, color: c.cls })}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold text-white bg-gradient-to-r ${c.cls} ${cardForm.color === c.cls ? 'ring-2 ring-offset-2 ring-brand-600' : 'opacity-80'}`}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => { setCardModal(false); setEditingAccountId(null); }} className="px-4 py-2 text-xs font-semibold rounded-xl border border-slate-200">Vazgeç</button>
              <button type="submit" className="px-5 py-2 text-xs font-semibold rounded-xl bg-brand-600 text-white">
                {editingAccountId ? 'Değişiklikleri Kaydet' : 'Kartı Tanımla'}
              </button>
            </div>
          </form>
        </Modal>

        {/* PASSWORD PROTECTION MODAL FOR CARD EDIT / SOFT DELETE / RESTORE */}
        <Modal
          open={!!pinAction}
          onClose={() => setPinAction(null)}
          dismissible={false}
          size="md"
          title={
            pinAction?.mode === 'delete'
              ? 'Kart Silme Onayı (Şifre Gerekli)'
              : pinAction?.mode === 'restore'
              ? 'Kart Geri Yükleme Onayı (Şifre Gerekli)'
              : 'Kart Düzenleme Onayı (Şifre Gerekli)'
          }
          subtitle={pinAction ? `${pinAction.account.name} (${pinAction.account.bankName})` : ''}
        >
          {pinAction && (
            <form onSubmit={handlePinConfirm} className="space-y-4">
              {pinAction.mode === 'delete' && (
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-900">
                  <strong>Soft Delete Koruması:</strong> Kart pasife alınır, yeni işlemlerde görünmez; ancak geçmiş tüm satış, virman, gider ve ekstre kayıtları kesinlikle bozulmaz.
                </div>
              )}
              {pinError && (
                <div className="bg-rose-50 border border-rose-300 text-rose-700 text-xs font-semibold px-3 py-2 rounded-xl">
                  ⚠ {pinError}
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  İşlem Güvenlik Şifresi * <span className="font-normal text-slate-400">(Varsayılan: 1234 — Ayarlar'dan değiştirilebilir)</span>
                </label>
                <input
                  type="password"
                  autoFocus
                  required
                  value={pinInput}
                  onChange={(e) => { setPinError(''); setPinInput(e.target.value); }}
                  placeholder="Şifrenizi girin..."
                  className="w-full px-3.5 py-2.5 text-sm font-mono tracking-widest border border-slate-300 rounded-xl focus:ring-2 focus:ring-brand-500 focus:outline-none"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button type="button" onClick={() => setPinAction(null)} className="px-4 py-2 text-xs font-semibold rounded-xl border border-slate-200">
                  İptal
                </button>
                <button
                  type="submit"
                  className={`px-5 py-2 text-xs font-bold rounded-xl text-white ${
                    pinAction.mode === 'delete' ? 'bg-rose-600 hover:bg-rose-700' : 'bg-brand-600 hover:bg-brand-700'
                  }`}
                >
                  {pinAction.mode === 'delete' ? 'Şifreyi Onayla & Kartı Sil' : pinAction.mode === 'restore' ? 'Onayla & Geri Yükle' : 'Şifreyi Onayla & Düzenle'}
                </button>
              </div>
            </form>
          )}
        </Modal>

        {/* CARİYE BORÇ EKLE MODAL */}
        <Modal
          open={!!addDebtTarget}
          onClose={() => setAddDebtTarget(null)}
          title="Cariye Borç Ekle"
          subtitle={addDebtTarget?.name ? `${addDebtTarget.name} — Manuel Cari Borç Kaydı` : 'Seçilen müşterinin cari hesabına borç ekleyin'}
          size="md"
        >
          {addDebtTarget && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const targetId = addDebtTarget.id || addDebtForm.customerId;
                const amt = Number(addDebtForm.amountTL) || 0;
                if (!targetId || amt <= 0) return;
                const targetCust = customers.find((x) => x.id === targetId);
                const ok = await window.App.confirm({
                  title: 'Cariye Borç Ekleme Onayı',
                  message: `${targetCust?.name || 'Seçili müşteri'} carisine ${formatTRY(amt)} borç eklenecek. (Kasa/kart bakiyesi etkilenmez.) Onaylıyor musunuz?`,
                  confirmText: 'Evet, Borç Ekle',
                  tone: 'amber',
                });
                if (!ok) return;
                if (onAddCustomerDebt) {
                  onAddCustomerDebt({ customerId: targetId, amountTL: amt, note: addDebtForm.note });
                }
                setAddDebtTarget(null);
              }}
              className="space-y-3"
            >
              {!addDebtTarget.id && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Müşteri / Cari Seçin *</label>
                  <select
                    required
                    value={addDebtForm.customerId}
                    onChange={(e) => setAddDebtForm({ ...addDebtForm, customerId: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl bg-white"
                  >
                    <option value="">Müşteri seçin...</option>
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>{c.name} ({c.phone})</option>
                    ))}
                  </select>
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Eklenecek Borç Tutarı (TL) *</label>
                <input
                  type="number"
                  min="1"
                  required
                  value={addDebtForm.amountTL}
                  onChange={(e) => setAddDebtForm({ ...addDebtForm, amountTL: e.target.value })}
                  placeholder="Örn: 5000"
                  className="w-full px-3 py-2 text-sm font-bold border border-slate-300 rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Açıklama</label>
                <input
                  type="text"
                  value={addDebtForm.note}
                  onChange={(e) => setAddDebtForm({ ...addDebtForm, note: e.target.value })}
                  placeholder="Örn: Eski devir borcu, tamir / parça borcu..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
                />
              </div>
              <div className="bg-amber-50 border border-amber-200 rounded-xl p-2.5 text-[11px] text-amber-900">
                Bu işlem seçilen müşteriye olan borcunuzu artırır; kasa veya banka bakiyesinden para düşmez.
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button type="button" onClick={() => setAddDebtTarget(null)} className="px-4 py-2 text-xs font-semibold rounded-xl border border-slate-200">
                  İptal
                </button>
                <button type="submit" className="px-5 py-2 text-xs font-bold rounded-xl bg-amber-600 text-white hover:bg-amber-700">
                  Cariye Borç Ekle
                </button>
              </div>
            </form>
          )}
        </Modal>
      </div>
    );
  }

  window.App.Pages = window.App.Pages || {};
  window.App.Pages.CariPage = CariPage;
})();
