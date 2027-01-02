(function () {
  const { useState, useEffect, useRef } = React;
  const { MockData, Components, Pages, Utils } = window.App;
  const { Layout, ConfirmModal, BarcodeScannerModal } = Components;
  const { Dashboard, DevicesPage, AccessoriesPage, SalesPage, ReturnsPage, CustomersPage, CariPage, DataCenterPage, ReportsPage, SettingsPage, LogsPage } = Pages;
  const { formatTRY, parseAmount, normalizeTcNo, getSaleMethodLabel } = Utils;

  function App() {
    const [activePage, setActivePage] = useState('dashboard');
    const [pageFilter, setPageFilter] = useState({});
    const [toast, setToast] = useState(null);

    const [catalog, setCatalog] = useState(MockData.initialCatalog);
    const [customers, setCustomers] = useState(MockData.initialCustomers);
    const [accounts, setAccounts] = useState(MockData.initialAccounts);
    const [devices, setDevices] = useState(MockData.initialDevices);
    const [accessories, setAccessories] = useState(MockData.initialAccessories);
    const [sales, setSales] = useState(MockData.initialSales);
    const [returns, setReturns] = useState(MockData.initialReturns);
    const [virmans, setVirmans] = useState(MockData.initialVirmans);
    const [expenses, setExpenses] = useState(MockData.initialExpenses || []);
    const [accessorySales, setAccessorySales] = useState(MockData.initialAccessorySales || []);
    const [debtPayments, setDebtPayments] = useState([]);
    const [logs, setLogs] = useState(MockData.initialLogs);
    const [securityPin, setSecurityPin] = useState('1234');
    const [backupEmail, setBackupEmail] = useState('');

    // Laravel + MySQL API state (Concurrent-safe Delta Sync — PC & Mobil aynı anda çalışabilir!)
    const [apiMode, setApiMode] = useState('loading'); // loading | mysql | offline
    const [syncStatus, setSyncStatus] = useState('idle'); // idle | saving | saved | error
    const hydratedFromDbRef = useRef(false);
    const skipNextSyncRef = useRef(false);
    const prevSyncedRef = useRef(null);

    const getCsrfToken = () => document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || '';

    const handleLogout = async () => {
      if (window.App.confirm) {
        const ok = await window.App.confirm({
          title: 'Çıkış Yap',
          message: 'Oturumunuzu kapatıp giriş ekranına dönmek istiyor musunuz?',
          confirmText: 'Çıkış Yap',
          tone: 'rose',
        });
        if (!ok) return;
      }
      const form = document.createElement('form');
      form.method = 'POST';
      form.action = '/logout';
      const tok = document.createElement('input');
      tok.type = 'hidden';
      tok.name = '_token';
      tok.value = getCsrfToken();
      form.appendChild(tok);
      document.body.appendChild(form);
      form.submit();
    };

    const hydrateFromServer = () => {
      return fetch('/api/bootstrap', { credentials: 'same-origin', headers: { Accept: 'application/json' } })
        .then((res) => {
          if (res.status === 401 || res.status === 419) {
            window.location.href = '/login';
            return null;
          }
          if (!res.ok) throw new Error('API ' + res.status);
          return res.json();
        })
        .then((data) => {
          if (!data) return;
          skipNextSyncRef.current = true;
          hydratedFromDbRef.current = true;
          const nextCatalog = data.catalog || MockData.initialCatalog;
          const nextCustomers = Array.isArray(data.customers) ? data.customers : [];
          const nextAccounts = Array.isArray(data.accounts) && data.accounts.length > 0 ? data.accounts : MockData.initialAccounts;
          const nextDevices = Array.isArray(data.devices) ? data.devices : [];
          const nextAccessories = Array.isArray(data.accessories) ? data.accessories : [];
          const nextSales = Array.isArray(data.sales) ? data.sales : [];
          const nextReturns = Array.isArray(data.returns) ? data.returns : [];
          const nextVirmans = Array.isArray(data.virmans) ? data.virmans : [];
          const nextExpenses = Array.isArray(data.expenses) ? data.expenses : [];
          const nextAccessorySales = Array.isArray(data.accessorySales) ? data.accessorySales : [];
          const nextDebtPayments = Array.isArray(data.debtPayments) ? data.debtPayments : [];
          const nextLogs = Array.isArray(data.logs) ? data.logs : [];
          const nextPin = data.securityPin || '1234';
          const nextBackupEmail = typeof data.backupEmail === 'string' ? data.backupEmail : '';

          prevSyncedRef.current = {
            catalog: nextCatalog,
            customers: nextCustomers,
            accounts: nextAccounts,
            devices: nextDevices,
            accessories: nextAccessories,
            sales: nextSales,
            returns: nextReturns,
            virmans: nextVirmans,
            expenses: nextExpenses,
            accessorySales: nextAccessorySales,
            debtPayments: nextDebtPayments,
            logs: nextLogs,
            securityPin: nextPin,
            backupEmail: nextBackupEmail,
          };

          setCatalog(nextCatalog);
          setCustomers(nextCustomers);
          setAccounts(nextAccounts);
          setDevices(nextDevices);
          setAccessories(nextAccessories);
          setSales(nextSales);
          setReturns(nextReturns);
          setVirmans(nextVirmans);
          setExpenses(nextExpenses);
          setAccessorySales(nextAccessorySales);
          setDebtPayments(nextDebtPayments);
          setLogs(nextLogs);
          setSecurityPin(nextPin);
          setBackupEmail(nextBackupEmail);
          setApiMode('mysql');
          setSyncStatus('saved');
        });
    };

    // 1. Initial load from Laravel MySQL API (/api/bootstrap)
    useEffect(() => {
      hydrateFromServer().catch(() => {
        setApiMode('offline');
      });
    }, []);

    // 2. Concurrent-safe DELTA sync: sends ONLY changed/new rows + atomic account balance deltas!
    useEffect(() => {
      if (apiMode !== 'mysql' || !hydratedFromDbRef.current) return;
      if (skipNextSyncRef.current) {
        skipNextSyncRef.current = false;
        return;
      }

      const prev = prevSyncedRef.current || {};
      const deltaPayload = {};

      const diffArray = (key, curArr, prevArr) => {
        if (curArr === prevArr) return;
        const prevMap = new Map((prevArr || []).map((x) => [x.id, x]));
        const changed = curArr.filter((item) => prevMap.get(item.id) !== item);
        if (changed.length > 0) deltaPayload[key] = changed;
      };

      if (catalog !== prev.catalog) deltaPayload.catalog = catalog;
      if (securityPin !== prev.securityPin) deltaPayload.securityPin = securityPin;
      if (backupEmail !== prev.backupEmail) deltaPayload.backupEmail = backupEmail;

      diffArray('customers', customers, prev.customers);
      diffArray('devices', devices, prev.devices);
      diffArray('accessories', accessories, prev.accessories);
      diffArray('sales', sales, prev.sales);
      diffArray('returns', returns, prev.returns);
      diffArray('virmans', virmans, prev.virmans);
      diffArray('expenses', expenses, prev.expenses);
      diffArray('accessorySales', accessorySales, prev.accessorySales);
      diffArray('debtPayments', debtPayments, prev.debtPayments);
      diffArray('logs', logs, prev.logs);

      // Accounts: separate metadata/create/soft-delete from atomic balance deltas!
      if (accounts !== prev.accounts) {
        const prevAccMap = new Map((prev.accounts || []).map((a) => [a.id, a]));
        const metaChanged = [];
        const balanceDeltas = [];
        accounts.forEach((a) => {
          const old = prevAccMap.get(a.id);
          if (!old) {
            metaChanged.push(a);
          } else if (old !== a) {
            const metaSame =
              old.name === a.name &&
              old.bankName === a.bankName &&
              old.type === a.type &&
              old.cardNumber === a.cardNumber &&
              old.defaultEftFee === a.defaultEftFee &&
              old.creditLimit === a.creditLimit &&
              old.statementDay === a.statementDay &&
              old.dueDay === a.dueDay &&
              old.color === a.color &&
              old.deletedAt === a.deletedAt;
            if (metaSame) {
              const bDiff = Math.round(((Number(a.balance) || 0) - (Number(old.balance) || 0)) * 100) / 100;
              const inDiff = Math.round(((Number(a.monthIn) || 0) - (Number(old.monthIn) || 0)) * 100) / 100;
              const outDiff = Math.round(((Number(a.monthOut) || 0) - (Number(old.monthOut) || 0)) * 100) / 100;
              if (bDiff !== 0 || inDiff !== 0 || outDiff !== 0) {
                balanceDeltas.push({ id: a.id, balanceDelta: bDiff, monthInDelta: inDiff, monthOutDelta: outDiff });
              }
            } else {
              metaChanged.push(a);
            }
          }
        });
        if (metaChanged.length > 0) deltaPayload.accounts = metaChanged;
        if (balanceDeltas.length > 0) deltaPayload.accountDeltas = balanceDeltas;
      }

      if (Object.keys(deltaPayload).length === 0) return;

      prevSyncedRef.current = { catalog, customers, accounts, devices, accessories, sales, returns, virmans, expenses, accessorySales, debtPayments, logs, securityPin, backupEmail };

      setSyncStatus('saving');
      const timer = setTimeout(() => {
        fetch('/api/sync', {
          method: 'POST',
          credentials: 'same-origin',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
            'X-CSRF-TOKEN': getCsrfToken(),
          },
          body: JSON.stringify(deltaPayload),
        })
          .then((res) => {
            if (res.status === 401 || res.status === 419) {
              window.location.href = '/login';
              return;
            }
            if (!res.ok) throw new Error('Sync ' + res.status);
            setSyncStatus('saved');
          })
          .catch(() => {
            setSyncStatus('error');
          });
      }, 200);

      return () => clearTimeout(timer);
    }, [apiMode, catalog, customers, accounts, devices, accessories, sales, returns, virmans, expenses, accessorySales, debtPayments, logs, securityPin, backupEmail]);

    const handleResetAllData = () => {
      skipNextSyncRef.current = true;
      setCatalog(MockData.initialCatalog);
      setCustomers(MockData.initialCustomers);
      setAccounts(MockData.initialAccounts);
      setDevices(MockData.initialDevices);
      setAccessories(MockData.initialAccessories);
      setSales(MockData.initialSales);
      setReturns(MockData.initialReturns);
      setVirmans(MockData.initialVirmans);
      setExpenses(MockData.initialExpenses);
      setAccessorySales(MockData.initialAccessorySales);
      setDebtPayments([]);
      setLogs([]);
      if (apiMode === 'mysql') {
        fetch('/api/backup/reset', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { Accept: 'application/json', 'X-CSRF-TOKEN': getCsrfToken() },
        }).catch(() => {});
      }
      showToast('Tüm veriler sıfırlandı — temiz başlangıç hazır.');
    };

    const [quickDeviceTrigger, setQuickDeviceTrigger] = useState(0);
    const [quickSaleTrigger, setQuickSaleTrigger] = useState(0);
    const [quickAccSaleTrigger, setQuickAccSaleTrigger] = useState(0);

    // Centralized confirmation modal (Promise-based via window.App.confirm)
    const [confirmState, setConfirmState] = useState(null);
    const confirmResolverRef = useRef(null);

    // Centralized barcode/IMEI scanner modal (Promise-based via window.App.scanBarcode)
    const [scanState, setScanState] = useState(null);
    const scanResolverRef = useRef(null);

    useEffect(() => {
      window.App.confirm = (opts = {}) =>
        new Promise((resolve) => {
          confirmResolverRef.current = resolve;
          setConfirmState({
            title: opts.title || 'İşlemi Onayla',
            message: opts.message || 'Bu işlemi gerçekleştirmek istediğinize emin misiniz?',
            details: opts.details || [],
            confirmText: opts.confirmText || 'Evet, Onayla',
            cancelText: opts.cancelText || 'Vazgeç',
            tone: opts.tone || 'brand',
          });
        });
      window.App.scanBarcode = (opts = {}) =>
        new Promise((resolve) => {
          scanResolverRef.current = resolve;
          setScanState({
            title: opts.title || 'Barkod / IMEI Okut',
            hint: opts.hint || 'Kamerayı barkoda tutun veya el okuyucu ile okutun',
          });
        });
      return () => {
        window.App.confirm = null;
        window.App.scanBarcode = null;
      };
    }, []);

    const resolveConfirm = (val) => {
      const fn = confirmResolverRef.current;
      confirmResolverRef.current = null;
      setConfirmState(null);
      if (fn) fn(val);
    };

    const resolveScan = (code) => {
      const fn = scanResolverRef.current;
      scanResolverRef.current = null;
      setScanState(null);
      if (fn) fn(code);
    };

    const showToast = (msg) => {
      setToast(msg);
      setTimeout(() => setToast(null), 3200);
    };

    const addLog = (module, action, detail, meta = {}) => {
      setLogs((prev) => [
        {
          id: 'log-' + Date.now() + '-' + Math.random().toString(36).slice(2, 5),
          date: new Date().toISOString(),
          user: 'Yönetici (Mavi İletişim)',
          module,
          action,
          type: meta.type || 'info', // create | update | sale | return | finance | expense
          summary: meta.summary || '',
          changes: meta.changes || [], // [{ field, from, to }]
          detail,
        },
        ...prev,
      ]);
    };

    const navigateWithFilter = (page, filter = {}) => {
      // Clear quick-action modal triggers so sidebar navigation never auto-opens modals
      setQuickDeviceTrigger(0);
      setQuickSaleTrigger(0);
      setQuickAccSaleTrigger(0);
      setPageFilter(filter);
      setActivePage(page);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    const ensureCatalogItems = ({ platform = 'Android', category = 'telefon', brand = '', model = '', color = '', ram = '', storage = '' }) => {
      const skipSet = new Set(['', '-', 'evrensel', 'tüm markalar', 'tüm modeller', 'tüm cihazlar', 'diğer', 'genel']);
      const clean = (v) => String(v || '').trim();
      const bName = clean(brand);
      const mName = clean(model);
      const cName = clean(color);
      const rName = clean(ram);
      const sName = clean(storage);

      setCatalog((prev) => {
        let changed = false;
        let nextBrands = prev.brands || [];
        let nextModels = prev.models || [];
        let nextColors = prev.colors || [];
        let nextRams = prev.rams || [];
        let nextStorages = prev.storages || [];

        let resolvedBrandId = '';
        if (bName && !skipSet.has(bName.toLowerCase())) {
          const existingBrand = nextBrands.find(
            (b) => b.name.toLowerCase() === bName.toLowerCase() && b.platform === platform
          );
          if (existingBrand) {
            resolvedBrandId = existingBrand.id;
          } else {
            resolvedBrandId = 'b-' + Date.now() + '-' + Math.random().toString(36).slice(2, 5);
            nextBrands = [...nextBrands, { id: resolvedBrandId, name: bName, platform }];
            changed = true;
          }
        }

        if (mName && !skipSet.has(mName.toLowerCase()) && resolvedBrandId) {
          const existingModel = nextModels.find(
            (m) => m.name.toLowerCase() === mName.toLowerCase() && m.brandId === resolvedBrandId && m.platform === platform
          );
          if (!existingModel) {
            nextModels = [
              { id: 'm-' + Date.now() + '-' + Math.random().toString(36).slice(2, 5), name: mName, brandId: resolvedBrandId, platform, category: category || 'telefon' },
              ...nextModels,
            ];
            changed = true;
          }
        }

        if (cName && !skipSet.has(cName.toLowerCase()) && !nextColors.some((x) => x.toLowerCase() === cName.toLowerCase())) {
          nextColors = [...nextColors, cName];
          changed = true;
        }
        if (rName && !skipSet.has(rName.toLowerCase()) && !nextRams.some((x) => x.toLowerCase() === rName.toLowerCase())) {
          nextRams = [...nextRams, rName];
          changed = true;
        }
        if (sName && !skipSet.has(sName.toLowerCase()) && !nextStorages.some((x) => x.toLowerCase() === sName.toLowerCase())) {
          nextStorages = [...nextStorages, sName];
          changed = true;
        }

        if (!changed) return prev;
        return {
          ...prev,
          brands: nextBrands,
          models: nextModels,
          colors: nextColors,
          rams: nextRams,
          storages: nextStorages,
        };
      });
    };

    const handleAddDevice = (newDev) => {
      ensureCatalogItems({
        platform: newDev.platform,
        category: newDev.category,
        brand: newDev.brand,
        model: newDev.model,
        color: newDev.color,
        ram: newDev.ram,
        storage: newDev.storage,
      });
      setDevices((prev) => [newDev, ...prev]);
      const cust = customers.find((c) => c.id === newDev.purchasedFromId);

      // Deduct purchase payment from selected Merkez Kasa / Bank Card OR record as customer debt
      // ('devir' = existing opening stock: no cash/card deduction and no customer debt!)
      const paySource = newDev.purchasePaymentAccountId || 'acc-merkez';
      const costTL = Number(newDev.purchasePriceTL) || 0;
      if (costTL > 0 && paySource !== 'devir') {
        if (paySource === 'borc') {
          setCustomers((prev) =>
            prev.map((c) =>
              c.id === newDev.purchasedFromId
                ? { ...c, debtToCustomerTL: (Number(c.debtToCustomerTL) || 0) + costTL }
                : c
            )
          );
        } else {
          setAccounts((prev) =>
            prev.map((a) =>
              a.id === paySource
                ? { ...a, balance: a.balance - costTL, monthOut: a.monthOut + costTL }
                : a
            )
          );
        }
      }

      const accLabel = paySource === 'devir'
        ? 'Mevcut Stok / Devir (Kasa Etkisiz)'
        : paySource === 'borc'
        ? 'Müşteriye Borç'
        : (accounts.find((a) => a.id === paySource)?.name || 'Merkez Kasa');
      addLog(
        newDev.category === 'telefon' ? 'Telefonlar' : 'Tabletler',
        'Cihaz Eklendi',
        `${newDev.brand} ${newDev.model} (#${newDev.stockCode}) | ${newDev.region} / ${newDev.invoiceType} | ${cust?.name || '-'} | Alış: ${formatTRY(costTL)} (${accLabel})`
      );
      showToast(`${newDev.brand} ${newDev.model} (#${newDev.stockCode}) stoğa eklendi.`);
    };

    const handleEditDevice = (deviceId, updatedFields) => {
      ensureCatalogItems({
        platform: updatedFields.platform,
        category: updatedFields.category,
        brand: updatedFields.brand,
        model: updatedFields.model,
        color: updatedFields.color,
        ram: updatedFields.ram,
        storage: updatedFields.storage,
      });
      const oldDev = devices.find((d) => d.id === deviceId);
      setDevices((prev) => prev.map((d) => (d.id === deviceId ? { ...d, ...updatedFields } : d)));

      // Reconcile Kasa/Kart balance if purchase price changed on a non-borc/non-devir purchase
      if (oldDev && oldDev.purchasePaymentAccountId && oldDev.purchasePaymentAccountId !== 'borc' && oldDev.purchasePaymentAccountId !== 'devir') {
        const oldCost = Number(oldDev.purchasePriceTL) || 0;
        const newCost = Number(updatedFields.purchasePriceTL) || 0;
        const diff = newCost - oldCost; // >0 means more money went out
        if (diff !== 0) {
          setAccounts((prev) =>
            prev.map((a) =>
              a.id === oldDev.purchasePaymentAccountId
                ? {
                    ...a,
                    balance: Math.round((Number(a.balance || 0) - diff) * 100) / 100,
                    monthOut: Math.max(0, Math.round((Number(a.monthOut || 0) + diff) * 100) / 100),
                  }
                : a
            )
          );
        }
      }

      const changes = [];
      if (oldDev) {
        if (oldDev.purchasePriceTL !== updatedFields.purchasePriceTL) changes.push({ field: 'Alış Fiyatı', from: formatTRY(oldDev.purchasePriceTL), to: formatTRY(updatedFields.purchasePriceTL) });
        if (oldDev.salePriceTL !== updatedFields.salePriceTL) changes.push({ field: 'Satış Fiyatı', from: formatTRY(oldDev.salePriceTL), to: formatTRY(updatedFields.salePriceTL) });
        if (oldDev.batteryHealth !== updatedFields.batteryHealth) changes.push({ field: 'Pil Sağlığı', from: `%${oldDev.batteryHealth || '-'}`, to: `%${updatedFields.batteryHealth || '-'}` });
        if (oldDev.status !== updatedFields.status) changes.push({ field: 'Stok Durumu', from: oldDev.status, to: updatedFields.status });
        if (oldDev.imei !== updatedFields.imei) changes.push({ field: 'IMEI 1', from: oldDev.imei, to: updatedFields.imei });
      }
      addLog(
        updatedFields.category === 'tablet' ? 'Tabletler' : 'Telefonlar',
        'Cihaz Güncellendi',
        `${updatedFields.brand} ${updatedFields.model} (#${updatedFields.stockCode}) bilgileri güncellendi.`,
        { type: 'update', changes }
      );
      showToast(`${updatedFields.brand} ${updatedFields.model} güncellendi.`);
    };

    const handleSoftDeleteDevice = (deviceId) => {
      const target = devices.find((d) => d.id === deviceId && !d.deletedAt);
      if (!target) return;
      if (target.status === 'Satıldı') {
        showToast('Satılmış cihazlar silinemez; önce geri alım yapmalısınız.');
        return;
      }

      const nowIso = new Date().toISOString();
      setDevices((prev) => prev.map((d) => (d.id === deviceId ? { ...d, deletedAt: nowIso } : d)));

      // Refund purchase amount back to Kasa/Kart if paid from an account (not 'borc' or 'devir')
      const paySource = target.purchasePaymentAccountId;
      const costTL = Number(target.purchasePriceTL) || 0;
      if (costTL > 0 && paySource && paySource !== 'borc' && paySource !== 'devir') {
        setAccounts((prev) =>
          prev.map((a) =>
            a.id === paySource
              ? {
                  ...a,
                  balance: Math.round((Number(a.balance || 0) + costTL) * 100) / 100,
                  monthOut: Math.max(0, Math.round((Number(a.monthOut || 0) - costTL) * 100) / 100),
                }
              : a
          )
        );
      }

      const accLabel = paySource === 'devir'
        ? 'Mevcut Stok / Devir'
        : paySource === 'borc'
        ? 'Müşteri Borcu iptal edildi'
        : `${accounts.find((a) => a.id === paySource)?.name || 'Kasa'} hesabına +${formatTRY(costTL)} iade edildi`;

      addLog(
        target.category === 'tablet' ? 'Tabletler' : 'Telefonlar',
        'Cihaz Silindi (Soft Delete)',
        `${target.brand} ${target.model} (#${target.stockCode}) yönetici şifresiyle silindi (Soft Delete). ${accLabel}.`,
        { type: 'return' }
      );
      showToast(`${target.brand} ${target.model} (#${target.stockCode}) silindi (Soft Delete).`);
    };

    const handleAddCustomerDebt = ({ customerId, amountTL, note }) => {
      const amt = Math.abs(Number(amountTL) || 0);
      if (!customerId || amt <= 0) return;
      const cust = customers.find((c) => c.id === customerId);
      setCustomers((prev) =>
        prev.map((c) =>
          c.id === customerId
            ? { ...c, debtToCustomerTL: (Number(c.debtToCustomerTL) || 0) + amt }
            : c
        )
      );
      // Store as signed negative entry in debtPayments with accountId='manual_debt'
      // so computedDebtTL = (devices + returns - sum(debtPayments)) automatically adds +amt,
      // while Kasa/Kart statements ignore it (zero DB migration needed!)
      setDebtPayments((prev) => [
        {
          id: 'dp-add-' + Date.now(),
          date: new Date().toISOString(),
          customerId,
          accountId: 'manual_debt',
          amountTL: -amt,
          note: note || 'Cariye manuel borç kaydı',
        },
        ...prev,
      ]);
      addLog('Müşteriler / Cari', 'Cariye Manuel Borç Eklendi', `${cust?.name || '-'} | +${formatTRY(amt)}${note ? ` | ${note}` : ''}`, { type: 'finance' });
      showToast(`${cust?.name || 'Müşteri'} carisine ${formatTRY(amt)} borç eklendi.`);
    };

    const handlePayCustomerDebt = ({ customerId, accountId, amountTL, note }) => {
      const amt = Number(amountTL) || 0;
      if (!customerId || !accountId || amt <= 0) return;
      setCustomers((prev) =>
        prev.map((c) =>
          c.id === customerId
            ? { ...c, debtToCustomerTL: Math.max(0, (Number(c.debtToCustomerTL) || 0) - amt) }
            : c
        )
      );
      setAccounts((prev) =>
        prev.map((a) => (a.id === accountId ? { ...a, balance: a.balance - amt, monthOut: a.monthOut + amt } : a))
      );
      const cust = customers.find((c) => c.id === customerId);
      const acc = accounts.find((a) => a.id === accountId);
      setDebtPayments((prev) => [
        { id: 'dp-' + Date.now(), date: new Date().toISOString(), customerId, accountId, amountTL: amt, note },
        ...prev,
      ]);
      addLog('Müşteriler', 'Müşteri Borcu Ödendi', `${cust?.name || '-'} | ${acc?.name || '-'} | -${formatTRY(amt)}${note ? ` | ${note}` : ''}`);
      showToast(`${cust?.name || 'Müşteri'} için ${formatTRY(amt)} borç ödemesi yapıldı.`);
    };

    const handleSellAccessory = ({ accessoryId, customerId, qty, unitSaleTL, updateDefaultPrice = false, paymentMethod, accountId, note }) => {
      const accItem = accessories.find((a) => a.id === accessoryId);
      if (!accItem) return;
      const q = Math.max(1, Number(qty) || 1);
      const finalUnitSale = Number(unitSaleTL) || 0;
      const totalSale = q * finalUnitSale;
      const totalCost = q * (Number(accItem.purchasePrice) || 0);

      setAccessories((prev) =>
        prev.map((a) =>
          a.id === accessoryId
            ? {
                ...a,
                stock: Math.max(0, a.stock - q),
                ...(updateDefaultPrice ? { salePrice: finalUnitSale } : {}),
              }
            : a
        )
      );

      const targetAccId = paymentMethod === 'nakit'
        ? (accounts.find((a) => a.type === 'merkez_kasa')?.id || 'acc-merkez')
        : accountId;

      if (totalSale > 0 && targetAccId) {
        setAccounts((prev) =>
          prev.map((a) => (a.id === targetAccId ? { ...a, balance: a.balance + totalSale, monthIn: a.monthIn + totalSale } : a))
        );
      }

      setAccessorySales((prev) => [
        {
          id: 'as-' + Date.now(),
          date: new Date().toISOString(),
          accessoryId: accItem.id,
          accessoryName: accItem.name,
          category: accItem.category,
          deviceModel: accItem.deviceModel || 'Tüm Cihazlar',
          customerId,
          qty: q,
          unitCostTL: accItem.purchasePrice,
          unitSaleTL: Number(unitSaleTL) || 0,
          totalSaleTL: totalSale,
          totalCostTL: totalCost,
          isGift: false,
          paymentMethod,
          accountId: targetAccId,
          linkedSaleId: '',
          note: note || 'Aksesuar satışı',
        },
        ...prev,
      ]);

      const cust = customers.find((c) => c.id === customerId);
      addLog('Aksesuarlar', 'Aksesuar Satıldı', `${accItem.name} × ${q} → ${cust?.name || '-'} | ${formatTRY(totalSale)}`);
      showToast(`${accItem.name} (${q} adet) satıldı — ${formatTRY(totalSale)}`);
    };

    const handleUpdateAccessoryStock = (id, delta) => {
      setAccessories((prev) =>
        prev.map((a) => (a.id === id ? { ...a, stock: Math.max(0, a.stock + delta) } : a))
      );
    };

    const handleAddAccessory = (acc) => {
      const qty = Number(acc.stock) || 0;
      const unitBuy = Number(acc.purchasePrice) || 0;
      const totalBuyTL = Math.round(qty * unitBuy * 100) / 100;
      const payAccId = acc.purchasePaymentAccountId || '';
      const cust = customers.find((c) => c.id === acc.purchasedFromId);
      const nowIso = new Date().toISOString();

      setAccessories((prev) => [acc, ...prev]);
      if (acc.devicePlatform && acc.devicePlatform !== 'Evrensel') {
        ensureCatalogItems({
          platform: acc.devicePlatform,
          category: 'telefon',
          brand: acc.deviceBrand,
          model: acc.deviceModel,
        });
      }

      if (totalBuyTL > 0 && payAccId === 'borc' && acc.purchasedFromId) {
        setCustomers((prev) =>
          prev.map((c) =>
            c.id === acc.purchasedFromId
              ? { ...c, debtToCustomerTL: (Number(c.debtToCustomerTL) || 0) + totalBuyTL }
              : c
          )
        );
        setDebtPayments((prev) => [
          {
            id: 'dp-acc-' + Date.now(),
            date: nowIso,
            customerId: acc.purchasedFromId,
            accountId: 'manual_debt',
            amountTL: -totalBuyTL,
            note: `Aksesuar Alımı: ${acc.name} (×${qty} adet)`,
          },
          ...prev,
        ]);
        addLog(
          'Aksesuarlar',
          'Aksesuar Alındı (Cari Borç)',
          `${acc.name} (×${qty} adet) | Kimden: ${cust?.name || '-'} | Toplam: ${formatTRY(totalBuyTL)} (Müşteriye Borç Yazıldı)`,
          { type: 'create' }
        );
        showToast(`${acc.name} eklendi — ${cust?.name || 'Müşteri'} carisine ${formatTRY(totalBuyTL)} borç yazıldı.`);
      } else if (totalBuyTL > 0 && payAccId && payAccId !== 'mevcut_stok' && payAccId !== 'borc') {
        const payAcc = accounts.find((a) => a.id === payAccId);
        setAccounts((prev) =>
          prev.map((a) =>
            a.id === payAccId
              ? {
                  ...a,
                  balance: Math.round((Number(a.balance || 0) - totalBuyTL) * 100) / 100,
                  monthOut: Math.round((Number(a.monthOut || 0) + totalBuyTL) * 100) / 100,
                }
              : a
          )
        );
        setExpenses((prev) => [
          {
            id: 'exp-acc-' + Date.now(),
            date: nowIso,
            expenseType: 'Aksesuar Alımı',
            accountId: payAccId,
            amountTL: totalBuyTL,
            note: `${cust ? `${cust.name} — ` : ''}${acc.name} (×${qty} adet)`,
          },
          ...prev,
        ]);
        addLog(
          'Aksesuarlar',
          'Aksesuar Alındı',
          `${acc.name} (×${qty} adet) | Kimden: ${cust?.name || '-'} | Ödeme: ${payAcc?.name || '-'} (-${formatTRY(totalBuyTL)})`,
          { type: 'create' }
        );
        showToast(`${acc.name} eklendi — ${payAcc?.name || 'Hesap'} bakiyesinden -${formatTRY(totalBuyTL)} düşüldü.`);
      } else {
        addLog(
          'Aksesuarlar',
          'Aksesuar Eklendi',
          `${acc.name} (${qty} adet)${cust ? ` | Kimden: ${cust.name}` : ''}${payAccId === 'mevcut_stok' ? ' | Açılış Stoğu' : ''}`,
          { type: 'create' }
        );
        showToast(`${acc.name} eklendi.`);
      }
    };

    const handleEditAccessory = (id, updatedFields, options = {}) => {
      const oldAcc = accessories.find((a) => a.id === id);
      if (!oldAcc) return;
      const qty = Number(updatedFields.stock) || 0;
      const unitBuy = Number(updatedFields.purchasePrice) || 0;
      const totalBuyTL = Math.round(qty * unitBuy * 100) / 100;
      const payAccId = updatedFields.purchasePaymentAccountId || '';
      const cust = customers.find((c) => c.id === updatedFields.purchasedFromId);
      const nowIso = new Date().toISOString();

      setAccessories((prev) => prev.map((a) => (a.id === id ? { ...a, ...updatedFields } : a)));
      if (updatedFields.devicePlatform && updatedFields.devicePlatform !== 'Evrensel') {
        ensureCatalogItems({
          platform: updatedFields.devicePlatform,
          category: 'telefon',
          brand: updatedFields.deviceBrand,
          model: updatedFields.deviceModel,
        });
      }

      if (options.applyFinance && totalBuyTL > 0) {
        if (payAccId === 'borc' && updatedFields.purchasedFromId) {
          setCustomers((prev) =>
            prev.map((c) =>
              c.id === updatedFields.purchasedFromId
                ? { ...c, debtToCustomerTL: (Number(c.debtToCustomerTL) || 0) + totalBuyTL }
                : c
            )
          );
          setDebtPayments((prev) => [
            {
              id: 'dp-acc-edit-' + Date.now(),
              date: nowIso,
              customerId: updatedFields.purchasedFromId,
              accountId: 'manual_debt',
              amountTL: -totalBuyTL,
              note: `Aksesuar Düzenleme / Alım: ${updatedFields.name} (×${qty} adet)`,
            },
            ...prev,
          ]);
        } else if (payAccId && payAccId !== 'mevcut_stok' && payAccId !== 'borc') {
          setAccounts((prev) =>
            prev.map((a) =>
              a.id === payAccId
                ? {
                    ...a,
                    balance: Math.round((Number(a.balance || 0) - totalBuyTL) * 100) / 100,
                    monthOut: Math.round((Number(a.monthOut || 0) + totalBuyTL) * 100) / 100,
                  }
                : a
            )
          );
          setExpenses((prev) => [
            {
              id: 'exp-acc-edit-' + Date.now(),
              date: nowIso,
              expenseType: 'Aksesuar Alımı',
              accountId: payAccId,
              amountTL: totalBuyTL,
              note: `${cust ? `${cust.name} — ` : ''}${updatedFields.name} (×${qty} adet)`,
            },
            ...prev,
          ]);
        }
      }

      addLog(
        'Aksesuarlar',
        'Aksesuar Güncellendi',
        `${updatedFields.name} (${qty} adet)${cust ? ` | Tedarikçi: ${cust.name}` : ''}${options.applyFinance ? ' | Kasa/Cari yansıtıldı' : ''}`,
        { type: 'update' }
      );
      showToast(`${updatedFields.name} güncellendi.`);
    };

    const handleSoftDeleteAccessory = (accessoryId) => {
      const target = accessories.find((a) => a.id === accessoryId && !a.deletedAt);
      if (!target) return;
      const nowIso = new Date().toISOString();
      setAccessories((prev) => prev.map((a) => (a.id === accessoryId ? { ...a, deletedAt: nowIso } : a)));
      addLog(
        'Aksesuarlar',
        'Aksesuar Silindi (Soft Delete)',
        `${target.name} (${target.deviceBrand} ${target.deviceModel} • Barkod: ${target.barcode || '-'} • Stok: ${target.stock} adet) şifre onayıyla silindi.`,
        { type: 'return' }
      );
      showToast(`${target.name} silindi (geçmiş satış kayıtları korundu).`);
    };

    const handleAddCustomer = (cData) => {
      const created = { id: 'c-' + Date.now(), ...cData };
      setCustomers((prev) => [created, ...prev]);
      addLog('Müşteriler', 'Müşteri Eklendi', `${created.name} (${created.type})`);
      showToast(`${created.name} müşteri listesine eklendi.`);
      return created;
    };

    const handleEditCustomer = (id, cData) => {
      setCustomers((prev) => prev.map((c) => (c.id === id ? { ...c, ...cData } : c)));
      addLog('Müşteriler', 'Müşteri Güncellendi', `${cData.name} (${cData.phone})`);
      showToast(`${cData.name} bilgileri güncellendi.`);
    };

    // Veri Merkezi handlers (Soft Delete + Restore — veri kaybı olmaz)
    const handleAddBrand = ({ name, platform }) => {
      const created = { id: 'b-' + Date.now(), name, platform };
      setCatalog((prev) => ({ ...prev, brands: [...prev.brands, created] }));
      addLog('Veri Merkezi', 'Marka Eklendi', `${name} (${platform})`, { type: 'create' });
      showToast(`${name} markası Veri Merkezine eklendi.`);
    };
    const handleDeleteBrand = (id) => {
      const target = catalog.brands.find((b) => b.id === id);
      if (!target) return;
      const nowIso = new Date().toISOString();
      setCatalog((prev) => {
        const archived = prev.archived || {};
        const removedModels = prev.models.filter((m) => m.brandId === id);
        return {
          ...prev,
          brands: prev.brands.filter((b) => b.id !== id),
          models: prev.models.filter((m) => m.brandId !== id),
          archived: {
            ...archived,
            brands: [{ ...target, deletedAt: nowIso }, ...(archived.brands || [])],
            models: [...removedModels.map((m) => ({ ...m, deletedAt: nowIso })), ...(archived.models || [])],
          },
        };
      });
      addLog('Veri Merkezi', 'Marka Pasife Alındı (Soft Delete)', `${target.name} (${target.platform}) arşive alındı.`, { type: 'return' });
      showToast(`${target.name} pasife alındı (Silinenler arşivinden geri yüklenebilir).`);
    };
    const handleAddModel = ({ name, brandId, platform, category }) => {
      const created = { id: 'm-' + Date.now(), name, brandId, platform, category };
      setCatalog((prev) => ({ ...prev, models: [created, ...prev.models] }));
      addLog('Veri Merkezi', 'Model Eklendi', `${name} (${platform})`, { type: 'create' });
      showToast(`${name} modeli Veri Merkezine eklendi.`);
    };
    const handleDeleteModel = (id) => {
      const target = catalog.models.find((m) => m.id === id);
      if (!target) return;
      const nowIso = new Date().toISOString();
      setCatalog((prev) => {
        const archived = prev.archived || {};
        return {
          ...prev,
          models: prev.models.filter((m) => m.id !== id),
          archived: { ...archived, models: [{ ...target, deletedAt: nowIso }, ...(archived.models || [])] },
        };
      });
      addLog('Veri Merkezi', 'Model Pasife Alındı (Soft Delete)', `${target.name} (${target.platform}) arşive alındı.`, { type: 'return' });
      showToast(`${target.name} pasife alındı.`);
    };
    const handleAddColor = (name) => {
      if (catalog.colors.includes(name)) return;
      setCatalog((prev) => ({ ...prev, colors: [...prev.colors, name] }));
      showToast(`${name} rengi eklendi.`);
    };
    const handleDeleteColor = (name) => {
      const nowIso = new Date().toISOString();
      setCatalog((prev) => {
        const archived = prev.archived || {};
        return {
          ...prev,
          colors: prev.colors.filter((c) => c !== name),
          archived: { ...archived, colors: [{ name, deletedAt: nowIso }, ...(archived.colors || [])] },
        };
      });
      addLog('Veri Merkezi', 'Renk Pasife Alındı (Soft Delete)', `${name} arşive alındı.`, { type: 'return' });
      showToast(`${name} pasife alındı.`);
    };
    const handleAddRam = (name) => {
      if ((catalog.rams || []).includes(name)) return;
      setCatalog((prev) => ({ ...prev, rams: [...(prev.rams || []), name] }));
      showToast(`${name} RAM eklendi.`);
    };
    const handleDeleteRam = (name) => {
      const nowIso = new Date().toISOString();
      setCatalog((prev) => {
        const archived = prev.archived || {};
        return {
          ...prev,
          rams: (prev.rams || []).filter((r) => r !== name),
          archived: { ...archived, rams: [{ name, deletedAt: nowIso }, ...(archived.rams || [])] },
        };
      });
      addLog('Veri Merkezi', 'RAM Pasife Alındı (Soft Delete)', `${name} arşive alındı.`, { type: 'return' });
      showToast(`${name} pasife alındı.`);
    };
    const handleAddStorage = (name) => {
      if (catalog.storages.includes(name)) return;
      setCatalog((prev) => ({ ...prev, storages: [...prev.storages, name] }));
      showToast(`${name} depolama eklendi.`);
    };
    const handleDeleteStorage = (name) => {
      const nowIso = new Date().toISOString();
      setCatalog((prev) => {
        const archived = prev.archived || {};
        return {
          ...prev,
          storages: prev.storages.filter((s) => s !== name),
          archived: { ...archived, storages: [{ name, deletedAt: nowIso }, ...(archived.storages || [])] },
        };
      });
      addLog('Veri Merkezi', 'Depolama Pasife Alındı (Soft Delete)', `${name} arşive alındı.`, { type: 'return' });
      showToast(`${name} pasife alındı.`);
    };
    const handleAddAccessoryCategory = (name) => {
      if ((catalog.accessoryCategories || []).includes(name)) return;
      setCatalog((prev) => ({ ...prev, accessoryCategories: [...(prev.accessoryCategories || []), name] }));
      addLog('Veri Merkezi', 'Aksesuar Kategorisi Eklendi', name, { type: 'create' });
      showToast(`${name} aksesuar kategorisi eklendi.`);
    };
    const handleDeleteAccessoryCategory = (name) => {
      const nowIso = new Date().toISOString();
      setCatalog((prev) => {
        const archived = prev.archived || {};
        return {
          ...prev,
          accessoryCategories: (prev.accessoryCategories || []).filter((c) => c !== name),
          archived: { ...archived, accessoryCategories: [{ name, deletedAt: nowIso }, ...(archived.accessoryCategories || [])] },
        };
      });
      addLog('Veri Merkezi', 'Aksesuar Kategorisi Pasife Alındı (Soft Delete)', `${name} arşive alındı.`, { type: 'return' });
      showToast(`${name} pasife alındı.`);
    };
    const handleAddExpenseType = (name) => {
      if ((catalog.expenseTypes || []).includes(name)) return;
      setCatalog((prev) => ({ ...prev, expenseTypes: [...(prev.expenseTypes || []), name] }));
      addLog('Veri Merkezi', 'Gider Türü Eklendi', name, { type: 'create' });
      showToast(`${name} gider türü Veri Merkezine eklendi.`);
    };
    const handleDeleteExpenseType = (name) => {
      const nowIso = new Date().toISOString();
      setCatalog((prev) => {
        const archived = prev.archived || {};
        return {
          ...prev,
          expenseTypes: (prev.expenseTypes || []).filter((e) => e !== name),
          archived: { ...archived, expenseTypes: [{ name, deletedAt: nowIso }, ...(archived.expenseTypes || [])] },
        };
      });
      addLog('Veri Merkezi', 'Gider Türü Pasife Alındı (Soft Delete)', `${name} arşive alındı.`, { type: 'return' });
      showToast(`${name} pasife alındı.`);
    };

    const handleRestoreCatalogItem = (section, idx) => {
      setCatalog((prev) => {
        const archived = prev.archived || {};
        const list = archived[section] || [];
        const entry = list[idx];
        if (!entry) return prev;
        const nextArchivedList = list.filter((_, i) => i !== idx);
        const nextArchived = { ...archived, [section]: nextArchivedList };

        if (section === 'brands') {
          const { deletedAt, ...brandObj } = entry;
          const exists = prev.brands.some((b) => b.id === brandObj.id);
          return { ...prev, brands: exists ? prev.brands : [...prev.brands, brandObj], archived: nextArchived };
        }
        if (section === 'models') {
          const { deletedAt, ...modelObj } = entry;
          const exists = prev.models.some((m) => m.id === modelObj.id);
          return { ...prev, models: exists ? prev.models : [modelObj, ...prev.models], archived: nextArchived };
        }
        const val = typeof entry === 'string' ? entry : entry.name;
        const currentArr = prev[section] || [];
        return {
          ...prev,
          [section]: currentArr.includes(val) ? currentArr : [...currentArr, val],
          archived: nextArchived,
        };
      });
      addLog('Veri Merkezi', 'Kayıt Geri Yüklendi', `Arşivden (${section}) geri yüklendi.`, { type: 'create' });
      showToast('Kayıt arşivden geri yüklendi.');
    };

    const handleCreateExpense = ({ expenseType, accountId, amountTL, note }) => {
      setAccounts((prev) =>
        prev.map((a) => (a.id === accountId ? { ...a, balance: a.balance - amountTL, monthOut: a.monthOut + amountTL } : a))
      );
      setExpenses((prev) => [
        { id: 'exp-' + Date.now(), date: new Date().toISOString(), expenseType, accountId, amountTL, note },
        ...prev,
      ]);
      const accName = accounts.find((a) => a.id === accountId)?.name || '-';
      addLog('Cari / Giderler', 'Gider Düşüldü', `${expenseType} | ${accName} | -${formatTRY(amountTL)}${note ? ` | ${note}` : ''}`);
      showToast(`Gider kaydedildi: -${formatTRY(amountTL)} (${accName} bakiyesinden düşüldü)`);
    };

    const handleAddBank = (bankName) => {
      if (!bankName || (catalog.banks || []).includes(bankName)) return;
      setCatalog((prev) => ({ ...prev, banks: [...(prev.banks || []), bankName] }));
      addLog('Cari / Kartlar', 'Yeni Banka Eklendi', bankName);
    };

    const handleAddAccount = (acc) => {
      setAccounts((prev) => [...prev, { ...acc, deletedAt: null }]);
      addLog(
        'Cari / Kartlar',
        'Yeni Kart Tanımlandı',
        `${acc.name} (${acc.bankName} • ${acc.type === 'kredi_karti' ? 'Kredi Kartı' : 'Banka Kartı'}) | Varsayılan EFT: ${acc.defaultEftFee || 0} ₺ | Bakiye: ${formatTRY(acc.balance)}`,
        { type: 'create' }
      );
      showToast(`${acc.name} sisteme tanımlandı.`);
    };

    const handleEditAccount = (accountId, updated) => {
      const oldAcc = accounts.find((a) => a.id === accountId);
      setAccounts((prev) => prev.map((a) => (a.id === accountId ? { ...a, ...updated } : a)));
      const changes = [];
      if (oldAcc) {
        if (oldAcc.name !== updated.name) changes.push({ field: 'Kart Adı', from: oldAcc.name, to: updated.name });
        if (oldAcc.bankName !== updated.bankName) changes.push({ field: 'Banka', from: oldAcc.bankName, to: updated.bankName });
        if (oldAcc.type !== updated.type) changes.push({ field: 'Tip', from: oldAcc.type === 'kredi_karti' ? 'Kredi Kartı' : 'Banka / POS', to: updated.type === 'kredi_karti' ? 'Kredi Kartı' : 'Banka / POS' });
        if (oldAcc.cardNumber !== updated.cardNumber) changes.push({ field: 'Kart No', from: oldAcc.cardNumber, to: updated.cardNumber });
        if (Number(oldAcc.balance) !== Number(updated.balance)) changes.push({ field: 'Bakiye', from: formatTRY(oldAcc.balance), to: formatTRY(updated.balance) });
        if (Number(oldAcc.defaultEftFee || 0) !== Number(updated.defaultEftFee || 0)) changes.push({ field: 'Varsayılan EFT', from: `${oldAcc.defaultEftFee || 0} ₺`, to: `${updated.defaultEftFee || 0} ₺` });
      }
      addLog(
        'Cari / Kartlar',
        'Kart Düzenlendi',
        `${updated.name} (${updated.bankName}) kart bilgileri şifre onayıyla güncellendi.`,
        { type: 'update', changes }
      );
      showToast(`${updated.name} güncellendi.`);
    };

    const handleSoftDeleteAccount = (accountId) => {
      const target = accounts.find((a) => a.id === accountId);
      if (!target || target.type === 'merkez_kasa') return;
      const nowIso = new Date().toISOString();
      setAccounts((prev) => prev.map((a) => (a.id === accountId ? { ...a, deletedAt: nowIso } : a)));
      addLog(
        'Cari / Kartlar',
        'Kart Silindi (Soft Delete)',
        `${target.name} (${target.bankName} • ${target.cardNumber}) pasife alındı. Geçmiş kayıtlar korundu (Silinme anı bakiyesi: ${formatTRY(target.balance)}).`,
        { type: 'return' }
      );
      showToast(`${target.name} silindi (geçmiş kayıtlar korundu).`);
    };

    const handleRestoreAccount = (accountId) => {
      const target = accounts.find((a) => a.id === accountId);
      if (!target) return;
      setAccounts((prev) => prev.map((a) => (a.id === accountId ? { ...a, deletedAt: null } : a)));
      addLog(
        'Cari / Kartlar',
        'Kart Geri Yüklendi',
        `${target.name} (${target.bankName}) tekrar aktif edildi.`,
        { type: 'create' }
      );
      showToast(`${target.name} tekrar aktif edildi.`);
    };

    const handleCreateVirman = ({ fromAccountId, toAccountId, amountTL, eftFeeTL = 0, note }) => {
      const amt = Math.round(parseAmount(amountTL) * 100) / 100;
      const fee = Math.round(parseAmount(eftFeeTL) * 100) / 100;
      const totalOut = Math.round((amt + fee) * 100) / 100;
      setAccounts((prev) =>
        prev.map((a) => {
          if (a.id === fromAccountId) {
            return {
              ...a,
              balance: Math.round((Number(a.balance || 0) - totalOut) * 100) / 100,
              monthOut: Math.round((Number(a.monthOut || 0) + totalOut) * 100) / 100,
            };
          }
          if (a.id === toAccountId) {
            return {
              ...a,
              balance: Math.round((Number(a.balance || 0) + amt) * 100) / 100,
              monthIn: Math.round((Number(a.monthIn || 0) + amt) * 100) / 100,
            };
          }
          return a;
        })
      );
      setVirmans((prev) => [
        { id: 'v-' + Date.now(), date: new Date().toISOString(), fromAccountId, toAccountId, amountTL: amt, eftFeeTL: fee, note },
        ...prev,
      ]);
      const fromName = accounts.find((a) => a.id === fromAccountId)?.name || '-';
      const toName = accounts.find((a) => a.id === toAccountId)?.name || '-';
      addLog(
        'Cari / Virman',
        'Virman Yapıldı',
        `${fromName} → ${toName} | ${formatTRY(amt)}${fee > 0 ? ` (+${formatTRY(fee)} EFT • Çıkış: ${formatTRY(totalOut)})` : ''} | ${note}`,
        { type: 'finance' }
      );
      showToast(`Virman tamamlandı: ${formatTRY(amt)}${fee > 0 ? ` (EFT: ${formatTRY(fee)} düşüldü)` : ''}`);
    };

    const handleCreateSale = (payload) => {
      const dev = devices.find((d) => d.id === payload.deviceId);
      const cust = customers.find((c) => c.id === payload.customerId);
      const devNoteLines = Array.isArray(dev?.notes) && dev.notes.length > 0
        ? [...dev.notes]
        : (dev?.note ? String(dev.note).split('\n').map((s) => s.trim()).filter(Boolean) : []);

      // Process gift accessories included with the phone sale (deduct stock + deduct cost from profit/kasa!)
      const giftItems = Array.isArray(payload.giftAccessories) ? payload.giftAccessories.filter((g) => g.accessoryId && Number(g.qty) > 0) : [];
      let totalGiftCostTL = 0;
      const resolvedGifts = giftItems.map((g) => {
        const item = accessories.find((a) => a.id === g.accessoryId);
        const q = Number(g.qty) || 1;
        const unitCost = Number(item?.purchasePrice) || 0;
        totalGiftCostTL += q * unitCost;
        return {
          accessoryId: g.accessoryId,
          name: item?.name || 'Aksesuar',
          category: item?.category || 'Diğer',
          deviceModel: item?.deviceModel || 'Tüm Cihazlar',
          qty: q,
          unitCostTL: unitCost,
          totalCostTL: q * unitCost,
        };
      });

      const saleId = 's-' + Date.now();
      const newSale = {
        id: saleId,
        date: new Date().toISOString(),
        ...payload,
        giftAccessories: resolvedGifts,
        giftCostTL: totalGiftCostTL,
        purchaseCostTL: dev?.purchasePriceTL || 0,
        deviceSnapshot: dev ? {
          batteryHealth: dev.batteryHealth,
          warrantyEnd: dev.warrantyEnd,
          condition: dev.condition,
          notes: devNoteLines,
        } : null,
      };
      setSales((prev) => [newSale, ...prev]);

      // Deduct gift accessories from stock & record them in accessorySales as HEDİYE
      if (resolvedGifts.length > 0) {
        setAccessories((prev) =>
          prev.map((a) => {
            const matched = resolvedGifts.filter((g) => g.accessoryId === a.id);
            if (matched.length === 0) return a;
            const deductQty = matched.reduce((s, x) => s + x.qty, 0);
            return { ...a, stock: Math.max(0, a.stock - deductQty) };
          })
        );
        setAccessorySales((prev) => [
          ...resolvedGifts.map((g, i) => ({
            id: `as-gift-${Date.now()}-${i}`,
            date: new Date().toISOString(),
            accessoryId: g.accessoryId,
            accessoryName: g.name,
            category: g.category,
            deviceModel: g.deviceModel,
            customerId: payload.customerId,
            qty: g.qty,
            unitCostTL: g.unitCostTL,
            unitSaleTL: 0,
            totalSaleTL: 0,
            totalCostTL: g.totalCostTL,
            isGift: true,
            paymentMethod: 'hediye',
            accountId: '',
            linkedSaleId: saleId,
            note: `${dev ? `${dev.brand} ${dev.model}` : 'Cihaz'} satışı yanında HEDİYE`,
          })),
          ...prev,
        ]);
      }

      // Auto-save any custom trade-in brand/model/color/RAM/storage to Veri Merkezi
      (payload.tradeInDevices || []).forEach((t) => {
        ensureCatalogItems({
          platform: t.platform || ((t.model || '').toLowerCase().includes('iphone') ? 'iPhone' : 'Android'),
          category: 'telefon',
          brand: t.brand,
          model: t.model,
          color: t.color,
          ram: t.ram,
          storage: t.storage,
        });
      });

      // Mark sold device + add all validated trade-in devices to stock with full specs
      setDevices((prev) => {
        const updated = prev.map((d) => (d.id === payload.deviceId ? { ...d, status: 'Satıldı' } : d));
        const tradeIns = (payload.tradeInDevices || []).map((t, idx) => ({
          id: 'dev-ti-' + Date.now() + '-' + idx,
          category: 'telefon',
          platform: t.platform || ((t.model || '').toLowerCase().includes('iphone') ? 'iPhone' : 'Android'),
          brand: t.brand || (t.model || '').split(' ')[0] || 'Takas',
          model: t.model || t.label,
          ram: t.ram || '',
          storage: t.storage || '-',
          color: t.color || '-',
          imei: t.imei || String(Date.now()).slice(-15),
          imei2: t.imei2 || '',
          serialNo: t.serialNo || '-',
          stockCode: t.stockCode || String(Date.now()).slice(-4),
          condition: t.condition || 'İkinci El',
          region: t.region || 'Yurt İçi',
          invoiceType: t.invoiceType || '',
          batteryHealth: t.platform === 'iPhone' ? Number(t.batteryHealth) || 90 : null,
          warrantyEnd: t.warrantyEnd || null,
          status: 'Stokta',
          purchasedFromId: payload.customerId,
          purchaseCurrency: 'TL',
          purchaseQty: 1,
          purchaseRate: t.valueTL,
          purchasePriceTL: t.valueTL,
          salePriceTL: Math.round((Number(t.valueTL) || 0) * 1.15),
          purchaseDate: new Date().toISOString(),
          notes: t.note ? [t.note, `Satış takası ile alındı (${cust?.name || ''})`] : [`Satış takası ile alındı (${cust?.name || ''})`],
          note: t.note ? `${t.note} • Satış takası (${cust?.name || ''})` : `Satış takası ile alındı (${cust?.name || ''})`,
        }));
        return [...tradeIns, ...updated];
      });

      // Update Merkez Kasa + all used Bank/POS & Credit Card accounts (NET after bank commission!)
      const cardSums = {};
      let totalCardCommissionTL = 0;
      if (Array.isArray(payload.cardPayments) && payload.cardPayments.length > 0) {
        payload.cardPayments.forEach((cp) => {
          const gross = Number(cp.amountTL) || 0;
          const comm = Math.max(0, Number(cp.commissionTL) || 0);
          const net = Math.max(0, Math.round((gross - comm) * 100) / 100);
          totalCardCommissionTL += comm;
          if (cp.accountId && net > 0) {
            cardSums[cp.accountId] = Math.round(((cardSums[cp.accountId] || 0) + net) * 100) / 100;
          }
        });
      } else if (payload.cardAccountId && payload.cardAmountTL > 0) {
        cardSums[payload.cardAccountId] = payload.cardAmountTL;
      }

      // Gift accessories deduct ONLY from accessory stock & net profit (NOT from Merkez Kasa cash!)
      setAccounts((prev) =>
        prev.map((a) => {
          if (a.type === 'merkez_kasa' && payload.cashAmountTL > 0) {
            return { ...a, balance: a.balance + payload.cashAmountTL, monthIn: a.monthIn + payload.cashAmountTL };
          }
          if (cardSums[a.id]) {
            return { ...a, balance: a.balance + cardSums[a.id], monthIn: a.monthIn + cardSums[a.id] };
          }
          return a;
        })
      );

      addLog(
        'Satışlar',
        'Satış Oluşturuldu',
        `${dev?.brand || ''} ${dev?.model || ''} (#${dev?.stockCode || ''}) → ${cust?.name || ''} | ${payload.methodLabel || getSaleMethodLabel(payload.method)} | ${formatTRY(payload.totalAmountTL)}${totalCardCommissionTL > 0 ? ` | Banka Komisyonu: -${formatTRY(totalCardCommissionTL)}` : ''}${resolvedGifts.length ? ` | HEDİYE: ${resolvedGifts.map((g) => `${g.name} ×${g.qty}`).join(', ')} (Stoktan & net kârdan -${formatTRY(totalGiftCostTL)})` : ''}`,
        { type: 'sale', summary: `Ciro: +${formatTRY(payload.totalAmountTL)} • Net Kâr: +${formatTRY(payload.totalAmountTL - newSale.purchaseCostTL - totalCardCommissionTL)}` }
      );
      showToast(`Satış kaydedildi (${formatTRY(payload.totalAmountTL)})`);
    };

    const handleEditSale = (saleId, payload) => {
      const oldSale = sales.find((s) => s.id === saleId);
      setSales((prev) => prev.map((s) => (s.id === saleId ? { ...s, ...payload } : s)));

      // Reconcile Merkez Kasa & Bank/POS balances when an existing sale is edited
      const changes = [];
      if (oldSale) {
        if (oldSale.totalAmountTL !== payload.totalAmountTL) changes.push({ field: 'Toplam Tutar', from: formatTRY(oldSale.totalAmountTL), to: formatTRY(payload.totalAmountTL) });
        if ((oldSale.methodLabel || getSaleMethodLabel(oldSale.method)) !== (payload.methodLabel || getSaleMethodLabel(payload.method))) {
          changes.push({ field: 'Satış Yöntemi', from: oldSale.methodLabel || getSaleMethodLabel(oldSale.method), to: payload.methodLabel || getSaleMethodLabel(payload.method) });
        }
        if (oldSale.cashAmountTL !== payload.cashAmountTL) changes.push({ field: 'Nakit Tutarı', from: formatTRY(oldSale.cashAmountTL), to: formatTRY(payload.cashAmountTL) });
        if (oldSale.cardAmountTL !== payload.cardAmountTL) changes.push({ field: 'Kart Tutarı', from: formatTRY(oldSale.cardAmountTL), to: formatTRY(payload.cardAmountTL) });

        const oldCash = Number(oldSale.cashAmountTL) || 0;
        const newCash = Number(payload.cashAmountTL) || 0;
        const cashDiff = newCash - oldCash;

        const oldCards = {};
        if (Array.isArray(oldSale.cardPayments) && oldSale.cardPayments.length > 0) {
          oldSale.cardPayments.forEach((cp) => {
            if (cp.accountId) {
              const net = Math.max(0, (Number(cp.amountTL) || 0) - Math.max(0, Number(cp.commissionTL) || 0));
              oldCards[cp.accountId] = Math.round(((oldCards[cp.accountId] || 0) + net) * 100) / 100;
            }
          });
        } else if (oldSale.cardAccountId && oldSale.cardAmountTL > 0) {
          oldCards[oldSale.cardAccountId] = Number(oldSale.cardAmountTL) || 0;
        }

        const newCards = {};
        if (Array.isArray(payload.cardPayments) && payload.cardPayments.length > 0) {
          payload.cardPayments.forEach((cp) => {
            if (cp.accountId) {
              const net = Math.max(0, (Number(cp.amountTL) || 0) - Math.max(0, Number(cp.commissionTL) || 0));
              newCards[cp.accountId] = Math.round(((newCards[cp.accountId] || 0) + net) * 100) / 100;
            }
          });
        } else if (payload.cardAccountId && payload.cardAmountTL > 0) {
          newCards[payload.cardAccountId] = Number(payload.cardAmountTL) || 0;
        }

        setAccounts((prev) =>
          prev.map((a) => {
            if (a.type === 'merkez_kasa' && cashDiff !== 0) {
              return { ...a, balance: a.balance + cashDiff, monthIn: Math.max(0, a.monthIn + cashDiff) };
            }
            const cDiff = (newCards[a.id] || 0) - (oldCards[a.id] || 0);
            if (cDiff !== 0) {
              return { ...a, balance: a.balance + cDiff, monthIn: Math.max(0, a.monthIn + cDiff) };
            }
            return a;
          })
        );
      }

      addLog(
        'Satışlar',
        'Satış Düzenlendi',
        `Satış #${saleId} güncellendi — kasa ve banka/POS bakiyeleri otomatik dengelendi.`,
        { type: 'update', changes }
      );
      showToast('Satış kaydı ve kasa/kart bakiyeleri güncellendi.');
    };

    const handleAddReturn = (ret) => {
      setReturns((prev) => [ret, ...prev]);

      // 1. Update returned device's current state + mark exchange device as Satıldı (if Cihaz Değişimi)
      setDevices((prev) =>
        prev.map((d) => {
          if (d.id === ret.deviceId) {
            const snap = ret.deviceSnapshot || {};
            const existingHistory = Array.isArray(d.purchaseHistory) && d.purchaseHistory.length > 0
              ? d.purchaseHistory
              : [{
                  id: 'ph-init-' + d.id,
                  date: d.purchaseDate,
                  fromCustomerId: d.purchasedFromId,
                  region: d.region,
                  invoiceType: d.invoiceType,
                  currency: d.purchaseCurrency,
                  qty: d.purchaseQty,
                  rate: d.purchaseRate,
                  amountTL: d.purchasePriceTL,
                  batteryHealth: d.batteryHealth,
                  warrantyEnd: d.warrantyEnd,
                  condition: d.condition,
                  notes: Array.isArray(d.notes) && d.notes.length > 0 ? d.notes : (d.note ? String(d.note).split('\n').filter(Boolean) : []),
                  note: d.note,
                }];
            const newCostTL = Number(ret.amountTL) > 0 ? Number(ret.amountTL) : d.purchasePriceTL;
            return {
              ...d,
              status: ret.stockAction,
              purchaseHistory: existingHistory,
              purchasedFromId: ret.customerId || d.purchasedFromId,
              purchaseCurrency: ret.currency || 'TL',
              purchaseQty: Number(ret.qty) || 1,
              purchaseRate: Number(ret.rate) || newCostTL,
              purchasePriceTL: newCostTL,
              purchaseDate: ret.date || new Date().toISOString(),
              batteryHealth: d.platform === 'iPhone' && snap.batteryHealth != null ? Number(snap.batteryHealth) : d.batteryHealth,
              warrantyEnd: d.platform === 'iPhone' && snap.warrantyEnd !== undefined ? snap.warrantyEnd : d.warrantyEnd,
              condition: snap.condition || d.condition,
              notes: Array.isArray(snap.notes) ? snap.notes : [],
              note: Array.isArray(snap.notes) ? snap.notes.join('\n') : '',
            };
          }
          if (ret.exchange && ret.exchange.newDeviceId && d.id === ret.exchange.newDeviceId) {
            return { ...d, status: 'Satıldı' };
          }
          if (ret.settlement && Array.isArray(ret.settlement.exchangeDevices)) {
            if (ret.settlement.exchangeDevices.some((ex) => ex.deviceId === d.id)) {
              return { ...d, status: 'Satıldı' };
            }
          }
          return d;
        })
      );

      // 2. Account / Card balance effects (supports both new multi-part settlement & legacy single returnMethod)
      if (ret.settlement) {
        const s = ret.settlement;
        const cashOut = (s.cashItems || []).reduce((sum, x) => sum + (Number(x.totalTL) || 0), 0);
        const cardOutMap = {};
        (s.cardItems || []).forEach((c) => {
          if (c.accountId && Number(c.amountTL) > 0) {
            cardOutMap[c.accountId] = (cardOutMap[c.accountId] || 0) + Number(c.amountTL);
          }
        });

        let diffCashIn = 0;
        const diffCardInMap = {};
        (s.incomingDiffItems || []).forEach((inc) => {
          const amt = Number(inc.amountTL) || 0;
          if (amt <= 0) return;
          if (inc.method === 'kart' && inc.accountId) {
            diffCardInMap[inc.accountId] = (diffCardInMap[inc.accountId] || 0) + amt;
          } else {
            diffCashIn += amt;
          }
        });

        setAccounts((prev) =>
          prev.map((a) => {
            let bal = Number(a.balance) || 0;
            let mIn = Number(a.monthIn) || 0;
            let mOut = Number(a.monthOut) || 0;
            if (a.type === 'merkez_kasa') {
              if (cashOut > 0) { bal -= cashOut; mOut += cashOut; }
              if (diffCashIn > 0) { bal += diffCashIn; mIn += diffCashIn; }
            }
            if (cardOutMap[a.id]) { bal -= cardOutMap[a.id]; mOut += cardOutMap[a.id]; }
            if (diffCardInMap[a.id]) { bal += diffCardInMap[a.id]; mIn += diffCardInMap[a.id]; }
            return { ...a, balance: Math.round(bal * 100) / 100, monthIn: Math.round(mIn * 100) / 100, monthOut: Math.round(mOut * 100) / 100 };
          })
        );

        const cariDebt = Number(s.cariDebtTL) || 0;
        if (cariDebt > 0) {
          setCustomers((prev) =>
            prev.map((c) =>
              c.id === ret.customerId
                ? { ...c, debtToCustomerTL: (Number(c.debtToCustomerTL) || 0) + cariDebt }
                : c
            )
          );
        }
      } else {
        if (ret.returnMethod === 'Nakit İade (Merkez Kasa)' && ret.amountTL > 0) {
          setAccounts((prev) =>
            prev.map((a) => (a.type === 'merkez_kasa' ? { ...a, balance: a.balance - ret.amountTL, monthOut: a.monthOut + ret.amountTL } : a))
          );
        } else if (ret.returnMethod === 'Banka / Kart İadesi' && ret.refundAccountId && ret.amountTL > 0) {
          setAccounts((prev) =>
            prev.map((a) => (a.id === ret.refundAccountId ? { ...a, balance: a.balance - ret.amountTL, monthOut: a.monthOut + ret.amountTL } : a))
          );
        } else if (ret.returnMethod === 'Cihaz Değişimi' && ret.exchange && ret.exchange.diffAmountTL !== 0) {
          const diff = Number(ret.exchange.diffAmountTL) || 0;
          const absDiff = Math.abs(diff);
          setAccounts((prev) =>
            prev.map((a) => {
              const isTarget =
                (ret.exchange.diffPaymentMethod === 'nakit' && a.type === 'merkez_kasa') ||
                (ret.exchange.diffPaymentMethod === 'kart' && a.id === ret.exchange.diffAccountId);
              if (!isTarget) return a;
              if (diff > 0) return { ...a, balance: a.balance + absDiff, monthIn: a.monthIn + absDiff };
              return { ...a, balance: a.balance - absDiff, monthOut: a.monthOut + absDiff };
            })
          );
        }

        if (ret.returnMethod === 'Cariye Alacak Kaydı' && ret.amountTL > 0) {
          setCustomers((prev) =>
            prev.map((c) =>
              c.id === ret.customerId
                ? { ...c, debtToCustomerTL: (Number(c.debtToCustomerTL) || 0) + Number(ret.amountTL) }
                : c
            )
          );
        }
      }

      const dev = devices.find((d) => d.id === ret.deviceId);
      const cust = customers.find((c) => c.id === ret.customerId);
      const snapInfo = ret.deviceSnapshot?.batteryHealth ? ` | Pil: %${ret.deviceSnapshot.batteryHealth}` : '';
      const extraInfo =
        ret.returnMethod === 'Cariye Alacak Kaydı'
          ? ` | ${cust?.name || 'Müşteri'} için borç yazıldı`
          : ret.returnMethod === 'Cihaz Değişimi' && ret.exchange
          ? ` | ${ret.exchange.summary}`
          : '';
      addLog('Cihaz Geri Alım', 'Cihaz Geri Alındı', `${dev?.brand || ''} ${dev?.model || ''} | ${ret.returnMethod} | ${formatTRY(ret.amountTL)}${snapInfo}${extraInfo}`);
      showToast('Cihaz geri alım işlemi kaydedildi.');
    };

    const handleReturnToStock = (deviceId) => {
      setDevices((prev) => prev.map((d) => (d.id === deviceId ? { ...d, status: 'Stokta' } : d)));
      const dev = devices.find((d) => d.id === deviceId);
      addLog('Cihaz Geri Alım', 'Tekrar Stoğa Alındı', `${dev?.brand || ''} ${dev?.model || ''} (#${dev?.stockCode || ''}) tekrar satış stoğuna alındı.`);
      showToast(`${dev?.brand || ''} ${dev?.model || ''} tekrar stoğa alındı.`);
    };

    const handleExportBackup = () => {
      const data = { catalog, customers, accounts, devices, accessories, sales, returns, virmans, expenses, accessorySales, debtPayments, logs, exportedAt: new Date().toISOString() };
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'mavi-iletisim-panel-yedek.json';
      a.click();
      URL.revokeObjectURL(url);
      showToast('JSON yedeği indirildi.');
    };

    // Import EITHER our new panel JSON backup OR the old system backup (mavi-iletisim-yedek-*.json)
    const handleImportBackup = (rawJson) => {
      try {
        // Case 1: New Panel Format
        if (Array.isArray(rawJson.devices) && Array.isArray(rawJson.customers)) {
          if (rawJson.catalog) setCatalog(rawJson.catalog);
          setCustomers(rawJson.customers);
          if (Array.isArray(rawJson.accounts) && rawJson.accounts.length > 0) setAccounts(rawJson.accounts);
          setDevices(rawJson.devices);
          if (Array.isArray(rawJson.accessories)) setAccessories(rawJson.accessories);
          if (Array.isArray(rawJson.sales)) setSales(rawJson.sales);
          if (Array.isArray(rawJson.returns)) setReturns(rawJson.returns);
          if (Array.isArray(rawJson.virmans)) setVirmans(rawJson.virmans);
          if (Array.isArray(rawJson.expenses)) setExpenses(rawJson.expenses);
          if (Array.isArray(rawJson.accessorySales)) setAccessorySales(rawJson.accessorySales);
          if (Array.isArray(rawJson.debtPayments)) setDebtPayments(rawJson.debtPayments);
          if (Array.isArray(rawJson.logs)) setLogs(rawJson.logs);
          showToast(`Panel yedeği yüklendi: ${rawJson.devices.length} cihaz, ${rawJson.sales?.length || 0} satış.`);
          return { ok: true, message: `${rawJson.devices.length} cihaz, ${rawJson.customers.length} müşteri, ${rawJson.sales?.length || 0} satış aktarıldı.` };
        }

        // Case 2: Old Mavi İletişim Backup Format (telefonlar, musteriler, satislar, islem_gecmisi)
        if (Array.isArray(rawJson.telefonlar) || Array.isArray(rawJson.musteriler) || Array.isArray(rawJson.satislar)) {
          const importedCustomers = [];
          const custNameToId = new Map();

          (rawJson.musteriler || [])
            .filter((m) => !m.deleted_at)
            .forEach((m) => {
              const name = (m.ad_soyad || m.name || m.full_name || 'İsimsiz Müşteri').trim();
              const phone = Utils.formatPhoneTR(m.telefon || m.phone || '') || '-';
              const rec = {
                id: m.id,
                name,
                phone,
                tcNo: normalizeTcNo(m.tc_no || m.tc || m.tckn || ''),
                type: 'Bireysel',
                note: (m.not || m.note || '').trim(),
              };
              importedCustomers.push(rec);
              custNameToId.set(name.toUpperCase(), rec.id);
            });

          const ensureCustomerByName = (rawName, defaultType = 'Esnaf / Toptancı') => {
            const clean = String(rawName || '').trim();
            if (!clean) return '';
            const key = clean.toUpperCase();
            if (custNameToId.has(key)) return custNameToId.get(key);
            const id = 'c-imp-' + importedCustomers.length + '-' + Math.random().toString(36).slice(2, 6);
            importedCustomers.push({ id, name: clean, phone: '-', type: defaultType, note: 'Eski yedekten aktarıldı' });
            custNameToId.set(key, id);
            return id;
          };

          // Build Veri Merkezi catalog dynamically from imported devices
          const brandMap = new Map(); // key: platform|brand -> id
          const importedBrands = [];
          const modelSet = new Set();
          const importedModels = [];
          const colorSet = new Set();
          const storageSet = new Set();

          const ensureBrand = (brandName, platform) => {
            const b = String(brandName || '').trim();
            if (!b) return null;
            const key = `${platform}|${b.toLowerCase()}`;
            if (brandMap.has(key)) return brandMap.get(key);
            const id = 'b-imp-' + importedBrands.length;
            importedBrands.push({ id, name: b, platform });
            brandMap.set(key, id);
            return id;
          };

          const importedDevices = (rawJson.telefonlar || [])
            .filter((t) => !t.deleted_at)
            .map((t) => {
              const rawType = String(t.cihaz_tipi || t.device_type || '').toLowerCase();
              const rawBrand = String(t.marka || t.brand || '').trim() || (rawType.includes('iphone') ? 'Apple' : 'Diğer');
              const platform = rawType.includes('iphone') || rawBrand.toLowerCase() === 'apple' ? 'iPhone' : 'Android';
              const model = String(t.model || t.ozel_model || t.model_name || t.custom_model || '-').trim();
              const color = String(t.renk || t.ozel_renk || t.color || '-').trim();
              const storage = String(t.hafiza || t.ozel_hafiza || t.storage || '-').trim();
              const purchaseTL = Number(t.alis_fiyati || t.purchase_price || 0);
              const saleTL = Number(t.satis_fiyati || t.sale_price || 0);
              const rawStatus = String(t.stok_durumu || t.stock_status || 'Stokta').trim();
              const status = rawStatus === 'Satıldı' ? 'Satıldı' : rawStatus === 'İade' ? 'İade' : rawStatus === 'Rezerve' ? 'Rezerve' : 'Stokta';
              const condition = String(t.cihaz_durumu || t.device_condition || 'İkinci El').trim();
              const noteStr = String(t.not || t.note || '').trim();
              const noteLines = noteStr ? noteStr.split('\n').map((s) => s.trim()).filter(Boolean) : [];
              const supplierName = t.tedarikci || t.supplier || '';
              const purchasedFromId = t.supplier_id || ensureCustomerByName(supplierName, 'Esnaf / Toptancı');

              const brandId = ensureBrand(rawBrand, platform);
              if (brandId && model && model !== '-') {
                const mKey = `${brandId}|${model.toLowerCase()}`;
                if (!modelSet.has(mKey)) {
                  modelSet.add(mKey);
                  importedModels.push({ id: 'm-imp-' + importedModels.length, brandId, platform, category: 'telefon', name: model });
                }
              }
              if (color && color !== '-') colorSet.add(color);
              if (storage && storage !== '-') storageSet.add(storage);

              return {
                id: t.id,
                category: 'telefon',
                platform,
                brand: rawBrand,
                model,
                ram: '',
                storage,
                color,
                imei: String(t.imei || '-').trim(),
                imei2: String(t.imei2 || t.imei_2 || '').trim(),
                serialNo: String(t.seri_no || t.serial_no || '-').trim(),
                stockCode: String(t.stok_kodu || t.stock_code || String(t.imei || '').slice(-4) || '-').trim(),
                condition,
                region: 'Yurt İçi',
                invoiceType: supplierName ? 'AF' : 'MF',
                batteryHealth: null,
                warrantyEnd: null,
                status,
                purchasedFromId,
                purchasePaymentAccountId: 'acc-merkez',
                purchaseCurrency: 'TL',
                purchaseQty: 1,
                purchaseRate: purchaseTL,
                purchasePriceTL: purchaseTL,
                salePriceTL: saleTL,
                purchaseDate: t.purchase_datetime || t.created_at || new Date().toISOString(),
                notes: noteLines,
                note: noteStr,
              };
            });

          // Reconstruct tablets from satislar where product_type === 'tablet' (old backup didn't include a separate tabletler table)
          const existingDeviceIds = new Set(importedDevices.map((d) => d.id));
          let importedTabletCount = 0;
          (rawJson.satislar || [])
            .filter((s) => !s.deleted_at && String(s.product_type || '').toLowerCase() === 'tablet')
            .forEach((s, idx) => {
              const tabId = s.product_id || `tab-imp-${idx}`;
              if (existingDeviceIds.has(tabId)) return;
              existingDeviceIds.add(tabId);
              const fullName = String(s.product_name || 'Tablet').trim();
              const parts = fullName.split(/\s+/);
              const rawBrand = parts[0] || 'Diğer';
              const modelName = parts.slice(1).join(' ') || fullName;
              const isApple = fullName.toLowerCase().includes('ipad') || rawBrand.toLowerCase() === 'apple';
              const platform = isApple ? 'iPhone' : 'Android';
              const brandId = ensureBrand(rawBrand, platform);
              if (brandId && modelName) {
                const mKey = `${brandId}|tablet|${modelName.toLowerCase()}`;
                if (!modelSet.has(mKey)) {
                  modelSet.add(mKey);
                  importedModels.push({ id: 'm-imp-' + importedModels.length, brandId, platform, category: 'tablet', name: modelName });
                }
              }
              const purchaseTL = Number(s.purchase_price || s.alis_fiyati || 0);
              const saleTL = Number(s.total_sale_price || s.satis_fiyati || s.sale_price || s.unit_sale_price || 0);
              importedDevices.push({
                id: tabId,
                category: 'tablet',
                platform,
                brand: rawBrand,
                model: modelName,
                ram: '',
                storage: '-',
                color: '-',
                imei: '',
                imei2: '',
                serialNo: String(s.product_code || '-'),
                stockCode: String(s.product_code || `T${idx + 1}`),
                condition: 'İkinci El',
                region: 'Yurt İçi',
                invoiceType: 'AF',
                batteryHealth: null,
                warrantyEnd: null,
                status: s.returned_at ? 'İade' : 'Satıldı',
                purchasedFromId: '',
                purchasePaymentAccountId: 'acc-merkez',
                purchaseCurrency: 'TL',
                purchaseQty: 1,
                purchaseRate: purchaseTL,
                purchasePriceTL: purchaseTL,
                salePriceTL: saleTL,
                purchaseDate: s.satis_tarihi || s.sale_date || s.created_at || new Date().toISOString(),
                notes: [],
                note: 'Eski satış yedeğinden aktarılan tablet',
              });
              importedTabletCount += 1;
            });

          const importedSales = (rawJson.satislar || [])
            .filter((s) => !s.deleted_at)
            .map((s) => {
              const totalTL = Number(s.total_sale_price || s.satis_fiyati || s.sale_price || s.unit_sale_price || 0);
              const costTL = Number(s.purchase_price || s.alis_fiyati || 0);
              const payRaw = String(s.odeme_tipi || s.payment_type || 'Nakit').toLowerCase();
              const isCard = payRaw.includes('kart') || payRaw.includes('pos') || payRaw.includes('havale') || payRaw.includes('eft');
              const custId = s.customer_id || ensureCustomerByName(s.customer_name || 'Kayıtsız Eski Müşteri', 'Bireysel');
              return {
                id: s.id,
                date: s.satis_tarihi || s.sale_date || s.created_at || new Date().toISOString(),
                customerId: custId,
                deviceId: s.phone_id || s.product_id || '',
                method: isCard ? 'kart' : 'nakit',
                methodLabel: s.odeme_tipi || s.payment_type || 'Nakit',
                totalAmountTL: totalTL,
                cashAmountTL: isCard ? 0 : totalTL,
                cashCurrency: 'TL',
                cashQty: 1,
                cashRate: isCard ? 0 : totalTL,
                cardAmountTL: isCard ? totalTL : 0,
                cardAccountId: '',
                tradeInDevices: [],
                purchaseCostTL: costTL,
                note: [s.product_name, s.product_code ? `(${s.product_code})` : '', s.not || s.note || s.notes || ''].filter(Boolean).join(' ').trim(),
              };
            });

          const importedLogs = (rawJson.islem_gecmisi || [])
            .slice(0, 200)
            .map((l) => ({
              id: l.id || 'log-imp-' + Math.random().toString(36).slice(2, 7),
              date: l.tarih_saat || new Date().toISOString(),
              user: l.kullanici_adi || 'mavi.iletisim',
              module: l.tablo_adi || 'Sistem',
              action: l.islem_tipi || 'İşlem',
              type: 'info',
              detail: l.kayit_id ? `Kayıt ID: ${l.kayit_id}` : 'Eski sistem işlem kaydı',
            }));

          setCatalog((prev) => ({
            ...prev,
            brands: importedBrands.length ? importedBrands : prev.brands,
            models: importedModels.length ? importedModels : prev.models,
            colors: Array.from(colorSet).length ? Array.from(colorSet) : prev.colors,
            storages: Array.from(storageSet).length ? Array.from(storageSet) : prev.storages,
            rams: prev.rams.length ? prev.rams : ['4 GB', '6 GB', '8 GB', '12 GB', '16 GB'],
            accessoryCategories: prev.accessoryCategories.length ? prev.accessoryCategories : ['Kılıf', 'Ekran Koruyucu', 'Şarj Aleti', 'Kulaklık'],
            expenseTypes: prev.expenseTypes.length ? prev.expenseTypes : ['Dükkan Kirası', 'Elektrik / Su / İnternet', 'Kargo'],
          }));
          setCustomers(importedCustomers);
          setDevices(importedDevices);
          setSales(importedSales);
          setLogs(importedLogs);

          const phoneCount = importedDevices.length - importedTabletCount;
          const summaryMsg = `${phoneCount} telefon, ${importedTabletCount} tablet, ${importedCustomers.length} müşteri, ${importedSales.length} satış, ${importedBrands.length} marka, ${importedModels.length} model başarıyla locale aktarıldı!`;
          showToast(summaryMsg);
          return { ok: true, message: summaryMsg };
        }

        return { ok: false, message: 'Tanınmayan JSON formatı. Eski yedek veya panel yedeği seçin.' };
      } catch (err) {
        return { ok: false, message: 'JSON okuma hatası: ' + err.message };
      }
    };

    const activeAccounts = accounts.filter((a) => !a.deletedAt);
    const activeDevices = devices.filter((d) => !d.deletedAt);
    const activeAccessories = accessories.filter((a) => !a.deletedAt);

    const counts = {
      phones: activeDevices.filter((d) => d.category === 'telefon' && d.status === 'Stokta').length,
      tablets: activeDevices.filter((d) => d.category === 'tablet' && d.status === 'Stokta').length,
      accessories: activeAccessories.length,
      sales: sales.length + accessorySales.filter((a) => !a.isGift).length,
      returns: returns.length,
      customers: customers.length,
      cari: activeAccounts.length,
    };

    return (
      <Layout
        activePage={activePage}
        onNavigate={(id) => navigateWithFilter(id, {})}
        counts={counts}
        authUser={window.__AUTH_USER__ || null}
        onLogout={apiMode === 'mysql' ? handleLogout : null}
        onQuickDevice={() => {
          setQuickSaleTrigger(0);
          setQuickAccSaleTrigger(0);
          setActivePage('phones');
          setQuickDeviceTrigger((n) => n + 1);
        }}
        onQuickSale={() => {
          setQuickDeviceTrigger(0);
          setQuickAccSaleTrigger(0);
          setActivePage('sales');
          setQuickSaleTrigger((n) => n + 1);
        }}
        onQuickAccessorySale={() => {
          setQuickDeviceTrigger(0);
          setQuickSaleTrigger(0);
          setActivePage('accessories');
          setQuickAccSaleTrigger((n) => n + 1);
        }}
      >
        {toast && (
          <div className="fixed top-4 right-4 z-50 bg-brand-900 text-white text-xs sm:text-sm font-semibold px-4 py-3 rounded-xl shadow-xl border border-brand-700">
            {toast}
          </div>
        )}

        {apiMode !== 'offline' && (
          <div className="fixed bottom-20 lg:bottom-3 right-3 z-40 pointer-events-none">
            <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold shadow-sm border ${
              syncStatus === 'error'
                ? 'bg-rose-50 text-rose-700 border-rose-200'
                : syncStatus === 'saving' || apiMode === 'loading'
                ? 'bg-amber-50 text-amber-800 border-amber-200'
                : 'bg-emerald-50 text-emerald-700 border-emerald-200'
            }`}>
              <span className={`w-1.5 h-1.5 rounded-full ${
                syncStatus === 'error' ? 'bg-rose-500' : syncStatus === 'saving' || apiMode === 'loading' ? 'bg-amber-500 animate-pulse' : 'bg-emerald-500'
              }`} />
              {apiMode === 'loading'
                ? 'MySQL Yükleniyor...'
                : syncStatus === 'saving'
                ? 'MySQL Kaydediliyor...'
                : syncStatus === 'error'
                ? 'MySQL Bağlantı Hatası'
                : 'MySQL Bağlı'}
            </span>
          </div>
        )}

        <ConfirmModal
          open={!!confirmState}
          title={confirmState?.title}
          message={confirmState?.message}
          details={confirmState?.details}
          confirmText={confirmState?.confirmText}
          cancelText={confirmState?.cancelText}
          tone={confirmState?.tone}
          onConfirm={() => resolveConfirm(true)}
          onCancel={() => resolveConfirm(false)}
        />

        <BarcodeScannerModal
          open={!!scanState}
          title={scanState?.title}
          hint={scanState?.hint}
          onDetected={(code) => resolveScan(code)}
          onClose={() => resolveScan(null)}
        />

        {apiMode === 'loading' ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-10 shadow-xs flex flex-col items-center justify-center gap-3 text-center">
            <div className="w-8 h-8 border-4 border-brand-200 border-t-brand-600 rounded-full animate-spin" />
            <div className="text-sm font-bold text-slate-800">MySQL verileri yükleniyor...</div>
            <div className="text-xs text-slate-500">Lütfen bekleyin, panel hazırlanıyor.</div>
          </div>
        ) : (
        <>
        {activePage === 'dashboard' && (
          <Dashboard
            devices={activeDevices}
            accessories={activeAccessories}
            accessorySales={accessorySales}
            sales={sales}
            returns={returns}
            accounts={activeAccounts}
            customers={customers}
            onNavigateWithFilter={navigateWithFilter}
          />
        )}

        {activePage === 'phones' && (
          <DevicesPage
            category="telefon"
            devices={activeDevices.filter((d) => d.category === 'telefon')}
            allDevices={activeDevices}
            customers={customers}
            sales={sales}
            returns={returns}
            accounts={accounts}
            catalog={catalog}
            initialFilter={pageFilter}
            onAddDevice={handleAddDevice}
            onEditDevice={handleEditDevice}
            onDeleteDevice={handleSoftDeleteDevice}
            securityPin={securityPin}
            onQuickAddCustomer={handleAddCustomer}
            onGoToDataCenter={() => navigateWithFilter('datacenter', {})}
            openAddTrigger={quickDeviceTrigger}
            onConsumeTrigger={() => setQuickDeviceTrigger(0)}
          />
        )}

        {activePage === 'tablets' && (
          <DevicesPage
            category="tablet"
            devices={activeDevices.filter((d) => d.category === 'tablet')}
            allDevices={activeDevices}
            customers={customers}
            sales={sales}
            returns={returns}
            accounts={accounts}
            catalog={catalog}
            initialFilter={pageFilter}
            onAddDevice={handleAddDevice}
            onEditDevice={handleEditDevice}
            onDeleteDevice={handleSoftDeleteDevice}
            securityPin={securityPin}
            onQuickAddCustomer={handleAddCustomer}
            onGoToDataCenter={() => navigateWithFilter('datacenter', {})}
            openAddTrigger={0}
          />
        )}

        {activePage === 'accessories' && (
          <AccessoriesPage
            accessories={activeAccessories}
            accessorySales={accessorySales}
            customers={customers}
            accounts={accounts}
            catalog={catalog}
            initialFilter={pageFilter}
            onUpdateStock={handleUpdateAccessoryStock}
            onAddAccessory={handleAddAccessory}
            onEditAccessory={handleEditAccessory}
            onDeleteAccessory={handleSoftDeleteAccessory}
            securityPin={securityPin}
            onSellAccessory={handleSellAccessory}
            openSellTrigger={quickAccSaleTrigger}
            onConsumeTrigger={() => setQuickAccSaleTrigger(0)}
          />
        )}

        {activePage === 'sales' && (
          <SalesPage
            sales={sales}
            accessorySales={accessorySales}
            devices={activeDevices}
            accessories={activeAccessories}
            returns={returns}
            customers={customers}
            accounts={accounts}
            catalog={catalog}
            initialFilter={pageFilter}
            openNewTrigger={quickSaleTrigger}
            onConsumeTrigger={() => setQuickSaleTrigger(0)}
            onCreateSale={handleCreateSale}
            onEditSale={handleEditSale}
            onQuickAddCustomer={handleAddCustomer}
          />
        )}

        {activePage === 'returns' && (
          <ReturnsPage
            returns={returns}
            devices={activeDevices}
            sales={sales}
            customers={customers}
            accounts={accounts}
            onAddReturn={handleAddReturn}
            onReturnToStock={handleReturnToStock}
          />
        )}

        {activePage === 'customers' && (
          <CustomersPage
            customers={customers}
            devices={activeDevices}
            accessories={accessories}
            sales={sales}
            returns={returns}
            debtPayments={debtPayments}
            accounts={accounts}
            onAddCustomer={handleAddCustomer}
            onEditCustomer={handleEditCustomer}
            onPayCustomerDebt={handlePayCustomerDebt}
            onAddCustomerDebt={handleAddCustomerDebt}
          />
        )}

        {activePage === 'cari' && (
          <CariPage
            customers={customers}
            accounts={accounts}
            virmans={virmans}
            expenses={expenses}
            returns={returns}
            accessories={accessories}
            accessorySales={accessorySales}
            debtPayments={debtPayments}
            catalog={catalog}
            devices={activeDevices}
            sales={sales}
            initialFilter={pageFilter}
            onAddCustomer={handleAddCustomer}
            onAddAccount={handleAddAccount}
            onEditAccount={handleEditAccount}
            onSoftDeleteAccount={handleSoftDeleteAccount}
            onRestoreAccount={handleRestoreAccount}
            onAddBank={handleAddBank}
            onCreateVirman={handleCreateVirman}
            onCreateExpense={handleCreateExpense}
            onAddCustomerDebt={handleAddCustomerDebt}
            onPayCustomerDebt={handlePayCustomerDebt}
            onGoToDataCenter={() => navigateWithFilter('datacenter', {})}
            securityPin={securityPin}
          />
        )}

        {activePage === 'reports' && (
          <ReportsPage
            sales={sales}
            devices={devices}
            accounts={accounts}
            expenses={expenses}
            virmans={virmans}
            returns={returns}
            accessorySales={accessorySales}
            initialFilter={pageFilter}
          />
        )}

        {activePage === 'datacenter' && (
          <DataCenterPage
            catalog={catalog}
            onAddBrand={handleAddBrand}
            onDeleteBrand={handleDeleteBrand}
            onAddModel={handleAddModel}
            onDeleteModel={handleDeleteModel}
            onAddColor={handleAddColor}
            onDeleteColor={handleDeleteColor}
            onAddRam={handleAddRam}
            onDeleteRam={handleDeleteRam}
            onAddStorage={handleAddStorage}
            onDeleteStorage={handleDeleteStorage}
            onAddAccessoryCategory={handleAddAccessoryCategory}
            onDeleteAccessoryCategory={handleDeleteAccessoryCategory}
            onAddExpenseType={handleAddExpenseType}
            onDeleteExpenseType={handleDeleteExpenseType}
            onRestoreCatalogItem={handleRestoreCatalogItem}
          />
        )}

        {activePage === 'settings' && (
          <SettingsPage
            onExportBackup={handleExportBackup}
            onImportBackup={handleImportBackup}
            onResetAllData={handleResetAllData}
            securityPin={securityPin}
            onChangeSecurityPin={(newPin) => {
              setSecurityPin(newPin);
              addLog('Ayarlar', 'İşlem Şifresi Değiştirildi', 'Kart düzenleme/silme güvenlik şifresi güncellendi.', { type: 'update' });
              showToast('Güvenlik şifresi güncellendi.');
            }}
            backupEmail={backupEmail}
            onChangeBackupEmail={(newMail) => {
              setBackupEmail(newMail);
              addLog('Ayarlar', 'Günlük Yedek Maili Güncellendi', `Saat 20:00 otomatik yedek adresi: ${newMail || '(Temizlendi)'}`, { type: 'update' });
              showToast('Günlük yedek e-posta adresi kaydedildi.');
            }}
          />
        )}

        {activePage === 'logs' && (
          <LogsPage logs={logs} />
        )}
        </>
        )}
      </Layout>
    );
  }

  const root = ReactDOM.createRoot(document.getElementById('root'));
  root.render(<App />);
})();
