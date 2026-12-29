(function () {
  const { useState, useMemo } = React;
  const { Icon } = window.App.Components;
  const { formatDateTimeTR } = window.App.Utils;

  function DataCenterPage({
    catalog,
    onAddBrand,
    onDeleteBrand,
    onAddModel,
    onDeleteModel,
    onAddColor,
    onDeleteColor,
    onAddRam,
    onDeleteRam,
    onAddStorage,
    onDeleteStorage,
    onAddAccessoryCategory,
    onDeleteAccessoryCategory,
    onAddExpenseType,
    onDeleteExpenseType,
    onRestoreCatalogItem,
  }) {
    const [tab, setTab] = useState('models'); // brands | models | colors | rams | storages | accessories | expenses | archived

    const confirmSoftDelete = async (typeLabel, itemLabel, onProceed, extraNote = '') => {
      if (window.App.confirm) {
        const ok = await window.App.confirm({
          title: `${typeLabel} Silme Onayı (Soft Delete)`,
          message: `"${itemLabel}" kaydını pasife almak istediğinize emin misiniz? Geçmiş veriler korunur ve Silinenler arşivinden istediğiniz zaman geri yükleyebilirsiniz.`,
          confirmText: 'Evet, Pasife Al',
          tone: 'rose',
          details: [
            { label: 'Kategori', value: typeLabel },
            { label: 'Kayıt', value: itemLabel },
            ...(extraNote ? [{ label: 'Not', value: extraNote }] : []),
          ],
        });
        if (!ok) return;
      }
      onProceed();
    };

    const archived = catalog.archived || {};
    const totalArchivedCount =
      (archived.brands || []).length +
      (archived.models || []).length +
      (archived.colors || []).length +
      (archived.rams || []).length +
      (archived.storages || []).length +
      (archived.accessoryCategories || []).length +
      (archived.expenseTypes || []).length;

    const [brandName, setBrandName] = useState('');
    const [brandPlatform, setBrandPlatform] = useState('Android');

    const [modelPlatform, setModelPlatform] = useState('iPhone');
    const [modelBrandId, setModelBrandId] = useState(catalog.brands.find((b) => b.platform === 'iPhone')?.id || catalog.brands[0]?.id || '');
    const [modelCategory, setModelCategory] = useState('telefon');
    const [modelName, setModelName] = useState('');
    const [modelFilterBrand, setModelFilterBrand] = useState('all');

    const [colorName, setColorName] = useState('');
    const [ramName, setRamName] = useState('');
    const [storageName, setStorageName] = useState('');
    const [accCatName, setAccCatName] = useState('');
    const [expenseTypeName, setExpenseTypeName] = useState('');

    const brandsForSelectedPlatform = useMemo(
      () => catalog.brands.filter((b) => b.platform === modelPlatform),
      [catalog.brands, modelPlatform]
    );

    const handlePlatformSwitch = (plat) => {
      setModelPlatform(plat);
      const firstBrand = catalog.brands.find((b) => b.platform === plat);
      setModelBrandId(firstBrand ? firstBrand.id : '');
    };

    const handleBrandSubmit = (e) => {
      e.preventDefault();
      if (!brandName.trim()) return;
      onAddBrand({ name: brandName.trim(), platform: brandPlatform });
      setBrandName('');
    };

    const handleModelSubmit = (e) => {
      e.preventDefault();
      if (!modelName.trim() || !modelBrandId) return;
      onAddModel({
        name: modelName.trim(),
        brandId: modelBrandId,
        platform: modelPlatform,
        category: modelCategory,
      });
      setModelName('');
    };

    const handleColorSubmit = (e) => {
      e.preventDefault();
      if (!colorName.trim()) return;
      onAddColor(colorName.trim());
      setColorName('');
    };

    const handleRamSubmit = (e) => {
      e.preventDefault();
      if (!ramName.trim()) return;
      onAddRam(ramName.trim());
      setRamName('');
    };

    const handleStorageSubmit = (e) => {
      e.preventDefault();
      if (!storageName.trim()) return;
      onAddStorage(storageName.trim());
      setStorageName('');
    };

    const handleAccCatSubmit = (e) => {
      e.preventDefault();
      if (!accCatName.trim()) return;
      onAddAccessoryCategory(accCatName.trim());
      setAccCatName('');
    };

    const handleExpenseTypeSubmit = (e) => {
      e.preventDefault();
      if (!expenseTypeName.trim()) return;
      onAddExpenseType(expenseTypeName.trim());
      setExpenseTypeName('');
    };

    const getBrandName = (id) => (catalog.brands.find((b) => b.id === id) || { name: '-' }).name;

    const filteredModels = useMemo(() => {
      if (modelFilterBrand === 'all') return catalog.models;
      return catalog.models.filter((m) => m.brandId === modelFilterBrand);
    }, [catalog.models, modelFilterBrand]);

    return (
      <div className="space-y-4">
        {/* HEADER INFO */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">Veri Merkezi (Marka, Model, Renk, RAM, Depolama)</h2>
            <p className="text-xs text-slate-500">
              Buraya el ile eklediğiniz tüm marka, model, renk, RAM ve depolama seçenekleri <strong>Telefon / Tablet Ekleme</strong> ekranlarına otomatik yansır.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {[
              { id: 'brands', label: `Markalar (${catalog.brands.length})` },
              { id: 'models', label: `Modeller (${catalog.models.length})` },
              { id: 'colors', label: `Renkler (${catalog.colors.length})` },
              { id: 'rams', label: `RAM (${(catalog.rams || []).length})` },
              { id: 'storages', label: `Depolama (${catalog.storages.length})` },
              { id: 'accessories', label: `Aksesuar Kategorileri (${(catalog.accessoryCategories || []).length})` },
              { id: 'expenses', label: `Gider Türleri (${(catalog.expenseTypes || []).length})` },
              { id: 'archived', label: `Silinenler Arşivi (${totalArchivedCount})` },
            ].map((t) => (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`px-3.5 py-2 text-xs font-semibold rounded-xl transition ${
                  tab === t.id ? 'bg-brand-600 text-white shadow-xs' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {/* TAB 1: MARKALAR */}
        {tab === 'brands' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs h-fit">
              <h3 className="text-sm font-bold text-slate-900 mb-3">Yeni Marka Ekle</h3>
              <form onSubmit={handleBrandSubmit} className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Cihaz Tipi *</label>
                  <div className="grid grid-cols-2 gap-2">
                    {['Android', 'iPhone'].map((p) => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => setBrandPlatform(p)}
                        className={`py-2 text-xs font-bold rounded-xl border transition ${
                          brandPlatform === p
                            ? (p === 'Android' ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-brand-700 text-white border-brand-700')
                            : 'bg-white text-slate-600 border-slate-200'
                        }`}
                      >
                        {p}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Marka Adı *</label>
                  <input
                    required
                    value={brandName}
                    onChange={(e) => setBrandName(e.target.value)}
                    placeholder="Örn: Samsung, Xiaomi, Honor, Apple..."
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-brand-500 focus:outline-none"
                  />
                </div>
                <button type="submit" className="w-full py-2.5 text-xs font-bold rounded-xl bg-brand-600 text-white hover:bg-brand-700">
                  + Marka Ekle
                </button>
              </form>
            </div>

            <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-100 text-sm font-bold text-slate-900">
                Tanımlı Markalar ({catalog.brands.length})
              </div>
              <div className="divide-y divide-slate-100">
                {catalog.brands.map((b) => {
                  const modelCount = catalog.models.filter((m) => m.brandId === b.id).length;
                  return (
                    <div key={b.id} className="px-5 py-3 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <span className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${b.platform === 'iPhone' ? 'bg-brand-100 text-brand-800' : 'bg-emerald-100 text-emerald-800'}`}>
                          {b.platform}
                        </span>
                        <span className="font-bold text-sm text-slate-900">{b.name}</span>
                        <span className="text-xs text-slate-400">({modelCount} model)</span>
                      </div>
                      <button
                        onClick={() => confirmSoftDelete('Marka', `${b.name} (${b.platform})`, () => onDeleteBrand(b.id), modelCount > 0 ? `Bağlı ${modelCount} model de pasife alınır` : '')}
                        className="text-xs font-semibold text-rose-600 hover:bg-rose-50 px-2.5 py-1 rounded-lg"
                      >
                        Sil
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: MODELLER */}
        {tab === 'models' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs h-fit">
              <h3 className="text-sm font-bold text-slate-900 mb-3">Yeni Model Ekle</h3>
              <form onSubmit={handleModelSubmit} className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Cihaz Tipi *</label>
                  <div className="grid grid-cols-2 gap-2">
                    {['Android', 'iPhone'].map((p) => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => handlePlatformSwitch(p)}
                        className={`py-2 text-xs font-bold rounded-xl border transition ${
                          modelPlatform === p
                            ? (p === 'Android' ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-brand-700 text-white border-brand-700')
                            : 'bg-white text-slate-600 border-slate-200'
                        }`}
                      >
                        {p}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Kategori</label>
                  <select value={modelCategory} onChange={(e) => setModelCategory(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl bg-white">
                    <option value="telefon">Telefon</option>
                    <option value="tablet">Tablet</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Marka *</label>
                  <select
                    required
                    value={modelBrandId}
                    onChange={(e) => setModelBrandId(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl bg-white"
                  >
                    <option value="">Marka seçiniz...</option>
                    {brandsForSelectedPlatform.map((b) => (
                      <option key={b.id} value={b.id}>{b.name}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Model Adı *</label>
                  <input
                    required
                    value={modelName}
                    onChange={(e) => setModelName(e.target.value)}
                    placeholder="Örn: iPhone 17 Pro Max, Galaxy S25 Ultra..."
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-brand-500 focus:outline-none"
                  />
                </div>

                <button type="submit" className="w-full py-2.5 text-xs font-bold rounded-xl bg-brand-600 text-white hover:bg-brand-700">
                  + Model Ekle
                </button>
              </form>
            </div>

            <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-bold text-slate-900">Tanımlı Modeller ({filteredModels.length})</span>
                <select
                  value={modelFilterBrand}
                  onChange={(e) => setModelFilterBrand(e.target.value)}
                  className="px-3 py-1.5 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-lg"
                >
                  <option value="all">Tüm Markalar</option>
                  {catalog.brands.map((b) => (
                    <option key={b.id} value={b.id}>{b.name} ({b.platform})</option>
                  ))}
                </select>
              </div>
              <div className="divide-y divide-slate-100 max-h-[520px] overflow-y-auto">
                {filteredModels.map((m) => (
                  <div key={m.id} className="px-5 py-3 flex items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${m.platform === 'iPhone' ? 'bg-brand-100 text-brand-800' : 'bg-emerald-100 text-emerald-800'}`}>
                        {m.platform}
                      </span>
                      <span className="text-xs font-semibold text-slate-500">{getBrandName(m.brandId)}</span>
                      <span className="font-bold text-sm text-slate-900">{m.name}</span>
                      <span className="text-[11px] px-2 py-0.5 rounded bg-slate-100 text-slate-500">
                        {m.category === 'tablet' ? 'Tablet' : 'Telefon'}
                      </span>
                    </div>
                    <button
                      onClick={() => confirmSoftDelete('Model', `${getBrandName(m.brandId)} ${m.name}`, () => onDeleteModel(m.id))}
                      className="text-xs font-semibold text-rose-600 hover:bg-rose-50 px-2.5 py-1 rounded-lg"
                    >
                      Sil
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: RENKLER */}
        {tab === 'colors' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs h-fit">
              <h3 className="text-sm font-bold text-slate-900 mb-3">Yeni Renk Ekle</h3>
              <form onSubmit={handleColorSubmit} className="space-y-3">
                <input
                  required
                  value={colorName}
                  onChange={(e) => setColorName(e.target.value)}
                  placeholder="Örn: Çöl Titanyum, Gece Mavisi..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
                />
                <button type="submit" className="w-full py-2.5 text-xs font-bold rounded-xl bg-brand-600 text-white hover:bg-brand-700">
                  + Renk Ekle
                </button>
              </form>
            </div>
            <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
              <div className="text-sm font-bold text-slate-900 mb-3">Tanımlı Renkler ({catalog.colors.length})</div>
              <div className="flex flex-wrap gap-2">
                {catalog.colors.map((c) => (
                  <span key={c} className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-100 text-slate-800 text-xs font-semibold border border-slate-200">
                    <span>{c}</span>
                    <button onClick={() => confirmSoftDelete('Renk', c, () => onDeleteColor(c))} className="text-slate-400 hover:text-rose-600 font-bold">×</button>
                  </span>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: RAM */}
        {tab === 'rams' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs h-fit">
              <h3 className="text-sm font-bold text-slate-900 mb-3">Yeni RAM Seçeneği Ekle</h3>
              <form onSubmit={handleRamSubmit} className="space-y-3">
                <input
                  required
                  value={ramName}
                  onChange={(e) => setRamName(e.target.value)}
                  placeholder="Örn: 8 GB, 12 GB, 16 GB..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-brand-500 focus:outline-none"
                />
                <button type="submit" className="w-full py-2.5 text-xs font-bold rounded-xl bg-brand-600 text-white hover:bg-brand-700">
                  + RAM Ekle
                </button>
              </form>
            </div>
            <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
              <div className="text-sm font-bold text-slate-900 mb-3">Tanımlı RAM Seçenekleri ({(catalog.rams || []).length})</div>
              <div className="flex flex-wrap gap-2">
                {(catalog.rams || []).map((r) => (
                  <span key={r} className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-emerald-50 text-emerald-800 text-xs font-bold border border-emerald-200">
                    <span>{r} RAM</span>
                    <button onClick={() => confirmSoftDelete('RAM', r, () => onDeleteRam(r))} className="text-emerald-400 hover:text-rose-600 font-bold">×</button>
                  </span>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 5: DEPOLAMA */}
        {tab === 'storages' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs h-fit">
              <h3 className="text-sm font-bold text-slate-900 mb-3">Yeni Depolama Seçeneği Ekle</h3>
              <form onSubmit={handleStorageSubmit} className="space-y-3">
                <input
                  required
                  value={storageName}
                  onChange={(e) => setStorageName(e.target.value)}
                  placeholder="Örn: 256 GB, 512 GB, 2 TB..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-brand-500 focus:outline-none"
                />
                <button type="submit" className="w-full py-2.5 text-xs font-bold rounded-xl bg-brand-600 text-white hover:bg-brand-700">
                  + Depolama Ekle
                </button>
              </form>
            </div>
            <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
              <div className="text-sm font-bold text-slate-900 mb-3">Tanımlı Depolama Seçenekleri ({catalog.storages.length})</div>
              <div className="flex flex-wrap gap-2">
                {catalog.storages.map((s) => (
                  <span key={s} className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-brand-50 text-brand-800 text-xs font-bold border border-brand-200">
                    <span>{s}</span>
                    <button onClick={() => confirmSoftDelete('Depolama', s, () => onDeleteStorage(s))} className="text-brand-400 hover:text-rose-600 font-bold">×</button>
                  </span>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 6: AKSESUAR KATEGORİLERİ */}
        {tab === 'accessories' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs h-fit">
              <h3 className="text-sm font-bold text-slate-900 mb-3">Yeni Aksesuar Kategorisi Ekle</h3>
              <form onSubmit={handleAccCatSubmit} className="space-y-3">
                <input
                  required
                  value={accCatName}
                  onChange={(e) => setAccCatName(e.target.value)}
                  placeholder="Örn: Kılıf, Ekran Koruyucu, Şarj Aleti..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-brand-500 focus:outline-none"
                />
                <button type="submit" className="w-full py-2.5 text-xs font-bold rounded-xl bg-brand-600 text-white hover:bg-brand-700">
                  + Aksesuar Kategorisi Ekle
                </button>
              </form>
              <p className="text-[11px] text-slate-500 mt-3">
                Buraya eklenen kategoriler <strong>Aksesuarlar</strong> sayfasındaki filtre ve ekleme ekranına otomatik yansır.
              </p>
            </div>
            <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
              <div className="text-sm font-bold text-slate-900 mb-3">Tanımlı Aksesuar Kategorileri ({(catalog.accessoryCategories || []).length})</div>
              <div className="flex flex-wrap gap-2">
                {(catalog.accessoryCategories || []).map((cat) => (
                  <span key={cat} className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-indigo-50 text-indigo-800 text-xs font-bold border border-indigo-200">
                    <span>{cat}</span>
                    <button onClick={() => confirmSoftDelete('Aksesuar Kategorisi', cat, () => onDeleteAccessoryCategory(cat))} className="text-indigo-400 hover:text-rose-600 font-bold">×</button>
                  </span>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 7: GİDER TÜRLERİ */}
        {tab === 'expenses' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs h-fit">
              <h3 className="text-sm font-bold text-slate-900 mb-3">Yeni Gider Türü Ekle</h3>
              <form onSubmit={handleExpenseTypeSubmit} className="space-y-3">
                <input
                  required
                  value={expenseTypeName}
                  onChange={(e) => setExpenseTypeName(e.target.value)}
                  placeholder="Örn: Kira, Fatura, Kargo, Yemek..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-brand-500 focus:outline-none"
                />
                <button type="submit" className="w-full py-2.5 text-xs font-bold rounded-xl bg-rose-600 text-white hover:bg-rose-700">
                  + Gider Türü Ekle
                </button>
              </form>
              <p className="text-[11px] text-slate-500 mt-3">
                Buraya eklenen gider türleri <strong>Cari → Giderler</strong> ekranında doğrudan seçilebilir olur.
              </p>
            </div>
            <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
              <div className="text-sm font-bold text-slate-900 mb-3">Tanımlı Gider Türleri ({(catalog.expenseTypes || []).length})</div>
              <div className="flex flex-wrap gap-2">
                {(catalog.expenseTypes || []).map((et) => (
                  <span key={et} className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-rose-50 text-rose-800 text-xs font-bold border border-rose-200">
                    <span>{et}</span>
                    <button onClick={() => confirmSoftDelete('Gider Türü', et, () => onDeleteExpenseType(et))} className="text-rose-400 hover:text-rose-700 font-bold">×</button>
                  </span>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 8: SİLİNENLER ARŞİVİ (SOFT DELETE — GERİ YÜKLEME) */}
        {tab === 'archived' && (
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Silinenler Arşivi (Soft Delete — {totalArchivedCount} Kayıt)</h3>
              <p className="text-xs text-slate-500">Pasife alınan hiçbir veri kalıcı olarak silinmez. İstediğiniz kaydı tek tıkla tekrar aktif edebilirsiniz.</p>
            </div>
            {totalArchivedCount === 0 ? (
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-6 text-center text-xs text-slate-500">
                Arşivde pasife alınmış Veri Merkezi kaydı bulunmuyor.
              </div>
            ) : (
              <div className="space-y-4">
                {[
                  { key: 'brands', label: 'Markalar' },
                  { key: 'models', label: 'Modeller' },
                  { key: 'colors', label: 'Renkler' },
                  { key: 'rams', label: 'RAM' },
                  { key: 'storages', label: 'Depolama' },
                  { key: 'accessoryCategories', label: 'Aksesuar Kategorileri' },
                  { key: 'expenseTypes', label: 'Gider Türleri' },
                ].map(({ key, label }) => {
                  const list = archived[key] || [];
                  if (list.length === 0) return null;
                  return (
                    <div key={key} className="border border-slate-200 rounded-xl overflow-hidden">
                      <div className="px-4 py-2 bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-700">
                        {label} ({list.length})
                      </div>
                      <div className="divide-y divide-slate-100">
                        {list.map((entry, idx) => (
                          <div key={idx} className="px-4 py-2.5 flex items-center justify-between gap-2 text-xs">
                            <div>
                              <span className="font-bold text-slate-800 line-through">{entry.name || entry}</span>
                              {entry.platform && <span className="ml-2 text-slate-500">({entry.platform})</span>}
                              {entry.deletedAt && <span className="ml-2 text-[11px] text-slate-400">• {formatDateTimeTR(entry.deletedAt)}</span>}
                            </div>
                            {onRestoreCatalogItem && (
                              <button
                                type="button"
                                onClick={() => onRestoreCatalogItem(key, idx)}
                                className="px-3 py-1 text-[11px] font-bold rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100"
                              >
                                Geri Yükle
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  window.App.Pages = window.App.Pages || {};
  window.App.Pages.DataCenterPage = DataCenterPage;
})();
