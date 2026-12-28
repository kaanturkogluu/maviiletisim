(function () {
  const { useState, useEffect } = React;
  const { MockData, Components, Pages, Utils } = window.App;
  const { Layout } = Components;
  const { Dashboard, DevicesPage, AccessoriesPage, SalesPage, ReturnsPage, CustomersPage, CariPage, DataCenterPage, ReportsPage, SettingsPage, LogsPage } = Pages;
  const { formatTRY, getSaleMethodLabel } = Utils;

  const STORAGE_KEY = 'mavi_iletisim_front_state_v1';

  function loadSavedState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch (e) {
      return null;
    }
  }

  function App() {
    const saved = React.useMemo(() => loadSavedState(), []);
    const [activePage, setActivePage] = useState('dashboard');
    const [pageFilter, setPageFilter] = useState({});
    const [toast, setToast] = useState(null);

    const [catalog, setCatalog] = useState(saved?.catalog || MockData.initialCatalog);
    const [customers, setCustomers] = useState(saved?.customers || MockData.initialCustomers);
    const [accounts, setAccounts] = useState(saved?.accounts || MockData.initialAccounts);
    const [devices, setDevices] = useState(saved?.devices || MockData.initialDevices);
    const [accessories, setAccessories] = useState(saved?.accessories || MockData.initialAccessories);
    const [sales, setSales] = useState(saved?.sales || MockData.initialSales);
    const [returns, setReturns] = useState(saved?.returns || MockData.initialReturns);
    const [virmans, setVirmans] = useState(saved?.virmans || MockData.initialVirmans);
    const [expenses, setExpenses] = useState(saved?.expenses || MockData.initialExpenses || []);
    const [accessorySales, setAccessorySales] = useState(saved?.accessorySales || MockData.initialAccessorySales || []);
    const [debtPayments, setDebtPayments] = useState(saved?.debtPayments || []);
    const [logs, setLogs] = useState(saved?.logs || MockData.initialLogs);
    const [securityPin, setSecurityPin] = useState(saved?.securityPin || '1234');

    useEffect(() => {
      try {
        localStorage.setItem(
          STORAGE_KEY,
          JSON.stringify({ catalog, customers, accounts, devices, accessories, sales, returns, virmans, expenses, accessorySales, debtPayments, logs, securityPin })
        );
      } catch (e) {}
    }, [catalog, customers, accounts, devices, accessories, sales, returns, virmans, expenses, accessorySales, debtPayments, logs, securityPin]);

    const handleResetAllData = () => {
      try { localStorage.removeItem(STORAGE_KEY); } catch (e) {}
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
      showToast('Tüm veriler sıfırlandı — temiz başlangıç hazır.');
    };

    const [quickDeviceTrigger, setQuickDeviceTrigger] = useState(0);
    const [quickSaleTrigger, setQuickSaleTrigger] = useState(0);
    const [quickAccSaleTrigger, setQuickAccSaleTrigger] = useState(0);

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
      setPageFilter(filter);
      setActivePage(page);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    const handleAddDevice = (newDev) => {
      setDevices((prev) => [newDev, ...prev]);
      const cust = customers.find((c) => c.id === newDev.purchasedFromId);

      // Deduct purchase payment from selected Merkez Kasa / Bank Card OR record as customer debt
      const paySource = newDev.purchasePaymentAccountId || 'acc-merkez';
      const costTL = Number(newDev.purchasePriceTL) || 0;
      if (costTL > 0) {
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

      const accLabel = paySource === 'borc' ? 'Müşteriye Borç' : (accounts.find((a) => a.id === paySource)?.name || 'Merkez Kasa');
      addLog(
        newDev.category === 'telefon' ? 'Telefonlar' : 'Tabletler',
        'Cihaz Eklendi',
        `${newDev.brand} ${newDev.model} (#${newDev.stockCode}) | ${newDev.region} / ${newDev.invoiceType} | ${cust?.name || '-'} | Alış: ${formatTRY(costTL)} (${accLabel})`
      );
      showToast(`${newDev.brand} ${newDev.model} (#${newDev.stockCode}) stoğa eklendi.`);
    };

    const handleEditDevice = (deviceId, updatedFields) => {
      const oldDev = devices.find((d) => d.id === deviceId);
      setDevices((prev) => prev.map((d) => (d.id === deviceId ? { ...d, ...updatedFields } : d)));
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

    const handleSellAccessory = ({ accessoryId, customerId, qty, unitSaleTL, paymentMethod, accountId, note }) => {
      const accItem = accessories.find((a) => a.id === accessoryId);
      if (!accItem) return;
      const q = Math.max(1, Number(qty) || 1);
      const totalSale = q * (Number(unitSaleTL) || 0);
      const totalCost = q * (Number(accItem.purchasePrice) || 0);

      setAccessories((prev) =>
        prev.map((a) => (a.id === accessoryId ? { ...a, stock: Math.max(0, a.stock - q) } : a))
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
      setAccessories((prev) => [acc, ...prev]);
      addLog('Aksesuarlar', 'Aksesuar Eklendi', `${acc.name} (${acc.stock} adet)`);
      showToast(`${acc.name} eklendi.`);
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

    // Veri Merkezi handlers
    const handleAddBrand = ({ name, platform }) => {
      const created = { id: 'b-' + Date.now(), name, platform };
      setCatalog((prev) => ({ ...prev, brands: [...prev.brands, created] }));
      addLog('Veri Merkezi', 'Marka Eklendi', `${name} (${platform})`);
      showToast(`${name} markası Veri Merkezine eklendi.`);
    };
    const handleDeleteBrand = (id) => {
      setCatalog((prev) => ({
        ...prev,
        brands: prev.brands.filter((b) => b.id !== id),
        models: prev.models.filter((m) => m.brandId !== id),
      }));
      showToast('Marka silindi.');
    };
    const handleAddModel = ({ name, brandId, platform, category }) => {
      const created = { id: 'm-' + Date.now(), name, brandId, platform, category };
      setCatalog((prev) => ({ ...prev, models: [created, ...prev.models] }));
      addLog('Veri Merkezi', 'Model Eklendi', `${name} (${platform})`);
      showToast(`${name} modeli Veri Merkezine eklendi.`);
    };
    const handleDeleteModel = (id) => {
      setCatalog((prev) => ({ ...prev, models: prev.models.filter((m) => m.id !== id) }));
    };
    const handleAddColor = (name) => {
      if (catalog.colors.includes(name)) return;
      setCatalog((prev) => ({ ...prev, colors: [...prev.colors, name] }));
      showToast(`${name} rengi eklendi.`);
    };
    const handleDeleteColor = (name) => {
      setCatalog((prev) => ({ ...prev, colors: prev.colors.filter((c) => c !== name) }));
    };
    const handleAddRam = (name) => {
      if ((catalog.rams || []).includes(name)) return;
      setCatalog((prev) => ({ ...prev, rams: [...(prev.rams || []), name] }));
      showToast(`${name} RAM eklendi.`);
    };
    const handleDeleteRam = (name) => {
      setCatalog((prev) => ({ ...prev, rams: (prev.rams || []).filter((r) => r !== name) }));
    };
    const handleAddStorage = (name) => {
      if (catalog.storages.includes(name)) return;
      setCatalog((prev) => ({ ...prev, storages: [...prev.storages, name] }));
      showToast(`${name} depolama eklendi.`);
    };
    const handleDeleteStorage = (name) => {
      setCatalog((prev) => ({ ...prev, storages: prev.storages.filter((s) => s !== name) }));
    };
    const handleAddAccessoryCategory = (name) => {
      if ((catalog.accessoryCategories || []).includes(name)) return;
      setCatalog((prev) => ({ ...prev, accessoryCategories: [...(prev.accessoryCategories || []), name] }));
      addLog('Veri Merkezi', 'Aksesuar Kategorisi Eklendi', name);
      showToast(`${name} aksesuar kategorisi eklendi.`);
    };
    const handleDeleteAccessoryCategory = (name) => {
      setCatalog((prev) => ({ ...prev, accessoryCategories: (prev.accessoryCategories || []).filter((c) => c !== name) }));
    };
    const handleAddExpenseType = (name) => {
      if ((catalog.expenseTypes || []).includes(name)) return;
      setCatalog((prev) => ({ ...prev, expenseTypes: [...(prev.expenseTypes || []), name] }));
      addLog('Veri Merkezi', 'Gider Türü Eklendi', name);
      showToast(`${name} gider türü Veri Merkezine eklendi.`);
    };
    const handleDeleteExpenseType = (name) => {
      setCatalog((prev) => ({ ...prev, expenseTypes: (prev.expenseTypes || []).filter((e) => e !== name) }));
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
      const totalOut = amountTL + (Number(eftFeeTL) || 0);
      setAccounts((prev) =>
        prev.map((a) => {
          if (a.id === fromAccountId) return { ...a, balance: a.balance - totalOut, monthOut: a.monthOut + totalOut };
          if (a.id === toAccountId) return { ...a, balance: a.balance + amountTL, monthIn: a.monthIn + amountTL };
          return a;
        })
      );
      setVirmans((prev) => [
        { id: 'v-' + Date.now(), date: new Date().toISOString(), fromAccountId, toAccountId, amountTL, eftFeeTL: Number(eftFeeTL) || 0, note },
        ...prev,
      ]);
      const fromName = accounts.find((a) => a.id === fromAccountId)?.name || '-';
      const toName = accounts.find((a) => a.id === toAccountId)?.name || '-';
      addLog(
        'Cari / Virman',
        'Virman Yapıldı',
        `${fromName} → ${toName} | ${formatTRY(amountTL)}${eftFeeTL > 0 ? ` (+${eftFeeTL} ₺ EFT)` : ''} | ${note}`
      );
      showToast(`Virman tamamlandı: ${formatTRY(amountTL)}${eftFeeTL > 0 ? ` (EFT: ${eftFeeTL} ₺)` : ''}`);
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
          stockCode: t.stockCode || String(Date.now()).slice(-4),
          condition: t.condition || 'İkinci El',
          region: t.region || 'Yurt İçi',
          invoiceType: t.invoiceType || 'MF',
          batteryHealth: t.platform === 'iPhone' ? Number(t.batteryHealth) || 90 : null,
          warrantyEnd: t.platform === 'iPhone' ? t.warrantyEnd || null : null,
          status: 'Stokta',
          purchasedFromId: payload.customerId,
          purchaseCurrency: 'TL',
          purchaseQty: 1,
          purchaseRate: t.valueTL,
          purchasePriceTL: t.valueTL,
          salePriceTL: Math.round((Number(t.valueTL) || 0) * 1.15),
          purchaseDate: new Date().toISOString(),
          note: `Satış takası ile alındı (${cust?.name || ''})`,
        }));
        return [...tradeIns, ...updated];
      });

      // Update Merkez Kasa + all used Bank/POS cards (supports multiple card lines)
      const cardSums = {};
      if (Array.isArray(payload.cardPayments) && payload.cardPayments.length > 0) {
        payload.cardPayments.forEach((cp) => {
          if (cp.accountId && Number(cp.amountTL) > 0) {
            cardSums[cp.accountId] = (cardSums[cp.accountId] || 0) + Number(cp.amountTL);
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
        `${dev?.brand || ''} ${dev?.model || ''} (#${dev?.stockCode || ''}) → ${cust?.name || ''} | ${payload.methodLabel || getSaleMethodLabel(payload.method)} | ${formatTRY(payload.totalAmountTL)}${resolvedGifts.length ? ` | HEDİYE: ${resolvedGifts.map((g) => `${g.name} ×${g.qty}`).join(', ')} (Stoktan & net kârdan -${formatTRY(totalGiftCostTL)})` : ''}`,
        { type: 'sale', summary: `Ciro: +${formatTRY(payload.totalAmountTL)} • Net Kâr: +${formatTRY(payload.totalAmountTL - newSale.purchaseCostTL)}` }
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
          oldSale.cardPayments.forEach((cp) => { if (cp.accountId) oldCards[cp.accountId] = (oldCards[cp.accountId] || 0) + (Number(cp.amountTL) || 0); });
        } else if (oldSale.cardAccountId && oldSale.cardAmountTL > 0) {
          oldCards[oldSale.cardAccountId] = Number(oldSale.cardAmountTL) || 0;
        }

        const newCards = {};
        if (Array.isArray(payload.cardPayments) && payload.cardPayments.length > 0) {
          payload.cardPayments.forEach((cp) => { if (cp.accountId) newCards[cp.accountId] = (newCards[cp.accountId] || 0) + (Number(cp.amountTL) || 0); });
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
            return {
              ...d,
              status: ret.stockAction,
              purchaseHistory: existingHistory,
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
          return d;
        })
      );

      // 2. Account / Card balance effects
      if (ret.returnMethod === 'Nakit İade (Merkez Kasa)' && ret.amountTL > 0) {
        setAccounts((prev) =>
          prev.map((a) => (a.type === 'merkez_kasa' ? { ...a, balance: a.balance - ret.amountTL, monthOut: a.monthOut + ret.amountTL } : a))
        );
      } else if (ret.returnMethod === 'Banka / Kart İadesi' && ret.refundAccountId && ret.amountTL > 0) {
        setAccounts((prev) =>
          prev.map((a) => (a.id === ret.refundAccountId ? { ...a, balance: a.balance - ret.amountTL, monthOut: a.monthOut + ret.amountTL } : a))
        );
      } else if (ret.returnMethod === 'Cihaz Değişimi' && ret.exchange && ret.exchange.diffAmountTL !== 0) {
        const diff = Number(ret.exchange.diffAmountTL) || 0; // >0 müşteri bize öder (+), <0 biz öderiz (-)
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

      // 3. Cariye Alacak Kaydı -> Müşteriye borcumuz olarak işlenir (müşteri kaydında debtToCustomerTL)
      if (ret.returnMethod === 'Cariye Alacak Kaydı' && ret.amountTL > 0) {
        setCustomers((prev) =>
          prev.map((c) =>
            c.id === ret.customerId
              ? { ...c, debtToCustomerTL: (Number(c.debtToCustomerTL) || 0) + Number(ret.amountTL) }
              : c
          )
        );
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
      const data = { customers, accounts, devices, accessories, sales, returns, virmans, logs, exportedAt: new Date().toISOString() };
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'mavi-iletisim-panel-yedek.json';
      a.click();
      URL.revokeObjectURL(url);
      showToast('JSON yedeği indirildi.');
    };

    const activeAccounts = accounts.filter((a) => !a.deletedAt);

    const counts = {
      phones: devices.filter((d) => d.category === 'telefon' && d.status === 'Stokta').length,
      tablets: devices.filter((d) => d.category === 'tablet' && d.status === 'Stokta').length,
      accessories: accessories.length,
      sales: sales.length,
      returns: returns.length,
      customers: customers.length,
      cari: activeAccounts.length,
    };

    return (
      <Layout
        activePage={activePage}
        onNavigate={(id) => navigateWithFilter(id, {})}
        counts={counts}
        onQuickDevice={() => {
          setActivePage('phones');
          setQuickDeviceTrigger((n) => n + 1);
        }}
        onQuickSale={() => {
          setActivePage('sales');
          setQuickSaleTrigger((n) => n + 1);
        }}
        onQuickAccessorySale={() => {
          setActivePage('accessories');
          setQuickAccSaleTrigger((n) => n + 1);
        }}
      >
        {toast && (
          <div className="fixed top-4 right-4 z-50 bg-brand-900 text-white text-xs sm:text-sm font-semibold px-4 py-3 rounded-xl shadow-xl border border-brand-700">
            {toast}
          </div>
        )}

        {activePage === 'dashboard' && (
          <Dashboard
            devices={devices}
            accessories={accessories}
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
            devices={devices.filter((d) => d.category === 'telefon')}
            allDevices={devices}
            customers={customers}
            sales={sales}
            returns={returns}
            accounts={accounts}
            catalog={catalog}
            initialFilter={pageFilter}
            onAddDevice={handleAddDevice}
            onEditDevice={handleEditDevice}
            onQuickAddCustomer={handleAddCustomer}
            onGoToDataCenter={() => navigateWithFilter('datacenter', {})}
            openAddTrigger={quickDeviceTrigger}
          />
        )}

        {activePage === 'tablets' && (
          <DevicesPage
            category="tablet"
            devices={devices.filter((d) => d.category === 'tablet')}
            allDevices={devices}
            customers={customers}
            sales={sales}
            returns={returns}
            accounts={accounts}
            catalog={catalog}
            initialFilter={pageFilter}
            onAddDevice={handleAddDevice}
            onEditDevice={handleEditDevice}
            onQuickAddCustomer={handleAddCustomer}
            onGoToDataCenter={() => navigateWithFilter('datacenter', {})}
            openAddTrigger={0}
          />
        )}

        {activePage === 'accessories' && (
          <AccessoriesPage
            accessories={accessories}
            accessorySales={accessorySales}
            customers={customers}
            accounts={accounts}
            catalog={catalog}
            onUpdateStock={handleUpdateAccessoryStock}
            onAddAccessory={handleAddAccessory}
            onSellAccessory={handleSellAccessory}
            openSellTrigger={quickAccSaleTrigger}
          />
        )}

        {activePage === 'sales' && (
          <SalesPage
            sales={sales}
            devices={devices}
            accessories={accessories}
            returns={returns}
            customers={customers}
            accounts={accounts}
            catalog={catalog}
            initialFilter={pageFilter}
            openNewTrigger={quickSaleTrigger}
            onCreateSale={handleCreateSale}
            onEditSale={handleEditSale}
            onQuickAddCustomer={handleAddCustomer}
          />
        )}

        {activePage === 'returns' && (
          <ReturnsPage
            returns={returns}
            devices={devices}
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
            devices={devices}
            sales={sales}
            returns={returns}
            debtPayments={debtPayments}
            accounts={accounts}
            onAddCustomer={handleAddCustomer}
            onEditCustomer={handleEditCustomer}
            onPayCustomerDebt={handlePayCustomerDebt}
          />
        )}

        {activePage === 'cari' && (
          <CariPage
            customers={customers}
            accounts={accounts}
            virmans={virmans}
            expenses={expenses}
            returns={returns}
            accessorySales={accessorySales}
            debtPayments={debtPayments}
            catalog={catalog}
            devices={devices}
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
          />
        )}

        {activePage === 'settings' && (
          <SettingsPage
            onExportBackup={handleExportBackup}
            onResetAllData={handleResetAllData}
            securityPin={securityPin}
            onChangeSecurityPin={(newPin) => {
              setSecurityPin(newPin);
              addLog('Ayarlar', 'İşlem Şifresi Değiştirildi', 'Kart düzenleme/silme güvenlik şifresi güncellendi.', { type: 'update' });
              showToast('Güvenlik şifresi güncellendi.');
            }}
          />
        )}

        {activePage === 'logs' && (
          <LogsPage logs={logs} />
        )}
      </Layout>
    );
  }

  const root = ReactDOM.createRoot(document.getElementById('root'));
  root.render(<App />);
})();
