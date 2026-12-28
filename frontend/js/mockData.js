(function () {
  const initialCustomers = [];

  // Sistemin yerleşik ana nakit kasası 0 ₺ ile başlar; banka ve kredi kartları manuel tanımlanır.
  const initialAccounts = [
    {
      id: 'acc-merkez',
      name: 'Merkez Kasa',
      bankName: 'Nakit Kasa',
      type: 'merkez_kasa',
      cardNumber: 'NAKİT KASA',
      defaultEftFee: 0,
      balance: 0,
      lastMonthBalance: 0,
      monthIn: 0,
      monthOut: 0,
      color: 'from-brand-800 to-brand-600',
    },
  ];

  const initialDevices = [];
  const initialAccessories = [];
  const initialSales = [];
  const initialReturns = [];
  const initialVirmans = [];
  const initialExpenses = [];
  const initialAccessorySales = [];
  const initialLogs = [];

  const initialCatalog = {
    brands: [],
    models: [],
    colors: [],
    rams: [],
    storages: [],
    accessoryCategories: [],
    expenseTypes: [],
    banks: [
      'Ziraat Bankası',
      'Garanti BBVA',
      'Türkiye İş Bankası',
      'Yapı Kredi',
      'Akbank',
      'QNB Finansbank',
      'Halkbank',
      'VakıfBank',
      'DenizBank',
      'TEB',
      'ING',
      'Enpara',
      'Kuveyt Türk',
      'Albaraka Türk',
      'Türkiye Finans',
      'Papara',
    ],
  };

  window.App.MockData = {
    initialCatalog,
    initialExpenses,
    initialAccessorySales,
    initialCustomers,
    initialAccounts,
    initialDevices,
    initialAccessories,
    initialSales,
    initialReturns,
    initialVirmans,
    initialLogs,
  };
})();
