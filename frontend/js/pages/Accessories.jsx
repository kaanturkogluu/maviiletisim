(function () {
  const { useState, useMemo } = React;
  const { formatTRY, formatPhoneTR, normalizePhoneDigits, normalizeTcNo, findCustomerByPhone } = window.App.Utils;
  const { Icon, Spinner, Modal, ScanButton, Select2 } = window.App.Components;

  function AccessoriesPage({ accessories, accessorySales = [], customers = [], accounts = [], catalog, initialFilter, onUpdateStock, onAddAccessory, onEditAccessory, onDeleteAccessory, onQuickAddCustomer, securityPin = '1234', onSellAccessory, openSellTrigger = 0, onConsumeTrigger }) {
    const accCategories = (catalog?.accessoryCategories && catalog.accessoryCategories.length > 0)
      ? catalog.accessoryCategories
      : ['Kılıf', 'Ekran Koruyucu', 'Kamera Lens', 'Şarj Aleti', 'Kablo', 'Kulaklık', 'Powerbank', 'Diğer'];

    // Turkish case-insensitive category normalization (e.g. "Kılıf" and "KILIF" merge into Veri Merkezi's label)
    const normCatKey = (s) => String(s || 'Diğer').trim().toLocaleLowerCase('tr-TR');
    const canonicalCategoryMap = useMemo(() => {
      const m = new Map();
      accCategories.forEach((c) => {
        const k = normCatKey(c);
        if (!m.has(k)) m.set(k, c);
      });
      return m;
    }, [accCategories]);
    const canonicalCategory = (raw) => {
      const k = normCatKey(raw);
      return canonicalCategoryMap.get(k) || String(raw || 'Diğer').trim() || 'Diğer';
    };
    const activeAccounts = useMemo(() => accounts.filter((a) => !a.deletedAt), [accounts]);
    const bankAccounts = useMemo(() => activeAccounts.filter((a) => a.type !== 'merkez_kasa'), [activeAccounts]);
    const customerMap = useMemo(() => new Map(customers.map((c) => [c.id, c])), [customers]);
    const getCustomerName = (id) => (customerMap.get(id)?.name || '');
    const [search, setSearch] = useState('');
    const [sellModalOpen, setSellModalOpen] = useState(false);
    const [sellScanErr, setSellScanErr] = useState('');
    const [sellForm, setSellForm] = useState({
      accessoryId: '',
      customerId: '',
      qty: 1,
      unitSaleTL: 0,
      updateDefaultPrice: false,
      paymentMethod: 'nakit',
      accountId: '',
      note: '',
    });

    const openSellModal = (accItem = null) => {
      const target = accItem || accessories.find((a) => a.stock > 0) || accessories[0];
      setSellForm({
        accessoryId: target?.id || '',
        customerId: customers[0]?.id || '',
        qty: 1,
        unitSaleTL: target?.salePrice || 0,
        updateDefaultPrice: false,
        paymentMethod: 'nakit',
        accountId: bankAccounts[0]?.id || '',
        note: '',
      });
      setSellModalOpen(true);
    };

    React.useEffect(() => {
      if (openSellTrigger > 0) {
        openSellModal(null);
        if (onConsumeTrigger) onConsumeTrigger();
      }
    }, [openSellTrigger]);

    const handleSellSubmit = async (e) => {
      e.preventDefault();
      if (!sellForm.accessoryId || !sellForm.customerId || !(Number(sellForm.qty) > 0)) return;
      if (sellForm.paymentMethod === 'kart' && !sellForm.accountId) return;
      const accItem = accessories.find((a) => a.id === sellForm.accessoryId);
      const cust = customers.find((c) => c.id === sellForm.customerId);
      const qty = Number(sellForm.qty) || 1;
      if (!accItem || qty > (Number(accItem.stock) || 0)) return;
      const total = qty * (Number(sellForm.unitSaleTL) || 0);
      if (window.App.confirm) {
        const ok = await window.App.confirm({
          title: 'Aksesuar Satışını Onayla',
          message: 'Aksesuar stoktan düşülüp kasa/kart bakiyesine işlenecek.',
          confirmText: 'Satışı Onayla',
          tone: 'emerald',
          details: [
            { label: 'Ürün', value: `${accItem?.name || '-'} (×${qty})` },
            { label: 'Müşteri', value: cust?.name || '-' },
            { label: 'Ödeme', value: sellForm.paymentMethod === 'kart' ? (accounts.find((a) => a.id === sellForm.accountId)?.name || 'Kart') : 'Nakit (Merkez Kasa)' },
            { label: 'Toplam Tutar', value: formatTRY(total) },
          ],
        });
        if (!ok) return;
      }
      if (onSellAccessory) {
        onSellAccessory({
          accessoryId: sellForm.accessoryId,
          customerId: sellForm.customerId,
          qty,
          unitSaleTL: Number(sellForm.unitSaleTL) || 0,
          updateDefaultPrice: !!sellForm.updateDefaultPrice,
          paymentMethod: sellForm.paymentMethod,
          accountId: sellForm.paymentMethod === 'kart' ? sellForm.accountId : '',
          note: sellForm.note.trim(),
        });
      }
      setSellModalOpen(false);
    };
    const [searchLoading, setSearchLoading] = useState(false);
    const [onlyLow, setOnlyLow] = useState(!!initialFilter?.onlyLow);

    React.useEffect(() => {
      if (initialFilter && typeof initialFilter.onlyLow === 'boolean') {
        setOnlyLow(initialFilter.onlyLow);
      }
    }, [initialFilter]);

    React.useEffect(() => {
      if (!search.trim()) { setSearchLoading(false); return; }
      setSearchLoading(true);
      const t = setTimeout(() => setSearchLoading(false), 260);
      return () => clearTimeout(t);
    }, [search]);
    const [platformFilter, setPlatformFilter] = useState('all'); // all | iPhone | Android | Evrensel
    const [categoryFilter, setCategoryFilter] = useState('all');
    const [openGroups, setOpenGroups] = useState({
      'iPhone|Apple|iPhone 17 Pro Max': true,
      'Android|Samsung|Galaxy S25 Ultra': true,
    });

    const [addOpen, setAddOpen] = useState(false);
    const [editingAccessory, setEditingAccessory] = useState(null);
    const [applyFinanceOnEdit, setApplyFinanceOnEdit] = useState(false);
    const [quickCustOpen, setQuickCustOpen] = useState(false);
    const [quickCustName, setQuickCustName] = useState('');
    const [quickCustTc, setQuickCustTc] = useState('');
    const [quickCustPhone, setQuickCustPhone] = useState('');
    const [quickCustType, setQuickCustType] = useState('Esnaf / Toptancı');
    const [quickCustSaving, setQuickCustSaving] = useState(false);
    const [quickCustError, setQuickCustError] = useState('');

    const handleQuickCustomerSave = (target = 'add') => {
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
          setQuickCustError(`Bu telefon zaten kayıtlı: ${dup.name} (${formatPhoneTR(dup.phone)}).`);
          return;
        }
        const created = onQuickAddCustomer({
          name: quickCustName.trim(),
          tcNo: normalizeTcNo(quickCustTc),
          phone: formatted,
          type: quickCustType,
        });
        if (target === 'sell') {
          setSellForm((prev) => ({ ...prev, customerId: created.id }));
        } else {
          setForm((prev) => ({ ...prev, purchasedFromId: created.id }));
        }
        setQuickCustName('');
        setQuickCustTc('');
        setQuickCustPhone('');
        setQuickCustType(target === 'sell' ? 'Bireysel' : 'Esnaf / Toptancı');
        setQuickCustSaving(false);
        setQuickCustOpen(false);
      }, 250);
    };

    const [deletePinTarget, setDeletePinTarget] = useState(null);
    const [deletePinInput, setDeletePinInput] = useState('');
    const [deletePinError, setDeletePinError] = useState('');

    const requestDeleteAccessory = async (a) => {
      if (!onDeleteAccessory) return;
      if (window.App.confirm) {
        const ok = await window.App.confirm({
          title: 'Aksesuarı Sil (Soft Delete)',
          message: `"${a.name}" kaydını silmek istediğinize emin misiniz? Geçmiş satış ve cari kayıtları korunur.`,
          confirmText: 'Devam Et (Şifre Gir)',
          tone: 'rose',
          details: [
            { label: 'Aksesuar', value: `${a.name} (${a.category})` },
            { label: 'Uyumlu Cihaz', value: `${a.deviceBrand} ${a.deviceModel}` },
            { label: 'Barkod / Stok', value: `${a.barcode || '-'} • ${a.stock} adet` },
          ],
        });
        if (!ok) return;
      }
      setDeletePinInput('');
      setDeletePinError('');
      setDeletePinTarget(a);
    };

    const handleConfirmDeletePin = (e) => {
      e.preventDefault();
      if (deletePinInput.trim() !== String(securityPin)) {
        setDeletePinError('Hatalı şifre! Lütfen tekrar deneyin.');
        return;
      }
      const target = deletePinTarget;
      setDeletePinTarget(null);
      setDeletePinInput('');
      setDeletePinError('');
      if (target && onDeleteAccessory) {
        onDeleteAccessory(target.id);
      }
    };
    const [form, setForm] = useState({
      devicePlatform: 'iPhone',
      deviceBrand: 'Apple',
      customDeviceBrand: '',
      deviceModel: 'iPhone 17 Pro Max',
      customDeviceModel: '',
      barcode: '',
      name: '',
      category: accCategories[0] || 'Diğer',
      stock: 10,
      minStock: 5,
      purchasePrice: 0,
      salePrice: 0,
      purchasedFromId: '',
      purchasePaymentAccountId: 'acc-merkez',
    });

    const filtered = useMemo(() => {
      return accessories.filter((a) => {
        if (onlyLow && a.stock > a.minStock) return false;
        if (platformFilter !== 'all' && a.devicePlatform !== platformFilter) return false;
        if (categoryFilter !== 'all' && normCatKey(a.category) !== normCatKey(categoryFilter)) return false;
        if (search.trim()) {
          const q = search.toLowerCase();
          const hay = `${a.name} ${a.barcode} ${a.category} ${a.deviceBrand} ${a.deviceModel}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });
    }, [accessories, search, onlyLow, platformFilter, categoryFilter]);

    // Group accessories by Device (Platform + Brand + Model), then nested by Category
    const [openCatGroups, setOpenCatGroups] = useState({});

    const grouped = useMemo(() => {
      const map = new Map();
      filtered.forEach((a) => {
        const plat = a.devicePlatform || 'Evrensel';
        const brand = a.deviceBrand || 'Evrensel';
        const model = a.deviceModel || 'Tüm Cihazlar';
        const key = `${plat}|${brand}|${model}`;
        if (!map.has(key)) {
          map.set(key, {
            key,
            platform: plat,
            brand,
            model,
            items: [],
            catMap: new Map(),
            totalStock: 0,
            lowCount: 0,
            totalPurchase: 0,
            totalSale: 0,
          });
        }
        const g = map.get(key);
        g.items.push(a);
        g.totalStock += a.stock;
        if (a.stock <= a.minStock) g.lowCount += 1;
        g.totalPurchase += a.stock * a.purchasePrice;
        g.totalSale += a.stock * a.salePrice;

        const cat = canonicalCategory(a.category);
        const catKey = `${key}|${normCatKey(cat)}`;
        if (!g.catMap.has(catKey)) {
          g.catMap.set(catKey, {
            key: catKey,
            category: cat,
            items: [],
            totalStock: 0,
            lowCount: 0,
            totalPurchase: 0,
            totalSale: 0,
          });
        }
        const cg = g.catMap.get(catKey);
        cg.items.push(a);
        cg.totalStock += a.stock;
        if (a.stock <= a.minStock) cg.lowCount += 1;
        cg.totalPurchase += a.stock * a.purchasePrice;
        cg.totalSale += a.stock * a.salePrice;
      });
      return Array.from(map.values()).map((g) => ({
        ...g,
        categories: Array.from(g.catMap.values()).sort((x, y) => x.category.localeCompare(y.category, 'tr')),
      }));
    }, [filtered]);

    const toggleGroup = (key) => {
      setOpenGroups((prev) => ({ ...prev, [key]: !prev[key] }));
    };

    const toggleCatGroup = (catKey) => {
      setOpenCatGroups((prev) => ({ ...prev, [catKey]: !prev[catKey] }));
    };

    const toggleAll = (expand) => {
      const next = {};
      const nextCats = {};
      grouped.forEach((g) => {
        next[g.key] = expand;
        g.categories.forEach((cg) => { nextCats[cg.key] = expand; });
      });
      setOpenGroups(next);
      setOpenCatGroups(nextCats);
    };

    const openAddForDevice = (platform = 'iPhone', brand = 'Apple', model = '', defaultCategory = '') => {
      setEditingAccessory(null);
      setApplyFinanceOnEdit(false);
      setForm({
        devicePlatform: platform,
        deviceBrand: platform === 'Evrensel' ? 'Evrensel' : brand,
        customDeviceBrand: '',
        deviceModel: platform === 'Evrensel' ? 'Tüm Cihazlar' : model,
        customDeviceModel: '',
        barcode: '',
        name: '',
        category: defaultCategory || accCategories[0] || 'Diğer',
        stock: 10,
        minStock: 5,
        purchasePrice: 0,
        salePrice: 0,
        purchasedFromId: customers[0]?.id || '',
        purchasePaymentAccountId: activeAccounts[0]?.id || 'acc-merkez',
      });
      setAddOpen(true);
    };

    const openEditModal = (a) => {
      setEditingAccessory(a);
      setApplyFinanceOnEdit(false);
      setForm({
        devicePlatform: a.devicePlatform || 'Evrensel',
        deviceBrand: a.deviceBrand || 'Evrensel',
        customDeviceBrand: '',
        deviceModel: a.deviceModel || 'Tüm Cihazlar',
        customDeviceModel: '',
        barcode: a.barcode || '',
        name: a.name || '',
        category: canonicalCategory(a.category),
        stock: Number(a.stock) || 0,
        minStock: Number(a.minStock) || 5,
        purchasePrice: Number(a.purchasePrice) || 0,
        salePrice: Number(a.salePrice) || 0,
        purchasedFromId: a.purchasedFromId || '',
        purchasePaymentAccountId: a.purchasePaymentAccountId || 'mevcut_stok',
      });
      setAddOpen(true);
    };

    // Catalog lookups for Add Modal
    const availableBrands = useMemo(() => {
      if (form.devicePlatform === 'Evrensel') return [];
      return (catalog?.brands || []).filter((b) => b.platform === form.devicePlatform);
    }, [catalog, form.devicePlatform]);

    const selectedBrandObj = useMemo(() => {
      return availableBrands.find((b) => b.name === form.deviceBrand) || null;
    }, [availableBrands, form.deviceBrand]);

    const availableModels = useMemo(() => {
      if (form.devicePlatform === 'Evrensel') return [];
      return (catalog?.models || []).filter((m) => {
        if (m.platform !== form.devicePlatform) return false;
        if (selectedBrandObj && m.brandId !== selectedBrandObj.id) return false;
        return true;
      });
    }, [catalog, form.devicePlatform, selectedBrandObj]);

    const ensureOpt = (opts, currentVal) => {
      if (!currentVal || currentVal === '-' || String(currentVal).startsWith('Özel ')) return opts;
      if (opts.some((o) => o.value === currentVal)) return opts;
      return [{ value: currentVal, label: currentVal }, ...opts];
    };
    const editSyncKey = `${editingAccessory?.id || 'new'}-${addOpen ? 'open' : 'closed'}-${form.devicePlatform}-${form.deviceBrand}`;

    const handleSubmit = async (e) => {
      e.preventDefault();
      if (!form.name.trim()) return;
      const plat = form.devicePlatform;
      const resolvedBrand = form.deviceBrand === 'Özel Marka...' ? (form.customDeviceBrand || '').trim() : form.deviceBrand;
      const resolvedModel = form.deviceModel === 'Özel Model...' ? (form.customDeviceModel || '').trim() : form.deviceModel;
      const brand = plat === 'Evrensel' ? 'Evrensel' : (resolvedBrand || 'Diğer');
      const model = plat === 'Evrensel' ? 'Tüm Cihazlar' : (resolvedModel || 'Genel');
      const groupKey = `${plat}|${brand}|${model}`;
      const qty = Number(form.stock) || 0;
      const unitPurchase = Number(form.purchasePrice) || 0;
      const totalPurchaseTL = qty * unitPurchase;
      const payAccId = form.purchasePaymentAccountId || 'acc-merkez';
      const supplierCust = customers.find((c) => c.id === form.purchasedFromId);

      if (payAccId === 'borc' && !form.purchasedFromId) {
        alert('Borç yazabilmek için lütfen "Kimden Alındı (Müşteri / Toptancı)" seçin.');
        return;
      }

      const payLabel =
        payAccId === 'borc'
          ? `Müşteriye Borç (${supplierCust?.name || '-'})`
          : payAccId === 'mevcut_stok'
          ? 'Direkt Stok / Mevcut Stok (Kasa & Cari Etkilenmez)'
          : `↓ ${activeAccounts.find((a) => a.id === payAccId)?.name || 'Hesap'} (Hesaptan Çıkış)`;

      if (editingAccessory) {
        if (window.App.confirm) {
          const ok = await window.App.confirm({
            title: 'Aksesuar Güncellemesini Onayla',
            message: applyFinanceOnEdit && payAccId !== 'mevcut_stok' && totalPurchaseTL > 0
              ? (payAccId === 'borc'
                ? `Aksesuar bilgileri güncellenecek ve ${supplierCust?.name || 'müşteri'} carisine ${formatTRY(totalPurchaseTL)} borç yazılacak.`
                : `Aksesuar bilgileri güncellenecek ve seçili hesaptan ${formatTRY(totalPurchaseTL)} düşülecek.`)
              : 'Aksesuar bilgileri güncellenecek (kasa/cari bakiyesi değişmez).',
            confirmText: 'Güncelle',
            tone: payAccId === 'borc' && applyFinanceOnEdit ? 'amber' : 'brand',
            details: [
              { label: 'Ürün', value: form.name.trim() },
              { label: 'Uyumlu Cihaz', value: `${brand} ${model}` },
              { label: 'Kimden Alındı', value: supplierCust ? `${supplierCust.name} (${supplierCust.phone})` : 'Belirtilmedi' },
              { label: 'Stok / Alış / Satış', value: `${qty} adet • ${formatTRY(unitPurchase)} / ${formatTRY(form.salePrice)}` },
              { label: 'Ödeme / Kaynak', value: payLabel },
            ],
          });
          if (!ok) return;
        }
        if (onEditAccessory) {
          onEditAccessory(
            editingAccessory.id,
            {
              devicePlatform: plat,
              deviceBrand: brand,
              deviceModel: model,
              barcode: form.barcode.trim() || editingAccessory.barcode,
              name: form.name.trim(),
              category: form.category,
              stock: qty,
              minStock: Number(form.minStock) || 5,
              purchasePrice: unitPurchase,
              salePrice: Number(form.salePrice) || 0,
              purchasedFromId: form.purchasedFromId || '',
              purchasePaymentAccountId: payAccId,
            },
            { applyFinance: applyFinanceOnEdit }
          );
        }
        setOpenGroups((prev) => ({ ...prev, [groupKey]: true }));
        setEditingAccessory(null);
        setAddOpen(false);
        return;
      }

      if (window.App.confirm) {
        const ok = await window.App.confirm({
          title: 'Yeni Aksesuar Alımını Onayla',
          message:
            payAccId === 'borc' && totalPurchaseTL > 0
              ? `Aksesuar stoğa eklenecek ve ${supplierCust?.name || 'müşteri'} carisine ${formatTRY(totalPurchaseTL)} borç yazılacak.`
              : payAccId !== 'mevcut_stok' && totalPurchaseTL > 0
              ? `Aksesuar stoğa eklenecek ve seçili hesaptan ${formatTRY(totalPurchaseTL)} düşülecek.`
              : 'Aksesuar stoğa eklenecek.',
          confirmText: 'Kaydet',
          tone: payAccId === 'borc' ? 'amber' : 'brand',
          details: [
            { label: 'Ürün', value: form.name.trim() },
            { label: 'Uyumlu Cihaz', value: `${brand} ${model}` },
            { label: 'Kimden Alındı', value: supplierCust ? `${supplierCust.name} (${supplierCust.phone})` : 'Belirtilmedi' },
            { label: 'Kategori / Stok', value: `${form.category} • ${qty} adet` },
            { label: 'Birim Alış / Satış', value: `${formatTRY(unitPurchase)} / ${formatTRY(form.salePrice)}` },
            { label: 'Toplam Alış Tutarı', value: formatTRY(totalPurchaseTL) },
            { label: 'Ödeme Şekli', value: payLabel },
          ],
        });
        if (!ok) return;
      }

      onAddAccessory({
        id: 'acc-' + Date.now(),
        devicePlatform: plat,
        deviceBrand: brand,
        deviceModel: model,
        barcode: form.barcode.trim() || '869' + Math.floor(100000000 + Math.random() * 900000000),
        name: form.name.trim(),
        category: form.category,
        stock: qty,
        minStock: Number(form.minStock) || 5,
        purchasePrice: unitPurchase,
        salePrice: Number(form.salePrice) || 0,
        purchasedFromId: form.purchasedFromId || '',
        purchasePaymentAccountId: payAccId,
      });
      setOpenGroups((prev) => ({ ...prev, [groupKey]: true }));
      setAddOpen(false);
    };

    const categoryCounts = useMemo(() => {
      const map = {};
      accessories.forEach((a) => {
        if (platformFilter !== 'all' && a.devicePlatform !== platformFilter) return;
        const c = canonicalCategory(a.category);
        map[c] = (map[c] || 0) + 1;
      });
      return map;
    }, [accessories, platformFilter, canonicalCategoryMap]);

    const allCategoryList = useMemo(() => {
      const seen = new Map();
      accCategories.forEach((c) => {
        const k = normCatKey(c);
        if (!seen.has(k)) seen.set(k, c);
      });
      accessories.forEach((a) => {
        const c = canonicalCategory(a.category);
        const k = normCatKey(c);
        if (!seen.has(k)) seen.set(k, c);
      });
      return Array.from(seen.values());
    }, [accCategories, accessories, canonicalCategoryMap]);

    const grandTotalItems = filtered.length;
    const grandTotalUnits = filtered.reduce((s, a) => s + a.stock, 0);
    const grandTotalCost = filtered.reduce((s, a) => s + a.stock * a.purchasePrice, 0);
    const grandTotalSale = filtered.reduce((s, a) => s + a.stock * a.salePrice, 0);

    return (
      <div className="space-y-4">
        {/* TOP FILTER BAR */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="inline-flex bg-slate-100 p-1 rounded-xl self-start flex-wrap">
              {[
                { id: 'all', label: `Tümü (${accessories.length})` },
                { id: 'iPhone', label: 'iPhone / iPad' },
                { id: 'Android', label: 'Android' },
                { id: 'Evrensel', label: 'Evrensel' },
              ].map((t) => (
                <button
                  key={t.id}
                  onClick={() => setPlatformFilter(t.id)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition ${
                    platformFilter === t.id ? 'bg-white text-brand-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => toggleAll(true)}
                className="px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50"
              >
                Tümünü Aç
              </button>
              <button
                type="button"
                onClick={() => toggleAll(false)}
                className="px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50"
              >
                Kapat
              </button>
              <button
                type="button"
                onClick={() => openSellModal(null)}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl bg-emerald-600 text-white hover:bg-emerald-700"
              >
                <Icon name="cart" className="w-4 h-4" />
                <span>Aksesuar Sat</span>
              </button>
              <button
                onClick={() => openAddForDevice('iPhone', 'Apple', '')}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-xl bg-brand-600 text-white hover:bg-brand-700"
              >
                <Icon name="plus" className="w-4 h-4" />
                <span>Yeni Aksesuar</span>
              </button>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <div className="flex items-center gap-2 flex-1">
              <div className="relative flex-1">
                <span className="absolute left-3 top-2.5 text-slate-400">
                  {searchLoading ? <Spinner className="w-4 h-4 text-brand-600" /> : <Icon name="search" className="w-4 h-4" />}
                </span>
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cihaz modeli, aksesuar adı, kategori veya barkod ara..."
                  className="w-full pl-9 pr-20 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-500 focus:bg-white"
                />
                {searchLoading && (
                  <span className="absolute right-3 top-2.5 text-[11px] font-semibold text-brand-600">Aranıyor...</span>
                )}
              </div>
              <ScanButton
                title="Barkod Okutarak Aksesuar Ara"
                onClick={async () => {
                  const code = await window.App.scanBarcode?.({ title: 'Aksesuar Barkodu Okut' });
                  if (code) setSearch(code);
                }}
              />
            </div>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-500"
            >
              <option value="all">Tüm Kategoriler</option>
              {allCategoryList.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <button
              onClick={() => setOnlyLow(!onlyLow)}
              className={`px-3.5 py-2 text-xs font-semibold rounded-xl border transition whitespace-nowrap ${
                onlyLow ? 'bg-rose-600 text-white border-rose-600' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
              }`}
            >
              Sadece Kritik Stoklar
            </button>
          </div>

          {/* KATEGORİ FİLTRE ÇUBUĞU (TEK TIKLA KATEGORİ SEÇİMİ) */}
          <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100">
            <span className="text-[11px] font-bold text-slate-500 uppercase mr-1">Kategoriler:</span>
            <button
              type="button"
              onClick={() => setCategoryFilter('all')}
              className={`px-2.5 py-1 text-xs font-semibold rounded-lg border transition ${
                categoryFilter === 'all'
                  ? 'bg-brand-600 text-white border-brand-600 shadow-xs'
                  : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
              }`}
            >
              Tümü ({Object.values(categoryCounts).reduce((s, n) => s + n, 0)})
            </button>
            {allCategoryList.map((cat) => {
              const cnt = categoryCounts[cat] || 0;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(categoryFilter === cat ? 'all' : cat)}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-lg border transition ${
                    categoryFilter === cat
                      ? 'bg-brand-600 text-white border-brand-600 shadow-xs'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {cat} <span className={categoryFilter === cat ? 'text-blue-100' : 'text-slate-400'}>({cnt})</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* DEVICE-GROUPED ACCORDION LIST */}
        <div className="space-y-3">
          {grouped.map((group) => {
            const isOpen = (search.trim() || categoryFilter !== 'all' || onlyLow) ? true : !!openGroups[group.key];
            const badgeCls =
              group.platform === 'iPhone'
                ? 'bg-brand-100 text-brand-800 border-brand-200'
                : group.platform === 'Android'
                ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                : 'bg-slate-100 text-slate-700 border-slate-200';

            return (
              <div key={group.key} className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
                {/* ACCORDION HEADER */}
                <div
                  onClick={() => toggleGroup(group.key)}
                  className="px-4 sm:px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 cursor-pointer hover:bg-slate-50/80 transition select-none"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 transition-transform ${isOpen ? 'bg-brand-600 text-white rotate-90' : 'bg-slate-100 text-slate-600'}`}>
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                      </svg>
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`px-2 py-0.5 rounded-md text-[11px] font-bold border ${badgeCls}`}>
                          {group.platform}
                        </span>
                        <h3 className="font-bold text-sm sm:text-base text-slate-900 truncate">
                          {group.platform === 'Evrensel' ? 'Evrensel / Tüm Cihazlar' : `${group.brand} — ${group.model}`}
                        </h3>
                        {group.lowCount > 0 && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                            {group.lowCount} Kritik
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {group.items.length} çeşit aksesuar • Toplam <strong>{group.totalStock} adet</strong> stok
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 ml-auto">
                    <div className="text-right hidden sm:block">
                      <div className="text-sm font-extrabold text-brand-700">{formatTRY(group.totalSale)}</div>
                      <div className="text-[11px] text-slate-400">Alış: {formatTRY(group.totalPurchase)}</div>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        openAddForDevice(group.platform, group.brand, group.model);
                      }}
                      className="px-3 py-1.5 text-xs font-semibold rounded-xl bg-brand-50 text-brand-700 border border-brand-200 hover:bg-brand-100 whitespace-nowrap"
                    >
                      + Aksesuar Ekle
                    </button>
                  </div>
                </div>

                {/* ACCORDION BODY — NESTED CATEGORY ACCORDIONS */}
                {isOpen && (
                  <div className="border-t border-slate-100 bg-slate-50/40 p-2.5 sm:p-3 space-y-2">
                    {group.categories.map((catGroup) => {
                      const isCatOpen = (search.trim() || categoryFilter !== 'all' || onlyLow) ? true : !!openCatGroups[catGroup.key];
                      return (
                        <div key={catGroup.key} className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-2xs">
                          {/* 2. SEVİYE AKORDİYON BAŞLIĞI (AKSESUAR KATEGORİSİ) */}
                          <div
                            onClick={() => toggleCatGroup(catGroup.key)}
                            className="px-3.5 sm:px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 cursor-pointer hover:bg-slate-50 transition select-none"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 transition-transform ${isCatOpen ? 'bg-indigo-600 text-white rotate-90' : 'bg-slate-100 text-slate-600'}`}>
                                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2.4" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                                </svg>
                              </div>
                              <div className="flex flex-wrap items-center gap-2 min-w-0">
                                <span className="font-bold text-xs sm:text-sm text-slate-900">{catGroup.category}</span>
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-600">
                                  {catGroup.items.length} çeşit • {catGroup.totalStock} adet
                                </span>
                                {catGroup.lowCount > 0 && (
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                                    {catGroup.lowCount} Kritik
                                  </span>
                                )}
                              </div>
                            </div>

                            <div className="flex items-center gap-2.5 ml-auto">
                              <div className="text-right hidden sm:block">
                                <span className="text-xs font-extrabold text-brand-700">{formatTRY(catGroup.totalSale)}</span>
                                <span className="text-[10px] text-slate-400 ml-1.5">(Alış: {formatTRY(catGroup.totalPurchase)})</span>
                              </div>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openAddForDevice(group.platform, group.brand, group.model, catGroup.category);
                                }}
                                className="px-2.5 py-1 text-[11px] font-semibold rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-100 whitespace-nowrap"
                              >
                                + Ekle
                              </button>
                            </div>
                          </div>

                          {/* 2. SEVİYE AKORDİYON İÇERİĞİ */}
                          {isCatOpen && (
                            <div className="border-t border-slate-100">
                              {/* Desktop Table */}
                              <div className="hidden md:block overflow-x-auto">
                                <table className="w-full text-left text-sm">
                                  <thead className="bg-slate-50/70 text-slate-500 text-[11px] uppercase border-b border-slate-100">
                                    <tr>
                                      <th className="px-4 py-2 font-semibold">Barkod</th>
                                      <th className="px-4 py-2 font-semibold">Aksesuar Adı</th>
                                      <th className="px-4 py-2 font-semibold text-center">Stok Adedi</th>
                                      <th className="px-4 py-2 font-semibold text-right">Alış</th>
                                      <th className="px-4 py-2 font-semibold text-right">Satış</th>
                                      <th className="px-4 py-2 font-semibold text-right">Toplam / İşlem</th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-slate-100">
                                    {catGroup.items.map((a) => {
                                      const isLow = a.stock <= a.minStock;
                                      return (
                                        <tr key={a.id} className="hover:bg-blue-50/30">
                                          <td className="px-4 py-2.5 font-mono text-xs text-slate-500">{a.barcode}</td>
                                          <td className="px-4 py-2.5 font-semibold text-slate-900">
                                            <div>
                                              {a.name}
                                              {isLow && <span className="ml-2 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200">Kritik</span>}
                                            </div>
                                            {a.purchasedFromId && getCustomerName(a.purchasedFromId) ? (
                                              <div className="text-[11px] font-normal text-slate-500 mt-0.5">
                                                Alındığı: <span className="font-semibold text-slate-700">{getCustomerName(a.purchasedFromId)}</span>
                                                {a.purchasePaymentAccountId === 'borc' && (
                                                  <span className="ml-1.5 px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-bold">Borç</span>
                                                )}
                                                {a.purchasePaymentAccountId === 'mevcut_stok' && (
                                                  <span className="ml-1.5 px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200 text-[10px] font-semibold">Direkt Stok</span>
                                                )}
                                              </div>
                                            ) : (
                                              <div className="text-[11px] font-normal text-slate-400 mt-0.5">
                                                {a.purchasePaymentAccountId === 'mevcut_stok' ? 'Direkt Stok (Kasasız)' : 'Tedarikçi belirtilmedi'}
                                              </div>
                                            )}
                                          </td>
                                          <td className="px-4 py-2.5">
                                            <div className="flex items-center justify-center gap-2">
                                              <button onClick={() => onUpdateStock(a.id, -1)} className="w-7 h-7 rounded-lg border border-slate-200 hover:bg-slate-100 font-bold text-slate-700">-</button>
                                              <span className={`w-9 text-center font-bold ${isLow ? 'text-rose-600' : 'text-slate-900'}`}>{a.stock}</span>
                                              <button onClick={() => onUpdateStock(a.id, 1)} className="w-7 h-7 rounded-lg border border-slate-200 hover:bg-slate-100 font-bold text-slate-700">+</button>
                                            </div>
                                          </td>
                                          <td className="px-4 py-2.5 text-right text-slate-600">{formatTRY(a.purchasePrice)}</td>
                                          <td className="px-4 py-2.5 text-right font-semibold text-brand-700">{formatTRY(a.salePrice)}</td>
                                          <td className="px-4 py-2.5 text-right whitespace-nowrap space-x-1.5">
                                            <span className="font-bold text-slate-900 mr-1.5">{formatTRY(a.stock * a.salePrice)}</span>
                                            <button
                                              type="button"
                                              onClick={() => openEditModal(a)}
                                              className="px-2.5 py-1 text-[11px] font-semibold rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100"
                                              title="Aksesuarı ve tedarikçiyi düzenle"
                                            >
                                              Düzenle
                                            </button>
                                            {onDeleteAccessory && (
                                              <button
                                                type="button"
                                                onClick={() => requestDeleteAccessory(a)}
                                                className="px-2.5 py-1 text-[11px] font-semibold rounded-lg bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100"
                                                title="Aksesuarı Sil (Şifre Onaylı)"
                                              >
                                                Sil
                                              </button>
                                            )}
                                            <button
                                              type="button"
                                              disabled={a.stock <= 0}
                                              onClick={() => openSellModal(a)}
                                              className="px-2.5 py-1 text-[11px] font-bold rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 disabled:opacity-40"
                                            >
                                              Sat
                                            </button>
                                          </td>
                                        </tr>
                                      );
                                    })}
                                  </tbody>
                                </table>
                              </div>

                              {/* Mobile Cards */}
                              <div className="md:hidden divide-y divide-slate-100">
                                {catGroup.items.map((a) => {
                                  const isLow = a.stock <= a.minStock;
                                  return (
                                    <div key={a.id} className="p-3.5 flex items-center justify-between gap-3">
                                      <div className="min-w-0">
                                        <div className="font-semibold text-sm text-slate-900 truncate">
                                          {a.name}
                                          {isLow && <span className="ml-1.5 px-1.5 py-0.5 rounded text-[10px] font-bold bg-rose-50 text-rose-700">Kritik</span>}
                                        </div>
                                        <div className="text-xs text-slate-500 mt-0.5">
                                          Satış: <strong className="text-brand-700">{formatTRY(a.salePrice)}</strong>
                                          {a.purchasedFromId && getCustomerName(a.purchasedFromId) && (
                                            <span> • {getCustomerName(a.purchasedFromId)}</span>
                                          )}
                                        </div>
                                      </div>
                                      <div className="flex items-center gap-1.5 shrink-0">
                                        <button
                                          type="button"
                                          onClick={() => openEditModal(a)}
                                          className="px-2 py-1 text-[11px] font-semibold rounded-lg border border-slate-200 text-slate-700"
                                        >
                                          Düzenle
                                        </button>
                                        {onDeleteAccessory && (
                                          <button
                                            type="button"
                                            onClick={() => requestDeleteAccessory(a)}
                                            className="px-2 py-1 text-[11px] font-semibold rounded-lg bg-rose-50 text-rose-700 border border-rose-200"
                                          >
                                            Sil
                                          </button>
                                        )}
                                        <button onClick={() => onUpdateStock(a.id, -1)} className="w-7 h-7 rounded-lg border border-slate-200 font-bold">-</button>
                                        <span className={`w-7 text-center text-sm font-bold ${isLow ? 'text-rose-600' : 'text-slate-900'}`}>{a.stock}</span>
                                        <button onClick={() => onUpdateStock(a.id, 1)} className="w-7 h-7 rounded-lg border border-slate-200 font-bold">+</button>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}

          {grouped.length === 0 && (
            <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-400">
              Filtreye uygun aksesuar bulunamadı.
            </div>
          )}
        </div>

        {/* BOTTOM GRAND TOTAL SUMMARY */}
        <div className="bg-brand-900 text-white rounded-2xl p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 shadow-sm">
          <div className="text-xs sm:text-sm font-bold">
            TOPLAM AKSESUAR STOK DEĞERİ ({grandTotalItems} Çeşit • {grandTotalUnits} Adet)
          </div>
          <div className="flex items-center gap-5 text-sm">
            <span className="text-blue-200 font-semibold">Alış: {formatTRY(grandTotalCost)}</span>
            <span className="text-emerald-300 font-extrabold">Satış Değeri: {formatTRY(grandTotalSale)}</span>
          </div>
        </div>

        {/* ADD / EDIT ACCESSORY MODAL */}
        <Modal
          open={addOpen}
          onClose={() => { setAddOpen(false); setEditingAccessory(null); }}
          title={editingAccessory ? 'Aksesuarı Düzenle' : 'Yeni Aksesuar Ekle'}
          subtitle={editingAccessory ? `${editingAccessory.name} — Tedarikçi, fiyat ve stok bilgilerini güncelleyin` : 'Uyumlu cihazı, tedarikçiyi ve ödeme/stok giriş yöntemini seçin'}
        >
          <form onSubmit={handleSubmit} className="space-y-4">
            {/* UYUMLU CİHAZ SEÇİMİ */}
            <div className="bg-brand-50/50 border border-brand-200 rounded-xl p-3.5 space-y-3">
              <div className="text-xs font-bold uppercase text-brand-800">Uyumlu Cihaz Seçimi *</div>
              <div className="grid grid-cols-3 gap-2">
                {['iPhone', 'Android', 'Evrensel'].map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => {
                      const firstBrand = (catalog?.brands || []).find((b) => b.platform === p);
                      setForm({
                        ...form,
                        devicePlatform: p,
                        deviceBrand: p === 'Evrensel' ? 'Evrensel' : (firstBrand?.name || ''),
                        deviceModel: p === 'Evrensel' ? 'Tüm Cihazlar' : '',
                      });
                    }}
                    className={`py-2 text-xs font-bold rounded-xl border transition ${
                      form.devicePlatform === p
                        ? 'bg-brand-600 text-white border-brand-600'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {p === 'Evrensel' ? 'Evrensel (Tümü)' : p}
                  </button>
                ))}
              </div>

              {form.devicePlatform !== 'Evrensel' && (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Marka *</label>
                      <Select2
                        required
                        value={form.deviceBrand}
                        syncKey={`acc-brand-${editSyncKey}`}
                        onChange={(val) => setForm({ ...form, deviceBrand: val, deviceModel: val === 'Tüm Markalar' ? 'Tüm Modeller' : (val === 'Özel Marka...' ? 'Özel Model...' : '') })}
                        options={[
                          ...(form.devicePlatform === 'Android' ? [{ value: 'Tüm Markalar', label: 'Tüm Markalar (Android Geneli)' }] : []),
                          ...ensureOpt(availableBrands.map((b) => ({ value: b.name, label: b.name })), form.deviceBrand),
                          ...(form.devicePlatform !== 'iPhone' ? [{ value: 'Özel Marka...', label: '+ Özel Marka Gir...' }] : []),
                        ]}
                        placeholder="Marka seçiniz..."
                        searchPlaceholder="Marka ara..."
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Uyumlu Model *</label>
                      <Select2
                        required
                        value={form.deviceModel}
                        syncKey={`acc-model-${editSyncKey}`}
                        onChange={(val) => setForm({ ...form, deviceModel: val })}
                        options={[
                          { value: 'Tüm Modeller', label: `Tüm Modeller (${form.deviceBrand || form.devicePlatform})` },
                          ...ensureOpt(form.deviceBrand === 'Tüm Markalar' ? [] : availableModels.map((m) => ({ value: m.name, label: m.name })), form.deviceModel),
                          { value: 'Özel Model...', label: '+ Özel Model Gir...' },
                        ]}
                        placeholder={form.deviceBrand ? 'Model seçiniz...' : 'Önce marka seçin'}
                        searchPlaceholder="Model ara..."
                      />
                    </div>
                  </div>
                  {(form.deviceBrand === 'Özel Marka...' || form.deviceModel === 'Özel Model...') && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                      {form.deviceBrand === 'Özel Marka...' && (
                        <input
                          required
                          value={form.customDeviceBrand || ''}
                          onChange={(e) => setForm({ ...form, customDeviceBrand: e.target.value })}
                          placeholder="Özel marka adı (Veri Merkezi'ne kaydedilir) *"
                          className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-xl"
                        />
                      )}
                      {form.deviceModel === 'Özel Model...' && (
                        <input
                          required
                          value={form.customDeviceModel || ''}
                          onChange={(e) => setForm({ ...form, customDeviceModel: e.target.value })}
                          placeholder="Özel model adı (Veri Merkezi'ne kaydedilir) *"
                          className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-xl"
                        />
                      )}
                    </div>
                  )}
                </>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Aksesuar Adı *</label>
                <input
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Örn: MagSafe Kılıf, Hayalet Cam..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Kategori</label>
                <select
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl bg-white"
                >
                  {form.category && !accCategories.includes(form.category) && (
                    <option value={form.category}>{form.category} (Mevcut)</option>
                  )}
                  {accCategories.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Barkod</label>
                <div className="flex gap-1.5">
                  <input
                    value={form.barcode}
                    onChange={(e) => setForm({ ...form, barcode: e.target.value })}
                    placeholder="Boş bırakılırsa otomatik"
                    className="flex-1 min-w-0 px-3 py-2 text-sm font-mono border border-slate-300 rounded-xl"
                  />
                  <ScanButton
                    compact
                    title="Aksesuar Barkodunu Okut"
                    onClick={async () => {
                      const code = await window.App.scanBarcode?.({ title: 'Aksesuar Barkodu Okut' });
                      if (code) setForm((prev) => ({ ...prev, barcode: code }));
                    }}
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Stok Adedi</label>
                  <input type="number" min="0" value={form.stock} onChange={(e) => setForm({ ...form, stock: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Kritik Eşik</label>
                  <input type="number" min="0" value={form.minStock} onChange={(e) => setForm({ ...form, minStock: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Birim Alış Fiyatı (₺)</label>
                <input type="number" min="0" value={form.purchasePrice} onChange={(e) => setForm({ ...form, purchasePrice: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Birim Satış Fiyatı (₺)</label>
                <input type="number" min="0" value={form.salePrice} onChange={(e) => setForm({ ...form, salePrice: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl" />
              </div>
            </div>

            {/* KİMDEN ALINDI & ÖDEME SEÇENEĞİ */}
            <div className={`rounded-xl p-3.5 border space-y-3 ${
              form.purchasePaymentAccountId === 'borc'
                ? 'bg-amber-50/70 border-amber-200'
                : form.purchasePaymentAccountId === 'mevcut_stok'
                ? 'bg-slate-50 border-slate-200'
                : 'bg-rose-50/60 border-rose-200'
            }`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-bold uppercase text-slate-800">Stok Giriş Tipi, Müşteri & Ödeme</div>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${
                  form.purchasePaymentAccountId === 'borc'
                    ? 'bg-amber-100 text-amber-900 border-amber-300'
                    : form.purchasePaymentAccountId === 'mevcut_stok'
                    ? 'bg-slate-200 text-slate-700 border-slate-300'
                    : 'bg-rose-100 text-rose-800 border-rose-300'
                }`}>
                  {form.purchasePaymentAccountId === 'borc'
                    ? 'CARİYE BORÇ YAZILIR'
                    : form.purchasePaymentAccountId === 'mevcut_stok'
                    ? 'DİREKT STOK (KASASIZ)'
                    : '↓ PARA ÇIKIŞI (-)'}
                </span>
              </div>

              {/* 3 Hızlı Giriş Tipi Butonu */}
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const firstAcc = activeAccounts[0]?.id || 'acc-merkez';
                    setForm({ ...form, purchasePaymentAccountId: form.purchasePaymentAccountId !== 'borc' && form.purchasePaymentAccountId !== 'mevcut_stok' ? form.purchasePaymentAccountId : firstAcc });
                  }}
                  className={`py-2 px-2 text-xs font-bold rounded-xl border transition ${
                    form.purchasePaymentAccountId !== 'borc' && form.purchasePaymentAccountId !== 'mevcut_stok'
                      ? 'bg-rose-600 text-white border-rose-600'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  ↓ Hesaptan Öde
                </button>
                <button
                  type="button"
                  onClick={() => setForm({ ...form, purchasePaymentAccountId: 'borc' })}
                  className={`py-2 px-2 text-xs font-bold rounded-xl border transition ${
                    form.purchasePaymentAccountId === 'borc'
                      ? 'bg-amber-600 text-white border-amber-600'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  Cariye Borç Yaz
                </button>
                <button
                  type="button"
                  onClick={() => setForm({ ...form, purchasePaymentAccountId: 'mevcut_stok' })}
                  className={`py-2 px-2 text-xs font-bold rounded-xl border transition ${
                    form.purchasePaymentAccountId === 'mevcut_stok'
                      ? 'bg-slate-800 text-white border-slate-800'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  Direkt Stok (Kasasız)
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label className="text-xs font-semibold text-slate-700">
                      Kimden Alındı (Müşteri / Toptancı) {form.purchasePaymentAccountId === 'borc' ? '*' : '(Opsiyonel)'}
                    </label>
                    {onQuickAddCustomer && (
                      <button
                        type="button"
                        onClick={() => { setQuickCustError(''); setQuickCustOpen(!quickCustOpen); }}
                        className="text-[11px] font-bold text-brand-700 hover:underline"
                      >
                        {quickCustOpen ? 'Vazgeç' : '+ Yeni Müşteri Ekle'}
                      </button>
                    )}
                  </div>
                  <Select2
                    required={form.purchasePaymentAccountId === 'borc'}
                    value={form.purchasedFromId}
                    syncKey={`acc-cust-${editSyncKey}-${customers.length}`}
                    onChange={(val) => setForm({ ...form, purchasedFromId: val })}
                    options={[
                      ...(form.purchasePaymentAccountId !== 'borc' ? [{ value: '', label: 'Seçilmedi / Belirtilmedi', searchKey: 'secilmedi bos' }] : []),
                      ...customers.map((c) => ({
                        value: c.id,
                        label: `${c.name} (${c.phone})`,
                        searchKey: `${c.name} ${c.phone} ${c.type || ''}`,
                      })),
                    ]}
                    placeholder="Müşteri / Toptancı seçin..."
                    searchPlaceholder="Müşteri veya telefon ara..."
                  />
                </div>
                {form.purchasePaymentAccountId !== 'borc' && form.purchasePaymentAccountId !== 'mevcut_stok' ? (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Ödeme Hangi Hesaptan Çıkacak? *</label>
                    <select
                      value={form.purchasePaymentAccountId}
                      onChange={(e) => setForm({ ...form, purchasePaymentAccountId: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl bg-white font-semibold"
                    >
                      {activeAccounts.map((a) => (
                        <option key={a.id} value={a.id}>
                          ↓ {a.name} ({formatTRY(a.balance)})
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <div className="flex items-end">
                    <div className="w-full px-3 py-2 rounded-xl bg-white/80 border border-slate-200 text-xs text-slate-600">
                      {form.purchasePaymentAccountId === 'borc'
                        ? 'Kasa veya karttan para çıkmaz; seçilen müşteriye borç olarak kaydedilir.'
                        : 'Elinizde zaten bulunan mevcut stok için kullanın. Kasa ve cari bakiye etkilenmez.'}
                    </div>
                  </div>
                )}
              </div>

              {quickCustOpen && (
                <div className="bg-brand-50 border border-brand-200 rounded-xl p-3 space-y-2">
                  <div className="text-[11px] font-bold text-brand-900">Hızlı Müşteri / Toptancı Ekle</div>
                  {quickCustError && (
                    <div className="bg-rose-50 border border-rose-300 text-rose-700 text-xs font-semibold px-3 py-1.5 rounded-lg">
                      ⚠ {quickCustError}
                    </div>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      disabled={quickCustSaving}
                      value={quickCustName}
                      onChange={(e) => setQuickCustName(e.target.value)}
                      placeholder="Ad Soyad / Firma Ünvanı *"
                      className="px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
                    />
                    <input
                      disabled={quickCustSaving}
                      value={quickCustPhone}
                      onChange={(e) => { setQuickCustError(''); setQuickCustPhone(formatPhoneTR(e.target.value)); }}
                      placeholder="0505 712 88 31 *"
                      maxLength="14"
                      className="px-3 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-lg"
                    />
                    <input
                      disabled={quickCustSaving}
                      value={quickCustTc}
                      onChange={(e) => setQuickCustTc(normalizeTcNo(e.target.value))}
                      placeholder="T.C. Kimlik No (11 hane)"
                      maxLength="11"
                      className="px-3 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-lg"
                    />
                    <div className="flex gap-2">
                      <select
                        disabled={quickCustSaving}
                        value={quickCustType}
                        onChange={(e) => setQuickCustType(e.target.value)}
                        className="flex-1 px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
                      >
                        <option value="Esnaf / Toptancı">Esnaf / Toptancı</option>
                        <option value="Bireysel">Bireysel</option>
                      </select>
                      <button
                        type="button"
                        disabled={quickCustSaving}
                        onClick={() => handleQuickCustomerSave('add')}
                        className="px-3 py-1.5 text-xs font-bold bg-brand-600 text-white rounded-lg hover:bg-brand-700 disabled:opacity-60 whitespace-nowrap"
                      >
                        {quickCustSaving ? '...' : 'Ekle & Seç'}
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {editingAccessory && form.purchasePaymentAccountId !== 'mevcut_stok' && (
                <label className="flex items-start gap-2 pt-2 border-t border-black/10 cursor-pointer text-xs text-slate-700">
                  <input
                    type="checkbox"
                    checked={applyFinanceOnEdit}
                    onChange={(e) => setApplyFinanceOnEdit(e.target.checked)}
                    className="mt-0.5 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                  />
                  <span>
                    <strong>Kasa / Cari bakiyesine de yansıt</strong>{' '}
                    <span className="text-slate-500">(İşaretsiz bırakırsanız sadece aksesuar ve tedarikçi bilgisi güncellenir, mükerrer borç/kasa çıkışı oluşmaz.)</span>
                  </span>
                </label>
              )}

              {(() => {
                const totalBuy = (Number(form.stock) || 0) * (Number(form.purchasePrice) || 0);
                const accObj = activeAccounts.find((a) => a.id === form.purchasePaymentAccountId);
                const custObj = customers.find((c) => c.id === form.purchasedFromId);
                return (
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-black/10 text-xs">
                    <span className="font-semibold text-slate-700">
                      Toplam Alış Tutarı ({Number(form.stock) || 0} × {formatTRY(form.purchasePrice)}):{' '}
                      <strong className="text-slate-900">{formatTRY(totalBuy)}</strong>
                    </span>
                    <span className={`font-bold ${
                      form.purchasePaymentAccountId === 'borc'
                        ? 'text-amber-800'
                        : form.purchasePaymentAccountId === 'mevcut_stok'
                        ? 'text-slate-600'
                        : 'text-rose-700'
                    }`}>
                      {totalBuy <= 0
                        ? 'Alış tutarı 0 ₺ (Kasa/Cari hareketi oluşmaz)'
                        : form.purchasePaymentAccountId === 'borc'
                        ? `${custObj?.name || 'Müşteri'} carisine +${formatTRY(totalBuy)} borç yazılacak`
                        : form.purchasePaymentAccountId === 'mevcut_stok'
                        ? 'Kasa ve cari etkilenmeyecek'
                        : `↓ ${accObj?.name || 'Hesap'} bakiyesinden -${formatTRY(totalBuy)} düşülecek`}
                    </span>
                  </div>
                );
              })()}
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button type="button" onClick={() => { setAddOpen(false); setEditingAccessory(null); }} className="px-4 py-2 text-xs font-semibold rounded-xl border border-slate-200">Vazgeç</button>
              <button type="submit" className="px-5 py-2 text-xs font-bold rounded-xl bg-brand-600 text-white hover:bg-brand-700">
                {editingAccessory ? 'Değişiklikleri Kaydet' : 'Aksesuarı Kaydet'}
              </button>
            </div>
          </form>
        </Modal>

        {/* ACCESSORY SALE MODAL */}
        <Modal
          open={sellModalOpen}
          onClose={() => setSellModalOpen(false)}
          title="Aksesuar Satışı Yap"
          subtitle="Stoktan otomatik düşer, seçilen kasa/banka kartına ve raporlara işlenir"
        >
          <form onSubmit={handleSellSubmit} className="space-y-4">
            <div className="flex items-center justify-between gap-2 bg-brand-50/70 border border-brand-200 rounded-xl px-3 py-2">
              <span className="text-xs font-semibold text-brand-900">Hızlı seçim için ürün barkodunu okutabilirsiniz:</span>
              <ScanButton
                title="Barkod Okutarak Aksesuar Seç"
                onClick={async () => {
                  setSellScanErr('');
                  const code = await window.App.scanBarcode?.({ title: 'Satılacak Aksesuar Barkodunu Okut' });
                  if (!code) return;
                  const clean = code.trim().toLowerCase();
                  const found = accessories.find((a) => String(a.barcode || '').trim().toLowerCase() === clean);
                  if (found) {
                    setSellForm((prev) => ({ ...prev, accessoryId: found.id, unitSaleTL: found.salePrice || 0, qty: 1 }));
                  } else {
                    setSellScanErr(`"${code}" barkoduna ait kayıtlı aksesuar bulunamadı.`);
                  }
                }}
              />
            </div>
            {sellScanErr && (
              <div className="bg-rose-50 border border-rose-300 text-rose-700 text-xs font-semibold px-3 py-2 rounded-xl">
                ⚠ {sellScanErr}
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Aksesuar *</label>
                <Select2
                  required
                  value={sellForm.accessoryId}
                  onChange={(val) => {
                    const item = accessories.find((a) => a.id === val);
                    setSellForm({ ...sellForm, accessoryId: val, unitSaleTL: item?.salePrice || 0 });
                  }}
                  options={accessories.map((a) => ({
                    value: a.id,
                    label: `${a.name} (${a.deviceModel}) • Stok: ${a.stock} • ${formatTRY(a.salePrice)}`,
                    searchKey: `${a.name} ${a.barcode} ${a.category} ${a.deviceModel}`,
                  }))}
                  placeholder="Aksesuar seçin..."
                  searchPlaceholder="Aksesuar veya model ara..."
                />
              </div>
              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="text-xs font-semibold text-slate-700">Müşteri *</label>
                  {onQuickAddCustomer && (
                    <button
                      type="button"
                      onClick={() => {
                        setQuickCustError('');
                        setQuickCustType('Bireysel');
                        setQuickCustOpen(!quickCustOpen);
                      }}
                      className="text-[11px] font-bold text-brand-700 hover:underline"
                    >
                      {quickCustOpen ? 'Vazgeç' : '+ Yeni Müşteri Ekle'}
                    </button>
                  )}
                </div>
                <Select2
                  required
                  value={sellForm.customerId}
                  onChange={(val) => setSellForm({ ...sellForm, customerId: val })}
                  options={customers.map((c) => ({ value: c.id, label: `${c.name} (${c.phone})`, searchKey: `${c.name} ${c.phone}` }))}
                  placeholder="Müşteri seçin..."
                  searchPlaceholder="Müşteri ara..."
                />
              </div>
            </div>

            {quickCustOpen && (
              <div className="bg-brand-50 border border-brand-200 rounded-xl p-3 space-y-2">
                <div className="text-[11px] font-bold text-brand-900">Hızlı Müşteri Ekle</div>
                {quickCustError && (
                  <div className="bg-rose-50 border border-rose-300 text-rose-700 text-xs font-semibold px-3 py-1.5 rounded-lg">
                    ⚠ {quickCustError}
                  </div>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    disabled={quickCustSaving}
                    value={quickCustName}
                    onChange={(e) => setQuickCustName(e.target.value)}
                    placeholder="Ad Soyad / Firma Ünvanı *"
                    className="px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
                  />
                  <input
                    disabled={quickCustSaving}
                    value={quickCustPhone}
                    onChange={(e) => { setQuickCustError(''); setQuickCustPhone(formatPhoneTR(e.target.value)); }}
                    placeholder="0505 712 88 31 *"
                    maxLength="14"
                    className="px-3 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-lg"
                  />
                  <input
                    disabled={quickCustSaving}
                    value={quickCustTc}
                    onChange={(e) => setQuickCustTc(normalizeTcNo(e.target.value))}
                    placeholder="T.C. Kimlik No (11 hane)"
                    maxLength="11"
                    className="px-3 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-lg"
                  />
                  <div className="flex gap-2">
                    <select
                      disabled={quickCustSaving}
                      value={quickCustType}
                      onChange={(e) => setQuickCustType(e.target.value)}
                      className="flex-1 px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
                    >
                      <option value="Bireysel">Bireysel</option>
                      <option value="Esnaf / Toptancı">Esnaf / Toptancı</option>
                    </select>
                    <button
                      type="button"
                      disabled={quickCustSaving}
                      onClick={() => handleQuickCustomerSave('sell')}
                      className="px-3 py-1.5 text-xs font-bold bg-brand-600 text-white rounded-lg hover:bg-brand-700 disabled:opacity-60 whitespace-nowrap"
                    >
                      {quickCustSaving ? '...' : 'Ekle & Seç'}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {(() => {
              const selAcc = accessories.find((a) => a.id === sellForm.accessoryId);
              const maxStock = Number(selAcc?.stock) || 0;
              const overStock = selAcc && (Number(sellForm.qty) || 0) > maxStock;
              return (
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Adet * {selAcc && <span className="font-normal text-slate-500">(Stok: {maxStock})</span>}
                      </label>
                      <input
                        type="number"
                        min="1"
                        max={Math.max(maxStock, 1)}
                        required
                        value={sellForm.qty}
                        onChange={(e) => setSellForm({ ...sellForm, qty: e.target.value })}
                        className={`w-full px-3 py-2 text-sm border rounded-xl ${overStock ? 'border-rose-400 bg-rose-50/40' : 'border-slate-300'}`}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Satış Fiyatı (₺) * <span className="font-normal text-slate-400">(Anlık değiştirilebilir)</span>
                      </label>
                      <input
                        type="number"
                        min="0"
                        required
                        value={sellForm.unitSaleTL}
                        onChange={(e) => setSellForm({ ...sellForm, unitSaleTL: e.target.value })}
                        className="w-full px-3 py-2 text-sm font-bold border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                      />
                    </div>
                    <div className="col-span-2 sm:col-span-1 flex flex-col justify-end">
                      <div className="px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-sm font-extrabold text-emerald-800">
                        Toplam: {formatTRY((Number(sellForm.qty) || 0) * (Number(sellForm.unitSaleTL) || 0))}
                      </div>
                    </div>
                  </div>
                  {selAcc && Number(sellForm.unitSaleTL) !== Number(selAcc.salePrice) && (
                    <label className="flex items-center gap-2 px-3 py-2 rounded-xl bg-brand-50/70 border border-brand-200 cursor-pointer text-xs text-brand-900">
                      <input
                        type="checkbox"
                        checked={!!sellForm.updateDefaultPrice}
                        onChange={(e) => setSellForm({ ...sellForm, updateDefaultPrice: e.target.checked })}
                        className="rounded border-brand-300 text-brand-600 focus:ring-brand-500"
                      />
                      <span>
                        Aksesuarın liste satış fiyatını da <strong>{formatTRY(selAcc.salePrice)} → {formatTRY(sellForm.unitSaleTL)}</strong> olarak kalıcı güncelle
                      </span>
                    </label>
                  )}
                  {overStock && (
                    <div className="bg-rose-50 border border-rose-300 text-rose-700 text-xs font-semibold px-3 py-2 rounded-xl">
                      ⚠ Yetersiz stok! Bu üründen stokta en fazla <strong>{maxStock} adet</strong> bulunuyor.
                    </div>
                  )}
                </>
              );
            })()}

            <div className="bg-emerald-50/50 border border-emerald-200 rounded-xl p-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-bold text-emerald-900">Satış Tutarı Hangi Hesaba GİRECEK? *</label>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-100 text-emerald-800 border border-emerald-300">
                  ↑ PARA GİRİŞİ (+)
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setSellForm({ ...sellForm, paymentMethod: 'nakit' })}
                    className={`py-2 text-xs font-bold rounded-xl border ${sellForm.paymentMethod === 'nakit' ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-white text-slate-600 border-slate-200'}`}
                  >
                    ↑ Nakit (Merkez Kasa)
                  </button>
                  <button
                    type="button"
                    onClick={() => setSellForm({ ...sellForm, paymentMethod: 'kart' })}
                    className={`py-2 text-xs font-bold rounded-xl border ${sellForm.paymentMethod === 'kart' ? 'bg-brand-600 text-white border-brand-600' : 'bg-white text-slate-600 border-slate-200'}`}
                  >
                    ↑ Kart / POS
                  </button>
                </div>
                {sellForm.paymentMethod === 'kart' && (
                  <Select2
                    required
                    value={sellForm.accountId}
                    onChange={(val) => setSellForm({ ...sellForm, accountId: val })}
                    options={bankAccounts.map((a) => ({
                      value: a.id,
                      label: `↑ ${a.name} (${a.type === 'kredi_karti' ? 'Kredi Kartı • ' : ''}${a.cardNumber})`,
                      searchKey: `${a.name} ${a.bankName} ${a.type === 'kredi_karti' ? 'kredi karti' : 'banka pos'}`,
                    }))}
                    placeholder="Paranın gireceği Banka / POS..."
                    searchPlaceholder="Banka ara..."
                  />
                )}
              </div>
              <div className="text-[11px] text-emerald-800 font-medium">
                ↑ Aksesuar satış tutarı seçili hesaba ARTI (+) olarak eklenecek.
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Not</label>
              <input
                value={sellForm.note}
                onChange={(e) => setSellForm({ ...sellForm, note: e.target.value })}
                placeholder="Aksesuar satış notu..."
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
              />
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button type="button" onClick={() => setSellModalOpen(false)} className="px-4 py-2 text-xs font-semibold rounded-xl border border-slate-200">Vazgeç</button>
              <button type="submit" className="px-5 py-2 text-xs font-bold rounded-xl bg-emerald-600 text-white hover:bg-emerald-700">Satışı Kaydet</button>
            </div>
          </form>
        </Modal>

        {/* PIN CONFIRMATION MODAL FOR ACCESSORY SOFT DELETE */}
        <Modal
          open={!!deletePinTarget}
          onClose={() => setDeletePinTarget(null)}
          dismissible={false}
          size="md"
          title="Aksesuar Silme Onayı (Şifre Gerekli)"
          subtitle={deletePinTarget ? `${deletePinTarget.name} (${deletePinTarget.deviceBrand} ${deletePinTarget.deviceModel})` : ''}
        >
          {deletePinTarget && (
            <form onSubmit={handleConfirmDeletePin} className="space-y-4">
              <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-900">
                <strong>Soft Delete Koruması:</strong> Aksesuar stok listesinden kaldırılır; geçmiş satış ve cari kayıtları bozulmaz.
              </div>
              {deletePinError && (
                <div className="bg-rose-50 border border-rose-300 text-rose-700 text-xs font-semibold px-3 py-2 rounded-xl">
                  ⚠ {deletePinError}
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
                  value={deletePinInput}
                  onChange={(e) => { setDeletePinError(''); setDeletePinInput(e.target.value); }}
                  placeholder="Şifrenizi girin..."
                  className="w-full px-3.5 py-2.5 text-sm font-mono tracking-widest border border-slate-300 rounded-xl focus:ring-2 focus:ring-rose-500 focus:outline-none"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button type="button" onClick={() => setDeletePinTarget(null)} className="px-4 py-2 text-xs font-semibold rounded-xl border border-slate-200">
                  İptal
                </button>
                <button type="submit" className="px-5 py-2 text-xs font-bold rounded-xl bg-rose-600 text-white hover:bg-rose-700">
                  Şifreyi Onayla & Sil
                </button>
              </div>
            </form>
          )}
        </Modal>
      </div>
    );
  }

  window.App.Pages = window.App.Pages || {};
  window.App.Pages.AccessoriesPage = AccessoriesPage;
})();
