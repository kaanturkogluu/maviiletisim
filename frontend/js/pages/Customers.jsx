(function () {
  const { useState, useMemo } = React;
  const { formatTRY, formatDateTR, formatDateTimeTR, formatCurrencyDetail, getSaleMethodLabel, formatPhoneTR, normalizePhoneDigits, normalizeTcNo, findCustomerByPhone } = window.App.Utils;
  const { Icon, Spinner, Modal, Pagination } = window.App.Components;

  function CustomersPage({ customers, devices, accessories = [], sales, returns, debtPayments = [], accounts = [], onAddCustomer, onEditCustomer, onPayCustomerDebt, onAddCustomerDebt }) {
    const [search, setSearch] = useState('');
    const [searchLoading, setSearchLoading] = useState(false);
    const [typeFilter, setTypeFilter] = useState('all'); // all | Bireysel | Esnaf / Toptancı
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(25);
    const [payDebtCustomer, setPayDebtCustomer] = useState(null);
    const [debtPayForm, setDebtPayForm] = useState({ accountId: accounts[0]?.id || 'acc-merkez', amountTL: '', note: '' });
    const [addDebtCustomer, setAddDebtCustomer] = useState(null);
    const [debtAddForm, setDebtAddForm] = useState({ customerId: '', amountTL: '', note: '' });

    React.useEffect(() => {
      setPage(1);
    }, [search, typeFilter]);

    React.useEffect(() => {
      if (!search.trim()) { setSearchLoading(false); return; }
      setSearchLoading(true);
      const t = setTimeout(() => setSearchLoading(false), 260);
      return () => clearTimeout(t);
    }, [search]);

    const [selectedCustomer, setSelectedCustomer] = useState(null);
    const [formOpen, setFormOpen] = useState(false);
    const [editingId, setEditingId] = useState(null);
    const [form, setForm] = useState({ name: '', tcNo: '', phone: '', type: 'Bireysel', note: '' });
    const [saving, setSaving] = useState(false);
    const [formError, setFormError] = useState('');

    // O(N) Map grouping — eliminates O(N*M) nested loops (700M -> 80K ops on 100k rows!)
    const enrichedCustomers = useMemo(() => {
      const salesByCust = new Map();
      for (let i = 0; i < sales.length; i++) {
        const s = sales[i];
        const cid = s.customerId;
        if (!cid) continue;
        let arr = salesByCust.get(cid);
        if (!arr) { arr = []; salesByCust.set(cid, arr); }
        arr.push(s);
      }

      const devicesByCust = new Map();
      for (let i = 0; i < devices.length; i++) {
        const d = devices[i];
        const cid = d.purchasedFromId;
        if (!cid) continue;
        let arr = devicesByCust.get(cid);
        if (!arr) { arr = []; devicesByCust.set(cid, arr); }
        arr.push(d);
      }

      const accessoriesByCust = new Map();
      const accArr = accessories || [];
      for (let i = 0; i < accArr.length; i++) {
        const a = accArr[i];
        const cid = a.purchasedFromId;
        if (!cid) continue;
        let arr = accessoriesByCust.get(cid);
        if (!arr) { arr = []; accessoriesByCust.set(cid, arr); }
        arr.push(a);
      }

      const returnsByCust = new Map();
      const retArr = returns || [];
      for (let i = 0; i < retArr.length; i++) {
        const r = retArr[i];
        const cid = r.customerId;
        if (!cid) continue;
        let arr = returnsByCust.get(cid);
        if (!arr) { arr = []; returnsByCust.set(cid, arr); }
        arr.push(r);
      }

      const dpByCust = new Map();
      const dpArr = debtPayments || [];
      for (let i = 0; i < dpArr.length; i++) {
        const dp = dpArr[i];
        const cid = dp.customerId;
        if (!cid) continue;
        let arr = dpByCust.get(cid);
        if (!arr) { arr = []; dpByCust.set(cid, arr); }
        arr.push(dp);
      }

      return customers.map((c) => {
        const boughtList = salesByCust.get(c.id) || [];
        const soldToUsList = devicesByCust.get(c.id) || [];
        const soldAccessoriesList = accessoriesByCust.get(c.id) || [];
        const returnList = returnsByCust.get(c.id) || [];
        const customerDebtPayments = dpByCust.get(c.id) || [];

        const totalBoughtTL = boughtList.reduce((s, x) => s + (Number(x.totalAmountTL) || 0), 0);
        const totalSoldDevicesTL = soldToUsList.reduce((s, d) => s + (Number(d.purchasePriceTL) || 0), 0);
        const totalSoldAccessoriesTL = soldAccessoriesList.reduce((s, a) => s + ((Number(a.stock) || 0) * (Number(a.purchasePrice) || 0)), 0);
        const totalSoldToUsTL = totalSoldDevicesTL + totalSoldAccessoriesTL;

        const debtFromDevices = soldToUsList
          .filter((d) => d.purchasePaymentAccountId === 'borc')
          .reduce((s, d) => s + (Number(d.purchasePriceTL) || 0), 0);
        const debtFromReturns = returnList.reduce((s, r) => {
          if (r.settlement && Number(r.settlement.cariDebtTL) > 0) {
            return s + Number(r.settlement.cariDebtTL);
          }
          if (r.returnMethod === 'Cariye Alacak Kaydı') {
            return s + (Number(r.amountTL) || 0);
          }
          return s;
        }, 0);
        const paidDebt = customerDebtPayments.reduce((s, dp) => s + (Number(dp.amountTL) || 0), 0);
        const computedDebtTL = Math.max(0, debtFromDevices + debtFromReturns - paidDebt);

        return {
          ...c,
          debtToCustomerTL: computedDebtTL,
          boughtList,
          soldToUsList,
          soldAccessoriesList,
          returnList,
          customerDebtPayments,
          totalBoughtTL,
          totalSoldToUsTL,
          totalVolumeTL: totalBoughtTL + totalSoldToUsTL,
        };
      });
    }, [customers, devices, accessories, sales, returns, debtPayments]);

    const filtered = useMemo(() => {
      return enrichedCustomers.filter((c) => {
        if (typeFilter !== 'all' && c.type !== typeFilter) return false;
        if (search.trim()) {
          const q = search.toLowerCase();
          if (!`${c.name} ${c.tcNo || ''} ${c.phone} ${c.type} ${c.note || ''}`.toLowerCase().includes(q)) return false;
        }
        return true;
      });
    }, [enrichedCustomers, typeFilter, search]);

    const stats = useMemo(() => {
      const totalIncome = enrichedCustomers.reduce((s, c) => s + c.totalBoughtTL, 0);
      const totalExpense = enrichedCustomers.reduce((s, c) => s + c.totalSoldToUsTL, 0);
      const totalVolume = totalIncome + totalExpense;
      const esnafCount = customers.filter((c) => c.type.includes('Esnaf')).length;
      return { total: customers.length, bireysel: customers.length - esnafCount, esnaf: esnafCount, totalIncome, totalExpense, totalVolume };
    }, [customers, enrichedCustomers]);

    const getDevice = (id) => devices.find((d) => d.id === id);

    const openNewModal = () => {
      setEditingId(null);
      setFormError('');
      setSaving(false);
      setForm({ name: '', tcNo: '', phone: '', type: 'Bireysel', note: '' });
      setFormOpen(true);
    };

    const openEditModal = (c) => {
      setEditingId(c.id);
      setFormError('');
      setSaving(false);
      setForm({
        name: c.name,
        tcNo: normalizeTcNo(c.tcNo || ''),
        phone: formatPhoneTR(c.phone || ''),
        type: c.type || 'Bireysel',
        note: c.note || '',
      });
      setFormOpen(true);
    };

    const handleSubmit = (e) => {
      e.preventDefault();
      if (!form.name.trim() || saving) return;
      const digits = normalizePhoneDigits(form.phone);
      if (digits.length !== 11) {
        setFormError('Lütfen geçerli bir 11 haneli telefon numarası girin (Örn: 0505 712 88 31).');
        return;
      }
      const cleanTc = normalizeTcNo(form.tcNo);
      if (cleanTc && cleanTc.length !== 11) {
        setFormError('T.C. Kimlik Numarası 11 haneli olmalıdır (veya boş bırakabilirsiniz).');
        return;
      }

      setFormError('');
      setSaving(true);
      const formattedPhone = formatPhoneTR(digits);

      setTimeout(() => {
        const duplicate = findCustomerByPhone(customers, formattedPhone, editingId);
        if (duplicate) {
          setSaving(false);
          setFormError(`Bu telefon numarası zaten kayıtlı: ${duplicate.name} (${formatPhoneTR(duplicate.phone)}). Kayıt eklenmedi.`);
          return;
        }

        const payload = {
          name: form.name.trim(),
          tcNo: cleanTc,
          phone: formattedPhone,
          type: form.type,
          note: form.note.trim(),
        };
        if (editingId) {
          onEditCustomer(editingId, payload);
        } else {
          onAddCustomer(payload);
        }
        setSaving(false);
        setFormOpen(false);
      }, 450);
    };

    const activeDetail = useMemo(() => {
      if (!selectedCustomer) return null;
      return enrichedCustomers.find((c) => c.id === selectedCustomer.id) || selectedCustomer;
    }, [selectedCustomer, enrichedCustomers]);

    return (
      <div className="space-y-4">
        {/* KPI SUMMARY CARDS */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <button
            type="button"
            onClick={() => setTypeFilter('all')}
            className="text-left bg-white rounded-2xl border border-slate-200 p-4 shadow-xs hover:border-brand-300 transition"
          >
            <div className="text-[11px] font-semibold text-slate-500 uppercase">Toplam Müşteri</div>
            <div className="text-2xl font-extrabold text-slate-900 mt-1">{stats.total}</div>
            <div className="text-[11px] text-slate-500 mt-1">{stats.bireysel} Bireysel • {stats.esnaf} Esnaf</div>
          </button>

          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
            <div className="text-[11px] font-semibold text-emerald-700 uppercase">Satışlardan Gelir</div>
            <div className="text-2xl font-extrabold text-emerald-700 mt-1">{formatTRY(stats.totalIncome)}</div>
            <div className="text-[11px] text-slate-500 mt-1">Müşterilere yapılan satışlar</div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
            <div className="text-[11px] font-semibold text-rose-700 uppercase">Alışlardan Gider</div>
            <div className="text-2xl font-extrabold text-rose-700 mt-1">{formatTRY(stats.totalExpense)}</div>
            <div className="text-[11px] text-slate-500 mt-1">Müşterilerden alınan cihazlar</div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
            <div className="text-[11px] font-semibold text-brand-700 uppercase">Toplam İşlem Hacmi</div>
            <div className="text-2xl font-extrabold text-brand-800 mt-1">{formatTRY(stats.totalVolume)}</div>
            <div className="text-[11px] text-slate-500 mt-1">Gelir + Gider toplamı</div>
          </div>
        </div>

        {/* FILTER & ACTION BAR */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="inline-flex bg-slate-100 p-1 rounded-xl self-start">
              {[
                { id: 'all', label: 'Tümü' },
                { id: 'Bireysel', label: 'Bireysel' },
                { id: 'Esnaf / Toptancı', label: 'Esnaf / Toptancı' },
              ].map((t) => (
                <button
                  key={t.id}
                  onClick={() => setTypeFilter(t.id)}
                  className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition ${
                    typeFilter === t.id ? 'bg-white text-brand-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {onAddCustomerDebt && (
                <button
                  type="button"
                  onClick={() => {
                    setAddDebtCustomer({ id: '', name: '' });
                    setDebtAddForm({ customerId: customers[0]?.id || '', amountTL: '', note: '' });
                  }}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl bg-amber-600 text-white hover:bg-amber-700"
                >
                  <Icon name="plus" className="w-4 h-4" />
                  <span>Cariye Borç Ekle</span>
                </button>
              )}
              <button
                onClick={openNewModal}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-xl bg-brand-600 text-white hover:bg-brand-700"
              >
                <Icon name="plus" className="w-4 h-4" />
                <span>Yeni Müşteri Ekle</span>
              </button>
            </div>
          </div>

          <div className="relative">
            <span className="absolute left-3 top-2.5 text-slate-400">
              {searchLoading ? <Spinner className="w-4 h-4 text-brand-600" /> : <Icon name="search" className="w-4 h-4" />}
            </span>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Müşteri adı, T.C. Kimlik No, telefon veya not ara..."
              className="w-full pl-9 pr-20 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-500 focus:bg-white"
            />
            {searchLoading && (
              <span className="absolute right-3 top-2.5 text-[11px] font-semibold text-brand-600">Aranıyor...</span>
            )}
          </div>
        </div>

        {/* DESKTOP TABLE */}
        <div className="hidden md:block bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-100 text-xs text-slate-500">
            Alış ve satış işlemleri sadece kayıtlı müşteriler üzerinden yapılır. Detaylı cihaz ve ödeme geçmişi için satıra <strong>çift tıklayın</strong>.
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-slate-500 text-xs uppercase border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 font-semibold">Müşteri / Ünvan</th>
                  <th className="px-4 py-3 font-semibold">Telefon</th>
                  <th className="px-4 py-3 font-semibold">Tip</th>
                  <th className="px-4 py-3 font-semibold text-center">Bize Sattığı</th>
                  <th className="px-4 py-3 font-semibold text-center">Bizden Aldığı</th>
                  <th className="px-4 py-3 font-semibold text-right">Satış (Gelir)</th>
                  <th className="px-4 py-3 font-semibold text-right">Alış (Gider)</th>
                  <th className="px-4 py-3 font-semibold text-right">Müşteriye Borcumuz</th>
                  <th className="px-4 py-3 font-semibold text-right">İşlem</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.slice((page - 1) * pageSize, page * pageSize).map((c) => (
                  <tr
                    key={c.id}
                    onDoubleClick={() => setSelectedCustomer(c)}
                    className="clickable-row"
                    title="Geçmişi görmek için çift tıklayın"
                  >
                    <td className="px-4 py-3">
                      <div className="font-bold text-slate-900">{c.name}</div>
                      {c.tcNo && (
                        <div className="text-[11px] font-mono text-slate-500">T.C.: {c.tcNo}</div>
                      )}
                      {c.note && <div className="text-[11px] text-slate-500 mt-0.5">{c.note}</div>}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">{c.phone}</td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${c.type.includes('Esnaf') ? 'bg-indigo-50 text-indigo-700 border border-indigo-200' : 'bg-slate-100 text-slate-700'}`}>
                        {c.type}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-center">
                      <span className="font-bold text-slate-800">{c.soldToUsList.length}</span>
                      <span className="text-[11px] text-slate-400"> cihaz</span>
                    </td>
                    <td className="px-4 py-3 text-center">
                      <span className="font-bold text-brand-700">{c.boughtList.length}</span>
                      <span className="text-[11px] text-slate-400"> cihaz</span>
                    </td>
                    <td className="px-4 py-3 text-right font-bold text-emerald-700">{formatTRY(c.totalBoughtTL)}</td>
                    <td className="px-4 py-3 text-right font-bold text-rose-700">{formatTRY(c.totalSoldToUsTL)}</td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      {c.debtToCustomerTL > 0 ? (
                        <span className="inline-flex px-2.5 py-1 rounded-full text-xs font-extrabold bg-amber-100 text-amber-900 border border-amber-300">
                          {formatTRY(c.debtToCustomerTL)}
                        </span>
                      ) : (
                        <span className="text-xs font-medium text-slate-400">0 ₺</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap space-x-1.5">
                      {onAddCustomerDebt && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setAddDebtCustomer(c);
                            setDebtAddForm({ customerId: c.id, amountTL: '', note: '' });
                          }}
                          className="px-2.5 py-1.5 text-xs font-bold rounded-lg bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100"
                          title="Bu müşteriye borç ekle"
                        >
                          + Borç
                        </button>
                      )}
                      {c.debtToCustomerTL > 0 && onPayCustomerDebt && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setPayDebtCustomer(c);
                            setDebtPayForm({ accountId: accounts[0]?.id || 'acc-merkez', amountTL: String(c.debtToCustomerTL), note: '' });
                          }}
                          className="px-2.5 py-1.5 text-xs font-bold rounded-lg bg-amber-100 text-amber-900 border border-amber-300 hover:bg-amber-200"
                        >
                          Borç Öde
                        </button>
                      )}
                      <button
                        onClick={(e) => { e.stopPropagation(); setSelectedCustomer(c); }}
                        className="px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-brand-50 text-brand-700 hover:bg-brand-100"
                      >
                        Geçmiş
                      </button>
                      <button
                        onClick={(e) => { e.stopPropagation(); openEditModal(c); }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100"
                      >
                        <Icon name="edit" className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan="9" className="px-4 py-10 text-center text-sm text-slate-400">
                      Arama kriterine uygun müşteri bulunamadı.
                    </td>
                  </tr>
                )}
              </tbody>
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

        {/* MOBILE CARDS */}
        <div className="md:hidden space-y-3">
          {filtered.slice((page - 1) * pageSize, page * pageSize).map((c) => (
            <div
              key={c.id}
              onClick={() => setSelectedCustomer(c)}
              className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs active:bg-brand-50 space-y-2"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-bold text-sm text-slate-900">{c.name}</div>
                  <div className="text-xs text-slate-500">{c.phone}{c.tcNo ? ` • TC: ${c.tcNo}` : ''} • {c.type}</div>
                  {c.debtToCustomerTL > 0 && (
                    <div className="inline-flex mt-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                      Müşteriye Borcumuz: {formatTRY(c.debtToCustomerTL)}
                    </div>
                  )}
                </div>
                <div className="text-right">
                  <div className="text-xs font-bold text-emerald-700">+{formatTRY(c.totalBoughtTL)}</div>
                  <div className="text-[11px] text-rose-600">-{formatTRY(c.totalSoldToUsTL)}</div>
                </div>
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs text-slate-600">
                <span>{c.soldToUsList.length} alış • {c.boughtList.length} satış</span>
                <span className="font-semibold text-brand-600">Geçmişi Gör →</span>
              </div>
            </div>
          ))}
        </div>

        {/* CUSTOMER HISTORY MODAL (DOUBLE CLICK) */}
        <Modal
          open={!!activeDetail}
          onClose={() => setSelectedCustomer(null)}
          title={activeDetail ? `${activeDetail.name} — Müşteri Geçmişi` : ''}
          subtitle={activeDetail ? `${activeDetail.phone} • ${activeDetail.type}` : ''}
          size="xl"
        >
          {activeDetail && (
            <div className="space-y-5">
              {/* Mini KPI Row */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center">
                <div className="bg-brand-50 border border-brand-200 rounded-xl p-3">
                  <div className="text-[11px] text-brand-700 font-semibold">Bizden Aldığı</div>
                  <div className="text-base font-extrabold text-brand-900 mt-0.5">{activeDetail.boughtList.length} Cihaz</div>
                  <div className="text-[11px] text-brand-700">{formatTRY(activeDetail.totalBoughtTL)}</div>
                </div>
                <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3">
                  <div className="text-[11px] text-emerald-700 font-semibold">Bize Sattığı</div>
                  <div className="text-base font-extrabold text-emerald-900 mt-0.5">{activeDetail.soldToUsList.length} Cihaz</div>
                  <div className="text-[11px] text-emerald-700">{formatTRY(activeDetail.totalSoldToUsTL)}</div>
                </div>
                <div className="bg-rose-50 border border-rose-200 rounded-xl p-3">
                  <div className="text-[11px] text-rose-700 font-semibold">İade Kaydı</div>
                  <div className="text-base font-extrabold text-rose-900 mt-0.5">{activeDetail.returnList.length} Adet</div>
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                  <div className="text-[11px] text-slate-500 font-semibold">
                    {activeDetail.debtToCustomerTL > 0 ? 'Müşteriye Borcumuz' : 'Toplam Hacim'}
                  </div>
                  <div className={`text-base font-extrabold mt-0.5 ${activeDetail.debtToCustomerTL > 0 ? 'text-amber-700' : 'text-slate-800'}`}>
                    {activeDetail.debtToCustomerTL > 0 ? formatTRY(activeDetail.debtToCustomerTL) : formatTRY(activeDetail.totalVolumeTL)}
                  </div>
                </div>
              </div>

              {/* Bizden Aldığı Cihazlar */}
              <div>
                <h4 className="text-xs font-bold uppercase text-brand-700 mb-2">Bizden Aldığı Cihazlar ({activeDetail.boughtList.length})</h4>
                {activeDetail.boughtList.length === 0 ? (
                  <p className="text-xs text-slate-400 bg-slate-50 p-3 rounded-xl">Henüz satış kaydı yok.</p>
                ) : (
                  <div className="space-y-2">
                    {activeDetail.boughtList.map((s) => {
                      const dev = getDevice(s.deviceId);
                      return (
                        <div key={s.id} className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                          <div>
                            <div className="font-bold text-slate-900 text-sm">
                              {dev ? `${dev.brand} ${dev.model} (#${dev.stockCode})` : 'Cihaz'}
                            </div>
                            <div className="text-slate-600 mt-0.5">
                              {formatDateTimeTR(s.date)} • <span className="font-semibold text-brand-700">{getSaleMethodLabel(s.method)}</span>
                            </div>
                            <div className="text-slate-500 mt-0.5 space-x-2">
                              {s.cashAmountTL > 0 && <span>Nakit/Döviz: {formatCurrencyDetail(s.cashCurrency, s.cashQty, s.cashRate, s.cashAmountTL)}</span>}
                              {s.cardAmountTL > 0 && <span>Kart: {formatTRY(s.cardAmountTL)}</span>}
                              {s.tradeInDevices?.length > 0 && <span>Takas: {s.tradeInDevices.map((t) => t.label).join(', ')}</span>}
                            </div>
                          </div>
                          <div className="font-extrabold text-brand-700 text-sm shrink-0">{formatTRY(s.totalAmountTL)}</div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Bize Sattığı Cihazlar */}
              <div>
                <h4 className="text-xs font-bold uppercase text-emerald-700 mb-2">Bize Sattığı / Bıraktığı Cihazlar ({activeDetail.soldToUsList.length})</h4>
                {activeDetail.soldToUsList.length === 0 ? (
                  <p className="text-xs text-slate-400 bg-slate-50 p-3 rounded-xl">Henüz alış kaydı yok.</p>
                ) : (
                  <div className="space-y-2">
                    {activeDetail.soldToUsList.map((d) => (
                      <div key={d.id} className="p-3.5 rounded-xl border border-emerald-200 bg-emerald-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                        <div>
                          <div className="font-bold text-slate-900 text-sm">{d.brand} {d.model} (#{d.stockCode})</div>
                          <div className="text-slate-600 mt-0.5">
                            {formatDateTR(d.purchaseDate)} • <strong>{d.region} / {d.invoiceType}</strong> • IMEI: {d.imei}
                          </div>
                          <div className="text-emerald-800 font-semibold mt-0.5">
                            Alış Şekli: {formatCurrencyDetail(d.purchaseCurrency, d.purchaseQty, d.purchaseRate, d.purchasePriceTL)}
                          </div>
                        </div>
                        <span className="px-2.5 py-1 rounded-full bg-white border border-slate-200 font-semibold text-slate-700 self-start sm:self-center">
                          {d.status}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Bize Sattığı Aksesuarlar */}
              {activeDetail.soldAccessoriesList && activeDetail.soldAccessoriesList.length > 0 && (
                <div>
                  <h4 className="text-xs font-bold uppercase text-indigo-700 mb-2">Bize Sattığı Aksesuarlar ({activeDetail.soldAccessoriesList.length})</h4>
                  <div className="space-y-2">
                    {activeDetail.soldAccessoriesList.map((a) => (
                      <div key={a.id} className="p-3 rounded-xl border border-indigo-200 bg-indigo-50/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                        <div>
                          <div className="font-bold text-slate-900 text-sm">{a.name} ({a.category})</div>
                          <div className="text-slate-600 mt-0.5">
                            Uyumlu: {a.deviceBrand} {a.deviceModel} • Stok: {a.stock} adet • Birim Alış: {formatTRY(a.purchasePrice)}
                          </div>
                        </div>
                        <span className={`px-2.5 py-1 rounded-full font-bold self-start sm:self-center border ${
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

              {/* Borç & Ödeme Hareketleri */}
              {activeDetail.customerDebtPayments && activeDetail.customerDebtPayments.length > 0 && (
                <div>
                  <h4 className="text-xs font-bold uppercase text-amber-700 mb-2">Cari Borç & Ödeme Hareketleri ({activeDetail.customerDebtPayments.length})</h4>
                  <div className="space-y-2">
                    {activeDetail.customerDebtPayments.map((dp) => {
                      const isManualDebt = dp.accountId === 'manual_debt' || Number(dp.amountTL) < 0;
                      const absAmt = Math.abs(Number(dp.amountTL) || 0);
                      return (
                        <div
                          key={dp.id}
                          className={`p-3 rounded-xl border flex items-center justify-between text-xs ${
                            isManualDebt ? 'border-amber-200 bg-amber-50/60' : 'border-emerald-200 bg-emerald-50/50'
                          }`}
                        >
                          <div>
                            <div className="font-bold text-slate-900">
                              {isManualDebt ? 'Manuel Borç Eklendi' : 'Borç Ödemesi Yapıldı'}
                            </div>
                            <div className="text-slate-600">{formatDateTimeTR(dp.date)}{dp.note ? ` • ${dp.note}` : ''}</div>
                          </div>
                          <div className={`font-extrabold ${isManualDebt ? 'text-amber-800' : 'text-emerald-700'}`}>
                            {isManualDebt ? `+${formatTRY(absAmt)}` : `-${formatTRY(absAmt)}`}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* İade Kayıtları */}
              {activeDetail.returnList.length > 0 && (
                <div>
                  <h4 className="text-xs font-bold uppercase text-rose-700 mb-2">İade Kayıtları ({activeDetail.returnList.length})</h4>
                  <div className="space-y-2">
                    {activeDetail.returnList.map((r) => {
                      const dev = getDevice(r.deviceId);
                      return (
                        <div key={r.id} className="p-3 rounded-xl border border-rose-200 bg-rose-50/50 flex items-center justify-between text-xs">
                          <div>
                            <div className="font-bold text-slate-900">{dev ? `${dev.brand} ${dev.model}` : 'Cihaz'}</div>
                            <div className="text-slate-600">{formatDateTimeTR(r.date)} • {r.returnMethod} • {r.reason}</div>
                          </div>
                          <div className="font-bold text-rose-700">{formatTRY(r.amountTL)}</div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </Modal>

        {/* ADD / EDIT CUSTOMER MODAL */}
        <Modal
          open={formOpen}
          onClose={() => { if (!saving) setFormOpen(false); }}
          dismissible={!saving}
          title={editingId ? 'Müşteri Bilgilerini Düzenle' : 'Yeni Müşteri Ekle'}
        >
          <form onSubmit={handleSubmit} className="space-y-3">
            {formError && (
              <div className="bg-rose-50 border border-rose-300 text-rose-700 text-xs font-semibold px-3.5 py-2.5 rounded-xl">
                ⚠ {formError}
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Ad Soyad / Firma Ünvanı *</label>
                <input
                  required
                  disabled={saving}
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Örn: Ahmet Yılmaz veya Yıldız GSM"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-brand-500 focus:outline-none disabled:bg-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">T.C. Kimlik No (11 Hane)</label>
                <input
                  disabled={saving}
                  value={form.tcNo}
                  onChange={(e) => {
                    setFormError('');
                    setForm({ ...form, tcNo: normalizeTcNo(e.target.value) });
                  }}
                  placeholder="Örn: 12345678901"
                  maxLength="11"
                  inputMode="numeric"
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-xl focus:ring-2 focus:ring-brand-500 focus:outline-none disabled:bg-slate-100"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Telefon *</label>
                <input
                  required
                  disabled={saving}
                  value={form.phone}
                  onChange={(e) => {
                    setFormError('');
                    setForm({ ...form, phone: formatPhoneTR(e.target.value) });
                  }}
                  placeholder="0505 712 88 31"
                  maxLength="14"
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-xl focus:ring-2 focus:ring-brand-500 focus:outline-none disabled:bg-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Müşteri Tipi</label>
                <select
                  disabled={saving}
                  value={form.type}
                  onChange={(e) => setForm({ ...form, type: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl bg-white disabled:bg-slate-100"
                >
                  <option>Bireysel</option>
                  <option>Esnaf / Toptancı</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Not</label>
              <input
                disabled={saving}
                value={form.note}
                onChange={(e) => setForm({ ...form, note: e.target.value })}
                placeholder="Müşteri hakkında not..."
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl disabled:bg-slate-100"
              />
            </div>
            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button type="button" disabled={saving} onClick={() => setFormOpen(false)} className="px-4 py-2 text-xs font-semibold rounded-xl border border-slate-200 disabled:opacity-50">Vazgeç</button>
              <button type="submit" disabled={saving} className="inline-flex items-center gap-2 px-5 py-2 text-xs font-semibold rounded-xl bg-brand-600 text-white hover:bg-brand-700 disabled:opacity-70">
                {saving && <Spinner className="w-3.5 h-3.5 text-white" />}
                <span>{saving ? 'Kontrol ediliyor...' : (editingId ? 'Güncelle' : 'Müşteriyi Kaydet')}</span>
              </button>
            </div>
          </form>
        </Modal>

        {/* PAY CUSTOMER DEBT MODAL */}
        <Modal
          open={!!payDebtCustomer}
          onClose={() => setPayDebtCustomer(null)}
          title={payDebtCustomer ? `${payDebtCustomer.name} — Borç Ödemesi` : 'Borç Öde'}
          subtitle={payDebtCustomer ? `Mevcut Borcumuz: ${formatTRY(payDebtCustomer.debtToCustomerTL)}` : ''}
        >
          {payDebtCustomer && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!onPayCustomerDebt) return;
                const amt = Number(debtPayForm.amountTL) || 0;
                if (amt <= 0) return;
                if (window.App.confirm) {
                  const accName = accounts.find((a) => a.id === debtPayForm.accountId)?.name || '-';
                  const ok = await window.App.confirm({
                    title: 'Borç Ödemesini Onayla',
                    message: 'Ödeme tutarı seçili hesaptan düşülecek ve müşteri borcu kapatılacaktır.',
                    confirmText: 'Ödemeyi Onayla',
                    details: [
                      { label: 'Müşteri', value: payDebtCustomer.name },
                      { label: 'Hesap / Kart', value: accName },
                      { label: 'Ödeme Tutarı', value: formatTRY(amt) },
                    ],
                  });
                  if (!ok) return;
                }
                onPayCustomerDebt({
                  customerId: payDebtCustomer.id,
                  accountId: debtPayForm.accountId,
                  amountTL: amt,
                  note: debtPayForm.note.trim(),
                });
                setPayDebtCustomer(null);
              }}
              className="space-y-3"
            >
              <div className="bg-rose-50/50 border border-rose-200 rounded-xl p-3 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-bold text-rose-900">Ödeme Hangi Kasa / Karttan ÇIKACAK? *</label>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-rose-100 text-rose-700 border border-rose-300">
                    ↓ PARA ÇIKIŞI (-)
                  </span>
                </div>
                <select
                  required
                  value={debtPayForm.accountId}
                  onChange={(e) => setDebtPayForm({ ...debtPayForm, accountId: e.target.value })}
                  className="w-full px-3 py-2 text-sm bg-white border border-rose-200 rounded-xl"
                >
                  {accounts.filter((a) => !a.deletedAt).map((a) => (
                    <option key={a.id} value={a.id}>↓ {a.name} — Para Çıkışı ({formatTRY(a.balance)})</option>
                  ))}
                </select>
                <div className="text-[11px] text-rose-800">↓ Girilen tutar bu hesaptan düşülüp müşteri borcu kapatılır.</div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Ödenecek Tutar (₺) *</label>
                <input
                  type="number"
                  min="1"
                  max={payDebtCustomer.debtToCustomerTL}
                  required
                  value={debtPayForm.amountTL}
                  onChange={(e) => setDebtPayForm({ ...debtPayForm, amountTL: e.target.value })}
                  className="w-full px-3 py-2 text-sm font-bold border border-slate-300 rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Açıklama</label>
                <input
                  value={debtPayForm.note}
                  onChange={(e) => setDebtPayForm({ ...debtPayForm, note: e.target.value })}
                  placeholder="Örn: Geri alım borcu nakit kapatıldı"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button type="button" onClick={() => setPayDebtCustomer(null)} className="px-4 py-2 text-xs font-semibold rounded-xl border border-slate-200">Vazgeç</button>
                <button type="submit" className="px-5 py-2 text-xs font-bold rounded-xl bg-amber-600 text-white hover:bg-amber-700">Ödemeyi Kaydet & Borcu Düş</button>
              </div>
            </form>
          )}
        </Modal>

        {/* ADD MANUAL DEBT MODAL (CARİYE BORÇ EKLE) */}
        <Modal
          open={!!addDebtCustomer}
          onClose={() => setAddDebtCustomer(null)}
          title={addDebtCustomer?.name ? `${addDebtCustomer.name} — Borç Ekle` : 'Cariye Borç Ekle'}
          subtitle="Müşteriye olan borcumuzu manuel olarak ekler (kasadan para çıkmaz)"
        >
          {addDebtCustomer && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!onAddCustomerDebt) return;
                const cid = debtAddForm.customerId || addDebtCustomer.id;
                const amt = Number(debtAddForm.amountTL) || 0;
                if (!cid || amt <= 0) return;
                const targetCust = customers.find((x) => x.id === cid);
                if (window.App.confirm) {
                  const ok = await window.App.confirm({
                    title: 'Cariye Borç Eklemeyi Onayla',
                    message: 'Bu tutar müşteriye olan borcumuz olarak işlenecektir (kasa/kart bakiyesi etkilenmez).',
                    confirmText: 'Borç Ekle',
                    tone: 'rose',
                    details: [
                      { label: 'Müşteri', value: targetCust?.name || addDebtCustomer.name || '-' },
                      { label: 'Eklenecek Borç', value: formatTRY(amt) },
                      ...(debtAddForm.note.trim() ? [{ label: 'Açıklama', value: debtAddForm.note.trim() }] : []),
                    ],
                  });
                  if (!ok) return;
                }
                onAddCustomerDebt({
                  customerId: cid,
                  amountTL: amt,
                  note: debtAddForm.note.trim(),
                });
                setAddDebtCustomer(null);
              }}
              className="space-y-3"
            >
              {!addDebtCustomer.id && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Müşteri / Cari Seçin *</label>
                  <select
                    required
                    value={debtAddForm.customerId}
                    onChange={(e) => setDebtAddForm({ ...debtAddForm, customerId: e.target.value })}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-xl"
                  >
                    <option value="">Müşteri seçiniz...</option>
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>{c.name} ({c.phone})</option>
                    ))}
                  </select>
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Eklenecek Borç Tutarı (₺) *</label>
                <input
                  type="number"
                  min="1"
                  required
                  autoFocus
                  value={debtAddForm.amountTL}
                  onChange={(e) => setDebtAddForm({ ...debtAddForm, amountTL: e.target.value })}
                  placeholder="Örn: 15000"
                  className="w-full px-3 py-2 text-sm font-bold border border-slate-300 rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Açıklama *</label>
                <input
                  required
                  value={debtAddForm.note}
                  onChange={(e) => setDebtAddForm({ ...debtAddForm, note: e.target.value })}
                  placeholder="Örn: Eski hesap devri / parça borcu / toptancı bakiyesi"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button type="button" onClick={() => setAddDebtCustomer(null)} className="px-4 py-2 text-xs font-semibold rounded-xl border border-slate-200">Vazgeç</button>
                <button type="submit" className="px-5 py-2 text-xs font-bold rounded-xl bg-rose-600 text-white hover:bg-rose-700">Borcu Kaydet</button>
              </div>
            </form>
          )}
        </Modal>
      </div>
    );
  }

  window.App.Pages = window.App.Pages || {};
  window.App.Pages.CustomersPage = CustomersPage;
})();
