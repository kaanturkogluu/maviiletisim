<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;

class CatalogFromBackupSeeder extends Seeder
{
    public function run(): void
    {
        $path = base_path('mavi-iletisim-yedek-2026-12-26.json');

        if (!File::exists($path)) {
            $this->command?->error("Yedek dosyası bulunamadı: {$path}");
            return;
        }

        $raw = json_decode(File::get($path), true);
        if (!is_array($raw)) {
            $this->command?->error('JSON dosyası okunamadı.');
            return;
        }

        // Load existing catalog from MySQL (merge safely, never lose user-added items)
        $existingRow = DB::table('app_settings')->where('key', 'catalog')->first();
        $existing = $existingRow ? (json_decode($existingRow->value, true) ?: []) : [];

        $brands = $existing['brands'] ?? [];
        $models = $existing['models'] ?? [];
        $colors = $existing['colors'] ?? [];
        $rams = $existing['rams'] ?? [];
        $storages = $existing['storages'] ?? [];
        $accessoryCategories = $existing['accessoryCategories'] ?? [];
        $expenseTypes = $existing['expenseTypes'] ?? [];
        $banks = $existing['banks'] ?? [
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
            'Enpara.com',
            'Kuveyt Türk',
        ];

        // Deduplication indexes (case-insensitive UTF-8)
        $brandMap = []; // "platform|BRAND_UPPER" => id
        foreach ($brands as $b) {
            $key = ($b['platform'] ?? 'Android') . '|' . mb_strtoupper(trim((string) ($b['name'] ?? '')), 'UTF-8');
            $brandMap[$key] = $b['id'];
        }

        $modelSet = []; // "brandId|category|MODEL_UPPER" => true
        foreach ($models as $m) {
            $key = ($m['brandId'] ?? '') . '|' . ($m['category'] ?? 'telefon') . '|' . mb_strtoupper(trim((string) ($m['name'] ?? '')), 'UTF-8');
            $modelSet[$key] = true;
        }

        $colorSet = [];
        foreach ($colors as $c) {
            $colorSet[mb_strtoupper(trim((string) $c), 'UTF-8')] = true;
        }

        $ramSet = [];
        foreach ($rams as $r) {
            $ramSet[mb_strtoupper(trim((string) $r), 'UTF-8')] = true;
        }

        $storageSet = [];
        foreach ($storages as $s) {
            $storageSet[mb_strtoupper(trim((string) $s), 'UTF-8')] = true;
        }

        $ensureBrand = function (string $platform, string $brandName) use (&$brands, &$brandMap): string {
            $clean = trim(preg_replace('/\s+/', ' ', $brandName));
            if ($clean === '' || $clean === '-') {
                $clean = $platform === 'iPhone' ? 'Apple' : 'Diğer';
            }
            $key = $platform . '|' . mb_strtoupper($clean, 'UTF-8');
            if (isset($brandMap[$key])) {
                return $brandMap[$key];
            }
            $id = 'b-seed-' . (count($brands) + 1) . '-' . substr(md5($key), 0, 6);
            $brands[] = [
                'id' => $id,
                'name' => $clean,
                'platform' => $platform,
            ];
            $brandMap[$key] = $id;
            return $id;
        };

        $ensureModel = function (string $brandId, string $platform, string $category, string $modelName) use (&$models, &$modelSet): void {
            $clean = trim(preg_replace('/\s+/', ' ', $modelName));
            if ($clean === '' || $clean === '-') {
                return;
            }
            $key = $brandId . '|' . $category . '|' . mb_strtoupper($clean, 'UTF-8');
            if (isset($modelSet[$key])) {
                return;
            }
            $models[] = [
                'id' => 'm-seed-' . (count($models) + 1) . '-' . substr(md5($key), 0, 6),
                'name' => $clean,
                'brandId' => $brandId,
                'platform' => $platform,
                'category' => $category,
            ];
            $modelSet[$key] = true;
        };

        $ensureValue = function (string $val, array &$arr, array &$set): void {
            $clean = trim(preg_replace('/\s+/', ' ', $val));
            if ($clean === '' || $clean === '-') {
                return;
            }
            $upper = mb_strtoupper($clean, 'UTF-8');
            if (!isset($set[$upper])) {
                $arr[] = $clean;
                $set[$upper] = true;
            }
        };

        // 1. Parse telefonlar (576 phones)
        foreach (($raw['telefonlar'] ?? []) as $t) {
            if (!empty($t['deleted_at'])) {
                continue;
            }

            $rawType = trim((string) ($t['cihaz_tipi'] ?? $t['device_type'] ?? ''));
            $rawBrand = trim((string) ($t['marka'] ?? $t['brand'] ?? ''));
            $rawModel = trim((string) ($t['model'] ?? $t['ozel_model'] ?? $t['model_name'] ?? $t['custom_model'] ?? ''));

            $isApple = stripos($rawType, 'iphone') !== false
                || stripos($rawBrand, 'apple') !== false
                || stripos($rawModel, 'iphone') !== false;
            $platform = $isApple ? 'iPhone' : 'Android';
            $brandName = $isApple ? 'Apple' : ($rawBrand ?: 'Diğer');

            $brandId = $ensureBrand($platform, $brandName);
            $ensureModel($brandId, $platform, 'telefon', $rawModel);

            $rawColor = trim((string) ($t['renk'] ?? $t['ozel_renk'] ?? $t['color'] ?? ''));
            $ensureValue($rawColor, $colors, $colorSet);

            $rawStorage = trim((string) ($t['hafiza'] ?? $t['ozel_hafiza'] ?? $t['storage'] ?? ''));
            // If format is like "8/256 GB" or "12/512", split RAM and Storage
            if (preg_match('/^(\d+)\s*[\/+]\s*(\d+\s*(?:GB|TB)?)$/i', $rawStorage, $m)) {
                $ensureValue($m[1] . ' GB', $rams, $ramSet);
                $st = trim($m[2]);
                if (ctype_digit($st)) {
                    $st .= ' GB';
                }
                $ensureValue(strtoupper($st), $storages, $storageSet);
            } else {
                $ensureValue($rawStorage, $storages, $storageSet);
            }
        }

        // 2. Parse tablets from satislar (product_type === 'tablet')
        foreach (($raw['satislar'] ?? []) as $s) {
            if (!empty($s['deleted_at']) || ($s['product_type'] ?? '') !== 'tablet') {
                continue;
            }
            $pname = trim((string) ($s['product_name'] ?? ''));
            if ($pname === '') {
                continue;
            }
            $isAppleTab = stripos($pname, 'ipad') !== false || stripos($pname, 'apple') !== false;
            $platform = $isAppleTab ? 'iPhone' : 'Android';
            $parts = preg_split('/\s+/', $pname, 2);
            $brandName = $isAppleTab ? 'Apple' : ($parts[0] ?? 'Tablet');
            $modelName = $isAppleTab ? $pname : ($parts[1] ?? $pname);

            $brandId = $ensureBrand($platform, $brandName);
            $ensureModel($brandId, $platform, 'tablet', $modelName);
        }

        // 3. Ensure standard RAM options (since old backup didn't have a separate RAM column)
        foreach (['4 GB', '6 GB', '8 GB', '12 GB', '16 GB', '24 GB'] as $stdRam) {
            $ensureValue($stdRam, $rams, $ramSet);
        }

        // 4. Default accessory categories & expense types if empty
        if (empty($accessoryCategories)) {
            $accessoryCategories = ['Kılıf', 'Ekran Koruyucu', 'Kamera Lens', 'Şarj Aleti', 'Kablo', 'Kulaklık', 'Powerbank', 'Diğer'];
        }
        if (empty($expenseTypes)) {
            $expenseTypes = ['Dükkan Kirası', 'Elektrik / Su / İnternet', 'Kargo', 'Yemek / İkram', 'Personel', 'Diğer'];
        }

        // Sort lists cleanly
        usort($brands, fn ($a, $b) => strcmp($a['name'], $b['name']));
        usort($models, fn ($a, $b) => strcmp($a['name'], $b['name']));
        sort($colors, SORT_NATURAL | SORT_FLAG_CASE);
        sort($rams, SORT_NATURAL | SORT_FLAG_CASE);
        sort($storages, SORT_NATURAL | SORT_FLAG_CASE);

        $catalog = [
            'brands' => $brands,
            'models' => $models,
            'colors' => $colors,
            'rams' => $rams,
            'storages' => $storages,
            'accessoryCategories' => $accessoryCategories,
            'expenseTypes' => $expenseTypes,
            'banks' => $banks,
            'archived' => $existing['archived'] ?? [],
        ];

        $now = now();
        DB::table('app_settings')->upsert([
            'key' => 'catalog',
            'value' => json_encode($catalog, JSON_UNESCAPED_UNICODE),
            'created_at' => $now,
            'updated_at' => $now,
        ], ['key'], ['value', 'updated_at']);

        $this->command?->info(sprintf(
            'Veri Merkezi aktarıldı: %d marka, %d model, %d renk, %d RAM, %d depolama, %d aksesuar kategorisi, %d gider türü.',
            count($brands),
            count($models),
            count($colors),
            count($rams),
            count($storages),
            count($accessoryCategories),
            count($expenseTypes)
        ));
    }
}
