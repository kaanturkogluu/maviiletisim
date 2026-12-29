<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

class StressTest100kSeeder extends Seeder
{
    /**
     * 100.000+ gerçekçi telefoncu test kaydını chunked bulk insert ile ~5-10 saniyede MySQL'e yazar.
     *
     * Çalıştırma:
     *   php artisan db:seed --class=StressTest100kSeeder
     *
     * Sadece fake kayıtları temizleme (gerçek verilere dokunmaz):
     *   php artisan tinker --execute="foreach(['customers','devices','accessories','sales','device_returns','accessory_sales','virmans','expenses','activity_logs'] as \$t) DB::table(\$t)->where('id','like','fake-%')->delete();"
     */
    public function run(): void
    {
        DB::disableQueryLog();
        $faker = fake('tr_TR');
        $now = now();
        $start = microtime(true);

        $this->command?->info('100.000 kayıtlık performans/stres test verisi üretiliyor...');

        // 1. Hesaplar / Kartlar (Merkez Kasa + 4 Banka/Kredi Kartı)
        $accountIds = ['acc-merkez', 'fake-acc-ziraat', 'fake-acc-garanti', 'fake-acc-isbank', 'fake-acc-kredi'];
        $accounts = [
            ['id' => 'acc-merkez', 'name' => 'Merkez Kasa', 'bank_name' => 'Nakit Kasa', 'type' => 'merkez_kasa', 'card_number' => 'NAKİT KASA', 'default_eft_fee' => 0, 'balance' => 450000, 'last_month_balance' => 380000, 'credit_limit' => null, 'statement_day' => null, 'due_day' => null, 'month_in' => 920000, 'month_out' => 470000, 'color' => 'from-brand-800 to-brand-600', 'deleted_at' => null, 'created_at' => $now, 'updated_at' => $now],
            ['id' => 'fake-acc-ziraat', 'name' => 'Ziraat POS', 'bank_name' => 'Ziraat Bankası', 'type' => 'banka', 'card_number' => '•••• 4512', 'default_eft_fee' => 6.50, 'balance' => 320000, 'last_month_balance' => 250000, 'credit_limit' => null, 'statement_day' => null, 'due_day' => null, 'month_in' => 540000, 'month_out' => 220000, 'color' => 'from-rose-700 to-rose-500', 'deleted_at' => null, 'created_at' => $now, 'updated_at' => $now],
            ['id' => 'fake-acc-garanti', 'name' => 'Garanti Ticari', 'bank_name' => 'Garanti BBVA', 'type' => 'banka', 'card_number' => '•••• 8821', 'default_eft_fee' => 8.50, 'balance' => 275000, 'last_month_balance' => 210000, 'credit_limit' => null, 'statement_day' => null, 'due_day' => null, 'month_in' => 410000, 'month_out' => 135000, 'color' => 'from-emerald-700 to-emerald-500', 'deleted_at' => null, 'created_at' => $now, 'updated_at' => $now],
            ['id' => 'fake-acc-isbank', 'name' => 'İş Bankası POS', 'bank_name' => 'Türkiye İş Bankası', 'type' => 'banka', 'card_number' => '•••• 1903', 'default_eft_fee' => 7.00, 'balance' => 190000, 'last_month_balance' => 160000, 'credit_limit' => null, 'statement_day' => null, 'due_day' => null, 'month_in' => 310000, 'month_out' => 120000, 'color' => 'from-slate-800 to-blue-800', 'deleted_at' => null, 'created_at' => $now, 'updated_at' => $now],
            ['id' => 'fake-acc-kredi', 'name' => 'QNB Ticari Kart', 'bank_name' => 'QNB Finansbank', 'type' => 'kredi_karti', 'card_number' => '•••• 7734', 'default_eft_fee' => 15.00, 'balance' => -85000, 'last_month_balance' => -40000, 'credit_limit' => 500000, 'statement_day' => 15, 'due_day' => 25, 'month_in' => 40000, 'month_out' => 85000, 'color' => 'from-purple-800 to-indigo-600', 'deleted_at' => null, 'created_at' => $now, 'updated_at' => $now],
        ];
        DB::table('accounts')->upsert($accounts, ['id'], ['name', 'balance', 'updated_at']);

        // 2. 10.000 Müşteri
        $customerCount = 10000;
        $batch = [];
        for ($i = 1; $i <= $customerCount; $i++) {
            $p = sprintf('05%02d %03d %02d %02d', rand(30, 59), rand(100, 999), rand(10, 99), rand(10, 99));
            $batch[] = [
                'id' => "fake-c-{$i}",
                'name' => $faker->name(),
                'tc_no' => (string) rand(10000000000, 99999999999),
                'phone' => $p,
                'type' => ($i % 5 === 0) ? 'Esnaf / Toptancı' : 'Bireysel',
                'note' => ($i % 7 === 0) ? 'Düzenli müşteri' : '',
                'debt_to_customer_tl' => 0,
                'deleted_at' => null,
                'created_at' => $now,
                'updated_at' => $now,
            ];
            if (count($batch) === 1000) {
                DB::table('customers')->upsert($batch, ['id'], ['name', 'updated_at']);
                $batch = [];
            }
        }
        if ($batch) {
            DB::table('customers')->upsert($batch, ['id'], ['name', 'updated_at']);
        }
        $this->command?->info("✓ {$customerCount} müşteri eklendi.");

        // 3. 40.000 Cihaz (35.000 Telefon + 5.000 Tablet — ilk 30.000 Satıldı, son 10.000 Stokta)
        $deviceCount = 40000;
        $soldCount = 30000;
        $phoneCatalog = [
            ['iPhone', 'Apple', 'iPhone 17 Pro Max', 72000, 84000],
            ['iPhone', 'Apple', 'iPhone 16 Pro', 58000, 68000],
            ['iPhone', 'Apple', 'iPhone 15 Pro Max', 48000, 56000],
            ['iPhone', 'Apple', 'iPhone 14', 28000, 34000],
            ['Android', 'Samsung', 'Galaxy S25 Ultra', 54000, 63000],
            ['Android', 'Samsung', 'Galaxy A55', 14500, 17800],
            ['Android', 'Xiaomi', 'Redmi Note 14 Pro', 13500, 16900],
            ['Android', 'Xiaomi', '14T Pro', 26000, 31500],
        ];
        $tabletCatalog = [
            ['iPhone', 'Apple', 'iPad Air M2', 22000, 27500],
            ['Android', 'Samsung', 'Galaxy Tab S9 FE', 12500, 15900],
            ['Android', 'Samsung', 'Galaxy Tab A9+', 6500, 8500],
        ];
        $colors = ['Siyah', 'Beyaz', 'Mavi', 'Titanyum', 'Gri', 'Yeşil'];
        $storages = ['128 GB', '256 GB', '512 GB', '1 TB'];
        $rams = ['6 GB', '8 GB', '12 GB', '16 GB'];

        $batch = [];
        for ($i = 1; $i <= $deviceCount; $i++) {
            $isTablet = $i > 35000;
            $spec = $isTablet
                ? $tabletCatalog[$i % count($tabletCatalog)]
                : $phoneCatalog[$i % count($phoneCatalog)];
            [$platform, $brand, $model, $buyPrice, $sellPrice] = $spec;

            $imei = $isTablet ? '' : sprintf('35%013d', 1000000000000 + $i);
            $serial = sprintf('SN%010d', $i);
            $stockCode = str_pad((string) ($i % 1000000), 6, '0', STR_PAD_LEFT);
            $custId = 'fake-c-' . rand(1, $customerCount);
            $daysAgo = rand(0, 365);
            $pDate = now()->subDays($daysAgo)->toIso8601String();

            $batch[] = [
                'id' => "fake-d-{$i}",
                'category' => $isTablet ? 'tablet' : 'telefon',
                'platform' => $platform,
                'brand' => $brand,
                'model' => $model,
                'ram' => $platform === 'Android' ? $rams[$i % count($rams)] : '',
                'storage' => $storages[$i % count($storages)],
                'color' => $colors[$i % count($colors)],
                'imei' => $imei,
                'imei2' => '',
                'serial_no' => $serial,
                'stock_code' => $stockCode,
                'condition' => ($i % 3 === 0) ? 'Sıfır' : 'İkinci El',
                'region' => ($i % 4 === 0) ? 'Yurt Dışı' : 'Yurt İçi',
                'invoice_type' => ($i % 2 === 0) ? 'AF' : 'MF',
                'battery_health' => $platform === 'iPhone' ? rand(82, 100) : null,
                'warranty_end' => $platform === 'iPhone' ? now()->addMonths(rand(1, 20))->format('Y-m-d') : null,
                'status' => $i <= $soldCount ? 'Satıldı' : 'Stokta',
                'purchased_from_id' => $custId,
                'purchase_payment_account_id' => $accountIds[$i % 4],
                'purchase_currency' => 'TL',
                'purchase_qty' => 1,
                'purchase_rate' => $buyPrice,
                'purchase_price_tl' => $buyPrice,
                'sale_price_tl' => $sellPrice,
                'purchase_date' => $pDate,
                'notes' => json_encode([]),
                'note' => '',
                'purchase_history' => json_encode([]),
                'deleted_at' => null,
                'created_at' => $now,
                'updated_at' => $now,
            ];

            if (count($batch) === 1000) {
                DB::table('devices')->upsert($batch, ['id'], ['status', 'updated_at']);
                $batch = [];
            }
        }
        if ($batch) {
            DB::table('devices')->upsert($batch, ['id'], ['status', 'updated_at']);
        }
        $this->command?->info("✓ {$deviceCount} cihaz (35.000 telefon + 5.000 tablet) eklendi.");

        // 4. 1.000 Aksesuar
        $accCount = 1000;
        $accCats = ['Kılıf', 'Ekran Koruyucu', 'Kamera Lens', 'Şarj Aleti', 'Kablo', 'Kulaklık', 'Powerbank'];
        $batch = [];
        for ($i = 1; $i <= $accCount; $i++) {
            $cat = $accCats[$i % count($accCats)];
            $cost = rand(40, 450);
            $batch[] = [
                'id' => "fake-a-{$i}",
                'device_platform' => ($i % 2 === 0) ? 'iPhone' : 'Android',
                'device_brand' => ($i % 2 === 0) ? 'Apple' : 'Samsung',
                'device_model' => ($i % 2 === 0) ? 'iPhone 16 Pro' : 'Galaxy S25 Ultra',
                'barcode' => '869' . str_pad((string) $i, 10, '0', STR_PAD_LEFT),
                'name' => "{$cat} Model #{$i}",
                'category' => $cat,
                'stock' => ($i % 20 === 0) ? rand(0, 3) : rand(6, 50),
                'min_stock' => 5,
                'purchase_price' => $cost,
                'sale_price' => (int) round($cost * 2.2),
                'deleted_at' => null,
                'created_at' => $now,
                'updated_at' => $now,
            ];
        }
        DB::table('accessories')->upsert($batch, ['id'], ['stock', 'updated_at']);
        $this->command?->info("✓ {$accCount} aksesuar eklendi.");

        // 5. 30.000 Satış
        $methods = [
            ['nakit', 'Nakit'],
            ['kart', 'Kart'],
            ['nakit+kart', 'Nakit + Kart'],
            ['nakit+cihaz', 'Nakit + Cihaz'],
        ];
        $batch = [];
        for ($i = 1; $i <= $soldCount; $i++) {
            [$mId, $mLabel] = $methods[$i % count($methods)];
            $spec = $phoneCatalog[$i % count($phoneCatalog)];
            $cost = $spec[3];
            $total = $spec[4];
            $cash = $mId === 'nakit' ? $total : ($mId === 'nakit+kart' ? (int) ($total / 2) : ($mId === 'nakit+cihaz' ? (int) ($total * 0.6) : 0));
            $card = $mId === 'kart' ? $total : ($mId === 'nakit+kart' ? ($total - $cash) : 0);
            $cardAcc = $card > 0 ? $accountIds[1 + ($i % 3)] : '';

            $batch[] = [
                'id' => "fake-s-{$i}",
                'date' => now()->subDays(rand(0, 365))->toIso8601String(),
                'customer_id' => 'fake-c-' . rand(1, $customerCount),
                'device_id' => "fake-d-{$i}",
                'method' => $mId,
                'method_label' => $mLabel,
                'total_amount_tl' => $total,
                'purchase_cost_tl' => $cost,
                'cash_amount_tl' => $cash,
                'cash_currency' => 'TL',
                'cash_qty' => $cash > 0 ? 1 : 0,
                'cash_rate' => $cash,
                'cash_payments' => json_encode($cash > 0 ? [['currency' => 'TL', 'qty' => 1, 'rate' => $cash, 'totalTL' => $cash]] : []),
                'card_amount_tl' => $card,
                'card_account_id' => $cardAcc,
                'card_payments' => json_encode($card > 0 ? [['accountId' => $cardAcc, 'amountTL' => $card]] : []),
                'trade_in_devices' => json_encode([]),
                'gift_accessories' => json_encode([]),
                'gift_cost_tl' => 0,
                'device_snapshot' => null,
                'note' => '',
                'deleted_at' => null,
                'created_at' => $now,
                'updated_at' => $now,
            ];
            if (count($batch) === 1000) {
                DB::table('sales')->upsert($batch, ['id'], ['total_amount_tl', 'updated_at']);
                $batch = [];
            }
        }
        if ($batch) {
            DB::table('sales')->upsert($batch, ['id'], ['total_amount_tl', 'updated_at']);
        }
        $this->command?->info("✓ {$soldCount} cihaz satışı eklendi.");

        // 6. 4.000 Geri Alım
        $returnCount = 4000;
        $batch = [];
        for ($i = 1; $i <= $returnCount; $i++) {
            $amt = rand(12000, 55000);
            $batch[] = [
                'id' => "fake-r-{$i}",
                'date' => now()->subDays(rand(0, 180))->toIso8601String(),
                'device_id' => 'fake-d-' . rand(1, $soldCount),
                'customer_id' => 'fake-c-' . rand(1, $customerCount),
                'return_method' => 'Nakit',
                'refund_account_id' => '',
                'currency' => 'TL',
                'qty' => 1,
                'rate' => $amt,
                'amount_tl' => $amt,
                'stock_action' => 'Stokta',
                'reason' => 'Model yükseltme',
                'settlement' => null,
                'exchange' => null,
                'device_snapshot' => null,
                'deleted_at' => null,
                'created_at' => $now,
                'updated_at' => $now,
            ];
            if (count($batch) === 1000) {
                DB::table('device_returns')->upsert($batch, ['id'], ['amount_tl', 'updated_at']);
                $batch = [];
            }
        }
        if ($batch) {
            DB::table('device_returns')->upsert($batch, ['id'], ['amount_tl', 'updated_at']);
        }
        $this->command?->info("✓ {$returnCount} geri alım eklendi.");

        // 7. 5.000 Aksesuar Satışı
        $accSaleCount = 5000;
        $batch = [];
        for ($i = 1; $i <= $accSaleCount; $i++) {
            $qty = rand(1, 3);
            $uCost = rand(50, 250);
            $uSale = $uCost * 2;
            $batch[] = [
                'id' => "fake-as-{$i}",
                'date' => now()->subDays(rand(0, 365))->toIso8601String(),
                'accessory_id' => 'fake-a-' . rand(1, $accCount),
                'accessory_name' => $accCats[$i % count($accCats)] . ' #' . ($i % 50 + 1),
                'category' => $accCats[$i % count($accCats)],
                'device_model' => 'iPhone 16 Pro',
                'customer_id' => 'fake-c-' . rand(1, $customerCount),
                'qty' => $qty,
                'unit_cost_tl' => $uCost,
                'unit_sale_tl' => $uSale,
                'total_sale_tl' => $qty * $uSale,
                'total_cost_tl' => $qty * $uCost,
                'is_gift' => ($i % 10 === 0),
                'payment_method' => ($i % 2 === 0) ? 'nakit' : 'kart',
                'account_id' => ($i % 2 === 0) ? 'acc-merkez' : $accountIds[1 + ($i % 3)],
                'linked_sale_id' => '',
                'note' => 'Aksesuar satışı',
                'deleted_at' => null,
                'created_at' => $now,
                'updated_at' => $now,
            ];
            if (count($batch) === 1000) {
                DB::table('accessory_sales')->upsert($batch, ['id'], ['total_sale_tl', 'updated_at']);
                $batch = [];
            }
        }
        if ($batch) {
            DB::table('accessory_sales')->upsert($batch, ['id'], ['total_sale_tl', 'updated_at']);
        }
        $this->command?->info("✓ {$accSaleCount} aksesuar satışı eklendi.");

        // 8. 3.000 Virman
        $virmanCount = 3000;
        $batch = [];
        for ($i = 1; $i <= $virmanCount; $i++) {
            $batch[] = [
                'id' => "fake-v-{$i}",
                'date' => now()->subDays(rand(0, 365))->toIso8601String(),
                'from_account_id' => $accountIds[1 + ($i % 3)],
                'to_account_id' => 'acc-merkez',
                'amount_tl' => rand(5000, 60000),
                'eft_fee_tl' => 6.50,
                'note' => 'Gün sonu virman',
                'deleted_at' => null,
                'created_at' => $now,
                'updated_at' => $now,
            ];
            if (count($batch) === 1000) {
                DB::table('virmans')->upsert($batch, ['id'], ['amount_tl', 'updated_at']);
                $batch = [];
            }
        }
        if ($batch) {
            DB::table('virmans')->upsert($batch, ['id'], ['amount_tl', 'updated_at']);
        }
        $this->command?->info("✓ {$virmanCount} virman eklendi.");

        // 9. 2.000 Gider
        $expenseCount = 2000;
        $expTypes = ['Dükkan Kirası', 'Elektrik / Su / İnternet', 'Kargo', 'Yemek / İkram', 'Personel'];
        $batch = [];
        for ($i = 1; $i <= $expenseCount; $i++) {
            $batch[] = [
                'id' => "fake-e-{$i}",
                'date' => now()->subDays(rand(0, 365))->toIso8601String(),
                'expense_type' => $expTypes[$i % count($expTypes)],
                'account_id' => $accountIds[$i % 4],
                'amount_tl' => rand(150, 15000),
                'note' => 'İşletme gideri',
                'deleted_at' => null,
                'created_at' => $now,
                'updated_at' => $now,
            ];
            if (count($batch) === 1000) {
                DB::table('expenses')->upsert($batch, ['id'], ['amount_tl', 'updated_at']);
                $batch = [];
            }
        }
        if ($batch) {
            DB::table('expenses')->upsert($batch, ['id'], ['amount_tl', 'updated_at']);
        }
        $this->command?->info("✓ {$expenseCount} gider eklendi.");

        // 10. 5.000 İşlem Geçmişi Logu
        $logCount = 5000;
        $batch = [];
        for ($i = 1; $i <= $logCount; $i++) {
            $batch[] = [
                'id' => "fake-l-{$i}",
                'date' => now()->subMinutes($i * 15)->toIso8601String(),
                'user' => 'Yönetici (Mavi İletişim)',
                'module' => 'Satışlar',
                'action' => 'Satış Oluşturuldu',
                'type' => 'sale',
                'summary' => 'Stres testi işlem kaydı',
                'changes' => json_encode([]),
                'detail' => "Test satış kaydı #{$i}",
                'deleted_at' => null,
                'created_at' => $now,
                'updated_at' => $now,
            ];
            if (count($batch) === 1000) {
                DB::table('activity_logs')->upsert($batch, ['id'], ['detail', 'updated_at']);
                $batch = [];
            }
        }
        if ($batch) {
            DB::table('activity_logs')->upsert($batch, ['id'], ['detail', 'updated_at']);
        }

        $elapsed = round(microtime(true) - $start, 2);
        $total = $customerCount + $deviceCount + $accCount + $soldCount + $returnCount + $accSaleCount + $virmanCount + $expenseCount + $logCount;
        $this->command?->info("TAMAMLANDI: Toplam {$total} sahte kayıt {$elapsed} saniyede MySQL'e yazıldı!");
    }
}
