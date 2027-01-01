(function () {
  const CURRENCY_LABELS = {
    TL: { code: 'TL', symbol: '₺', name: 'Türk Lirası', unit: 'TL' },
    USD: { code: 'USD', symbol: '$', name: 'Amerikan Doları', unit: 'USD' },
    EUR: { code: 'EUR', symbol: '€', name: 'Euro', unit: 'EUR' },
    ALTIN: { code: 'ALTIN', symbol: 'gr', name: 'Altın (Gram)', unit: 'gr Altın' },
  };

  const SALE_METHODS = [
    { id: 'nakit', label: 'Nakit', hasCash: true, hasCard: false, tradeInCount: 0 },
    { id: 'nakit+kart', label: 'Nakit + Kart', hasCash: true, hasCard: true, tradeInCount: 0 },
    { id: 'nakit+cihaz', label: 'Nakit + Cihaz', hasCash: true, hasCard: false, tradeInCount: 1 },
    { id: 'kart', label: 'Kart', hasCash: false, hasCard: true, tradeInCount: 0 },
    { id: 'nakit+cihaz+kart', label: 'Nakit + Cihaz + Kart', hasCash: true, hasCard: true, tradeInCount: 1 },
    { id: 'cihaz+kart', label: 'Cihaz + Kart', hasCash: false, hasCard: true, tradeInCount: 1 },
    { id: 'cihaz+cihaz', label: 'Cihaz + Cihaz', hasCash: false, hasCard: false, tradeInCount: 2 },
  ];

  const RETURN_METHODS = [
    'Nakit İade (Merkez Kasa)',
    'Banka / Kart İadesi',
    'Cariye Alacak Kaydı',
    'Cihaz Değişimi',
    'Döviz / Altın İadesi',
  ];

  const DEVICE_REGIONS = [
    { id: 'Yurt İçi', label: 'Yurt İçi' },
    { id: 'Yurt Dışı', label: 'Yurt Dışı' },
  ];

  const DEVICE_INVOICE_TYPES = [
    { id: 'AF', label: 'AF' },
    { id: 'MF', label: 'MF' },
    { id: 'Eski Pasaport Kayıtlı', label: 'Eski Pasaport Kayıtlı' },
  ];

  function formatTRY(amount) {
    const num = Number(amount) || 0;
    return new Intl.NumberFormat('tr-TR', {
      style: 'currency',
      currency: 'TRY',
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    }).format(num);
  }

  function parseAmount(val) {
    if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
    const cleaned = String(val ?? '').trim().replace(',', '.');
    const n = parseFloat(cleaned);
    return Number.isFinite(n) ? n : 0;
  }

  function normalizeTcNo(raw) {
    return String(raw || '').replace(/\D/g, '').slice(0, 11);
  }

  function formatNumber(val, decimals = 2) {
    const num = Number(val) || 0;
    return new Intl.NumberFormat('tr-TR', {
      minimumFractionDigits: decimals === 0 ? 0 : 0,
      maximumFractionDigits: decimals,
    }).format(num);
  }

  function formatDateTR(isoStr) {
    if (!isoStr) return '-';
    const d = new Date(isoStr);
    if (isNaN(d.getTime())) return isoStr;
    return d.toLocaleDateString('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric' });
  }

  function formatDateTimeTR(isoStr) {
    if (!isoStr) return '-';
    const d = new Date(isoStr);
    if (isNaN(d.getTime())) return isoStr;
    return d.toLocaleString('tr-TR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  function formatCurrencyDetail(currency, quantity, rate, totalTL) {
    const c = currency || 'TL';
    const tl = totalTL != null ? totalTL : (Number(quantity) || 0) * (Number(rate) || 1);
    if (c === 'TL') return formatTRY(tl);
    const info = CURRENCY_LABELS[c] || { unit: c };
    return `${formatNumber(quantity, 2)} ${info.unit} × ${formatNumber(rate, 2)} ₺ = ${formatTRY(tl)}`;
  }

  // IMEI (or Serial No) last 4 -> 5 -> 6 digits collision-free stock code generator
  function generateStockCode(imeiOrSerial, existingDevices, excludeId = null) {
    const clean = String(imeiOrSerial || '').replace(/[^a-zA-Z0-9]/g, '');
    if (clean.length < 4) {
      return { code: '', digits: 0, collisionNote: '' };
    }
    const usedCodes = new Set(
      (existingDevices || [])
        .filter((d) => d.id !== excludeId)
        .map((d) => String(d.stockCode || '').toUpperCase())
    );

    const last4 = clean.slice(-4).toUpperCase();
    if (!usedCodes.has(last4)) {
      return { code: last4, digits: 4, collisionNote: 'IMEI son 4 hane (uygun)' };
    }

    if (clean.length >= 5) {
      const last5 = clean.slice(-5).toUpperCase();
      if (!usedCodes.has(last5)) {
        return { code: last5, digits: 5, collisionNote: `Son 4 hane (${last4}) çakıştı → son 5 hane atandı` };
      }
    }

    if (clean.length >= 6) {
      const last6 = clean.slice(-6).toUpperCase();
      if (!usedCodes.has(last6)) {
        return { code: last6, digits: 6, collisionNote: `Son 4 ve 5 hane çakıştı → son 6 hane atandı` };
      }
      return { code: last6, digits: 6, collisionNote: `Son 6 hane de mevcut, lütfen IMEI kontrol edin` };
    }

    return { code: last4, digits: 4, collisionNote: 'Kısa kod' };
  }

  // Calculate remaining warranty for iPhones/iPads
  function calcRemainingWarranty(endDateStr) {
    if (!endDateStr) return { text: 'Garanti Yok', days: -1, status: 'none' };
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const end = new Date(endDateStr + 'T00:00:00');
    const diffDays = Math.ceil((end - today) / (1000 * 60 * 60 * 24));
    if (diffDays < 0) return { text: 'Garantisi Bitmiş', days: diffDays, status: 'expired' };
    if (diffDays === 0) return { text: 'Bugün Bitiyor', days: 0, status: 'warning' };
    const months = Math.floor(diffDays / 30);
    const remDays = diffDays % 30;
    const text = months > 0 ? `${months} ay ${remDays} gün kaldı` : `${diffDays} gün kaldı`;
    return { text, days: diffDays, status: diffDays <= 45 ? 'warning' : 'active' };
  }

  function getLocalTodayISO() {
    const now = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  }

  function isInPeriod(dateStr, period) {
    if (!period || period === 'all') return true;
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return true;

    // Custom manual date range: { type: 'custom', start: 'YYYY-MM-DD', end: 'YYYY-MM-DD' }
    if (typeof period === 'object' && period.type === 'custom') {
      if (period.start) {
        const startD = new Date(period.start + 'T00:00:00');
        if (!isNaN(startD.getTime()) && d < startD) return false;
      }
      if (period.end) {
        const endD = new Date(period.end + 'T23:59:59.999');
        if (!isNaN(endD.getTime()) && d > endD) return false;
      }
      return true;
    }

    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

    if (period === 'daily') {
      return d >= startOfToday && d <= endOfToday;
    }
    if (period === 'weekly') {
      const startOfWeek = new Date(startOfToday);
      startOfWeek.setDate(startOfWeek.getDate() - 6);
      return d >= startOfWeek && d <= endOfToday;
    }
    if (period === 'monthly') {
      const startOfMonthRange = new Date(startOfToday);
      startOfMonthRange.setDate(startOfMonthRange.getDate() - 29);
      return d >= startOfMonthRange && d <= endOfToday;
    }
    return true;
  }

  function getPeriodLabel(period) {
    if (typeof period === 'object' && period?.type === 'custom') {
      const s = period.start ? formatDateTR(period.start) : '...';
      const e = period.end ? formatDateTR(period.end) : '...';
      return `${s} - ${e}`;
    }
    if (period === 'daily') return 'Günlük';
    if (period === 'weekly') return 'Haftalık';
    if (period === 'monthly') return 'Aylık';
    return 'Tümü';
  }

  function getBatteryBadgeClass(pct) {
    const n = Number(pct);
    if (!n) return 'bg-slate-100 text-slate-600';
    if (n >= 90) return 'bg-emerald-50 text-emerald-700 border border-emerald-200';
    if (n >= 80) return 'bg-amber-50 text-amber-700 border border-amber-200';
    return 'bg-rose-50 text-rose-700 border border-rose-200';
  }

  function getStatusBadgeClass(status) {
    switch (status) {
      case 'Stokta': return 'bg-emerald-50 text-emerald-700 border border-emerald-200';
      case 'Satıldı': return 'bg-blue-50 text-blue-700 border border-blue-200';
      case 'İade': return 'bg-rose-50 text-rose-700 border border-rose-200';
      case 'Rezerve': return 'bg-amber-50 text-amber-700 border border-amber-200';
      default: return 'bg-slate-100 text-slate-700 border border-slate-200';
    }
  }

  function getSaleMethodLabel(id) {
    const found = SALE_METHODS.find((m) => m.id === id);
    return found ? found.label : id;
  }

  // Normalize Turkish mobile phone digits to max 11 digits starting with 0 (e.g. 05057128831)
  function normalizePhoneDigits(raw) {
    let digits = String(raw || '').replace(/\D/g, '');
    if (digits.startsWith('90') && digits.length >= 12) {
      digits = '0' + digits.slice(2);
    } else if (digits.length > 0 && digits[0] === '5') {
      digits = '0' + digits;
    }
    return digits.slice(0, 11);
  }

  // Format phone live as "0505 712 88 31"
  function formatPhoneTR(raw) {
    const d = normalizePhoneDigits(raw);
    if (!d) return '';
    const p1 = d.slice(0, 4);
    const p2 = d.slice(4, 7);
    const p3 = d.slice(7, 9);
    const p4 = d.slice(9, 11);
    return [p1, p2, p3, p4].filter(Boolean).join(' ');
  }

  function findCustomerByPhone(customers, phone, excludeId = null) {
    const target = normalizePhoneDigits(phone);
    if (target.length < 10) return null;
    return (customers || []).find(
      (c) => c.id !== excludeId && normalizePhoneDigits(c.phone) === target
    ) || null;
  }

  // Calculate days until next monthly credit card due day (1-31)
  function getDaysUntilDueDay(dueDay) {
    const dayNum = Number(dueDay);
    if (!dayNum || dayNum < 1 || dayNum > 31) return null;
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    let target = new Date(now.getFullYear(), now.getMonth(), Math.min(dayNum, 28));
    if (dayNum >= 29) {
      const lastOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
      target = new Date(now.getFullYear(), now.getMonth(), Math.min(dayNum, lastOfMonth));
    }
    if (target < todayStart) {
      const lastOfNext = new Date(now.getFullYear(), now.getMonth() + 2, 0).getDate();
      target = new Date(now.getFullYear(), now.getMonth() + 1, Math.min(dayNum, lastOfNext));
    }
    const diffDays = Math.round((target - todayStart) / (1000 * 60 * 60 * 24));
    return {
      daysLeft: diffDays,
      targetDateStr: target.toLocaleDateString('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric' }),
    };
  }

  window.App.Utils = {
    CURRENCY_LABELS,
    SALE_METHODS,
    RETURN_METHODS,
    DEVICE_REGIONS,
    DEVICE_INVOICE_TYPES,
    formatTRY,
    parseAmount,
    normalizeTcNo,
    getLocalTodayISO,
    formatNumber,
    formatDateTR,
    formatDateTimeTR,
    formatCurrencyDetail,
    generateStockCode,
    calcRemainingWarranty,
    isInPeriod,
    getPeriodLabel,
    getBatteryBadgeClass,
    getStatusBadgeClass,
    getSaleMethodLabel,
    normalizePhoneDigits,
    formatPhoneTR,
    findCustomerByPhone,
    getDaysUntilDueDay,
    REF_TODAY_ISO: '2026-12-26',
  };
})();
