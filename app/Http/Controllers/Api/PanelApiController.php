<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Symfony\Component\HttpFoundation\Response;

class PanelApiController extends Controller
{
    private function defaultCatalog(): array
    {
        return [
            'brands' => [],
            'models' => [],
            'colors' => [],
            'rams' => [],
            'storages' => [],
            'accessoryCategories' => [],
            'expenseTypes' => [],
            'banks' => [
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
            ],
        ];
    }

    private function ensureMerkezKasa(): void
    {
        if (DB::table('accounts')->count() === 0) {
            DB::table('accounts')->insert([
                'id' => 'acc-merkez',
                'name' => 'Merkez Kasa',
                'bank_name' => 'Nakit Kasa',
                'type' => 'merkez_kasa',
                'card_number' => 'NAKİT KASA',
                'default_eft_fee' => 0,
                'balance' => 0,
                'last_month_balance' => 0,
                'credit_limit' => null,
                'statement_day' => null,
                'due_day' => null,
                'month_in' => 0,
                'month_out' => 0,
                'color' => 'from-brand-800 to-brand-600',
                'deleted_at' => null,
                'created_at' => now(),
                'updated_at' => now(),
            ]);
        }
    }

    public function health(): JsonResponse
    {
        $this->ensureMerkezKasa();

        return response()->json([
            'ok' => true,
            'database' => DB::connection()->getDatabaseName(),
            'counts' => [
                'customers' => DB::table('customers')->whereNull('deleted_at')->count(),
                'accounts' => DB::table('accounts')->whereNull('deleted_at')->count(),
                'devices' => DB::table('devices')->whereNull('deleted_at')->count(),
                'accessories' => DB::table('accessories')->whereNull('deleted_at')->count(),
                'sales' => DB::table('sales')->whereNull('deleted_at')->count(),
                'returns' => DB::table('device_returns')->whereNull('deleted_at')->count(),
                'virmans' => DB::table('virmans')->whereNull('deleted_at')->count(),
                'expenses' => DB::table('expenses')->whereNull('deleted_at')->count(),
                'accessorySales' => DB::table('accessory_sales')->whereNull('deleted_at')->count(),
                'logs' => DB::table('activity_logs')->whereNull('deleted_at')->count(),
            ],
        ]);
    }

    public function buildBootstrapData(): array
    {
        $this->ensureMerkezKasa();

        $settings = DB::table('app_settings')->pluck('value', 'key');
        $catalog = isset($settings['catalog'])
            ? (json_decode($settings['catalog'], true) ?: $this->defaultCatalog())
            : $this->defaultCatalog();
        $securityPin = $settings['securityPin'] ?? '1234';
        $backupEmail = $settings['backupEmail'] ?? env('BACKUP_MAIL_TO', '');

        $customers = DB::table('customers')->whereNull('deleted_at')->orderByDesc('created_at')->get()->map(fn ($r) => [
            'id' => $r->id,
            'name' => $r->name,
            'tcNo' => $r->tc_no ?? '',
            'phone' => $r->phone ?? '',
            'type' => $r->type ?? 'Bireysel',
            'note' => $r->note ?? '',
            'debtToCustomerTL' => (float) $r->debt_to_customer_tl,
        ])->values();

        $accounts = DB::table('accounts')->orderBy('created_at')->get()->map(fn ($r) => [
            'id' => $r->id,
            'name' => $r->name,
            'bankName' => $r->bank_name ?? '',
            'type' => $r->type,
            'cardNumber' => $r->card_number ?? '',
            'defaultEftFee' => (float) $r->default_eft_fee,
            'balance' => (float) $r->balance,
            'lastMonthBalance' => (float) $r->last_month_balance,
            'creditLimit' => $r->credit_limit !== null ? (float) $r->credit_limit : null,
            'statementDay' => $r->statement_day !== null ? (int) $r->statement_day : null,
            'dueDay' => $r->due_day !== null ? (int) $r->due_day : null,
            'monthIn' => (float) $r->month_in,
            'monthOut' => (float) $r->month_out,
            'color' => $r->color ?? 'from-brand-800 to-brand-600',
            'deletedAt' => $r->deleted_at,
        ])->values();

        $devices = DB::table('devices')->whereNull('deleted_at')->orderByDesc('purchase_date')->get()->map(fn ($r) => [
            'id' => $r->id,
            'category' => $r->category,
            'platform' => $r->platform,
            'brand' => $r->brand ?? '',
            'model' => $r->model ?? '',
            'ram' => $r->ram ?? '',
            'storage' => $r->storage ?? '-',
            'color' => $r->color ?? '-',
            'imei' => $r->imei ?? '',
            'imei2' => $r->imei2 ?? '',
            'serialNo' => $r->serial_no ?? '',
            'stockCode' => $r->stock_code ?? '',
            'condition' => $r->condition ?? 'İkinci El',
            'region' => $r->region ?? 'Yurt İçi',
            'invoiceType' => $r->invoice_type ?? 'MF',
            'batteryHealth' => $r->battery_health !== null ? (int) $r->battery_health : null,
            'warrantyEnd' => $r->warranty_end,
            'status' => $r->status ?? 'Stokta',
            'purchasedFromId' => $r->purchased_from_id ?? '',
            'purchasePaymentAccountId' => $r->purchase_payment_account_id ?? 'acc-merkez',
            'purchaseCurrency' => $r->purchase_currency ?? 'TL',
            'purchaseQty' => (float) $r->purchase_qty,
            'purchaseRate' => (float) $r->purchase_rate,
            'purchasePriceTL' => (float) $r->purchase_price_tl,
            'salePriceTL' => (float) $r->sale_price_tl,
            'purchaseDate' => $r->purchase_date ?? '',
            'notes' => $r->notes ? json_decode($r->notes, true) : [],
            'note' => $r->note ?? '',
            'purchaseHistory' => $r->purchase_history ? json_decode($r->purchase_history, true) : [],
        ])->values();

        $hasAccPurchaseCols = Schema::hasColumn('accessories', 'purchased_from_id');
        $accessories = DB::table('accessories')->whereNull('deleted_at')->orderByDesc('created_at')->get()->map(fn ($r) => [
            'id' => $r->id,
            'devicePlatform' => $r->device_platform ?? 'Evrensel',
            'deviceBrand' => $r->device_brand ?? 'Evrensel',
            'deviceModel' => $r->device_model ?? 'Tüm Cihazlar',
            'barcode' => $r->barcode ?? '',
            'name' => $r->name,
            'category' => $r->category ?? 'Diğer',
            'stock' => (int) $r->stock,
            'minStock' => (int) $r->min_stock,
            'purchasePrice' => (float) $r->purchase_price,
            'salePrice' => (float) $r->sale_price,
            'purchasedFromId' => $hasAccPurchaseCols ? ($r->purchased_from_id ?? '') : '',
            'purchasePaymentAccountId' => $hasAccPurchaseCols ? ($r->purchase_payment_account_id ?? '') : '',
        ])->values();

        $sales = DB::table('sales')->whereNull('deleted_at')->orderByDesc('date')->get()->map(fn ($r) => [
            'id' => $r->id,
            'date' => $r->date,
            'customerId' => $r->customer_id ?? '',
            'deviceId' => $r->device_id ?? '',
            'method' => $r->method ?? 'nakit',
            'methodLabel' => $r->method_label ?? '',
            'totalAmountTL' => (float) $r->total_amount_tl,
            'purchaseCostTL' => (float) $r->purchase_cost_tl,
            'cashAmountTL' => (float) $r->cash_amount_tl,
            'cashCurrency' => $r->cash_currency ?? 'TL',
            'cashQty' => (float) $r->cash_qty,
            'cashRate' => (float) $r->cash_rate,
            'cashPayments' => $r->cash_payments ? json_decode($r->cash_payments, true) : [],
            'cardAmountTL' => (float) $r->card_amount_tl,
            'cardAccountId' => $r->card_account_id ?? '',
            'cardPayments' => $r->card_payments ? json_decode($r->card_payments, true) : [],
            'tradeInDevices' => $r->trade_in_devices ? json_decode($r->trade_in_devices, true) : [],
            'giftAccessories' => $r->gift_accessories ? json_decode($r->gift_accessories, true) : [],
            'giftCostTL' => (float) $r->gift_cost_tl,
            'deviceSnapshot' => $r->device_snapshot ? json_decode($r->device_snapshot, true) : null,
            'note' => $r->note ?? '',
        ])->values();

        $returns = DB::table('device_returns')->whereNull('deleted_at')->orderByDesc('date')->get()->map(fn ($r) => [
            'id' => $r->id,
            'date' => $r->date,
            'deviceId' => $r->device_id ?? '',
            'customerId' => $r->customer_id ?? '',
            'returnMethod' => $r->return_method ?? '',
            'refundAccountId' => $r->refund_account_id ?? '',
            'currency' => $r->currency ?? 'TL',
            'qty' => (float) $r->qty,
            'rate' => (float) $r->rate,
            'amountTL' => (float) $r->amount_tl,
            'stockAction' => $r->stock_action ?? 'Stokta',
            'reason' => $r->reason ?? '',
            'settlement' => $r->settlement ? json_decode($r->settlement, true) : null,
            'exchange' => $r->exchange ? json_decode($r->exchange, true) : null,
            'deviceSnapshot' => $r->device_snapshot ? json_decode($r->device_snapshot, true) : null,
        ])->values();

        $virmans = DB::table('virmans')->whereNull('deleted_at')->orderByDesc('date')->get()->map(fn ($r) => [
            'id' => $r->id,
            'date' => $r->date,
            'fromAccountId' => $r->from_account_id,
            'toAccountId' => $r->to_account_id,
            'amountTL' => (float) $r->amount_tl,
            'eftFeeTL' => (float) $r->eft_fee_tl,
            'note' => $r->note ?? '',
        ])->values();

        $expenses = DB::table('expenses')->whereNull('deleted_at')->orderByDesc('date')->get()->map(fn ($r) => [
            'id' => $r->id,
            'date' => $r->date,
            'expenseType' => $r->expense_type,
            'accountId' => $r->account_id,
            'amountTL' => (float) $r->amount_tl,
            'note' => $r->note ?? '',
        ])->values();

        $accessorySales = DB::table('accessory_sales')->whereNull('deleted_at')->orderByDesc('date')->get()->map(fn ($r) => [
            'id' => $r->id,
            'date' => $r->date,
            'accessoryId' => $r->accessory_id ?? '',
            'accessoryName' => $r->accessory_name,
            'category' => $r->category ?? '',
            'deviceModel' => $r->device_model ?? '',
            'customerId' => $r->customer_id ?? '',
            'qty' => (int) $r->qty,
            'unitCostTL' => (float) $r->unit_cost_tl,
            'unitSaleTL' => (float) $r->unit_sale_tl,
            'totalSaleTL' => (float) $r->total_sale_tl,
            'totalCostTL' => (float) $r->total_cost_tl,
            'isGift' => (bool) $r->is_gift,
            'paymentMethod' => $r->payment_method ?? 'nakit',
            'accountId' => $r->account_id ?? '',
            'linkedSaleId' => $r->linked_sale_id ?? '',
            'note' => $r->note ?? '',
        ])->values();

        $debtPayments = DB::table('debt_payments')->whereNull('deleted_at')->orderByDesc('date')->get()->map(fn ($r) => [
            'id' => $r->id,
            'date' => $r->date,
            'customerId' => $r->customer_id,
            'accountId' => $r->account_id,
            'amountTL' => (float) $r->amount_tl,
            'note' => $r->note ?? '',
        ])->values();

        $logs = DB::table('activity_logs')->whereNull('deleted_at')->orderByDesc('date')->limit(500)->get()->map(fn ($r) => [
            'id' => $r->id,
            'date' => $r->date,
            'user' => $r->user ?? 'Yönetici (Mavi İletişim)',
            'module' => $r->module ?? 'Sistem',
            'action' => $r->action ?? '',
            'type' => $r->type ?? 'info',
            'summary' => $r->summary ?? '',
            'changes' => $r->changes ? json_decode($r->changes, true) : [],
            'detail' => $r->detail ?? '',
        ])->values();

        return [
            'catalog' => $catalog,
            'customers' => $customers,
            'accounts' => $accounts,
            'devices' => $devices,
            'accessories' => $accessories,
            'sales' => $sales,
            'returns' => $returns,
            'virmans' => $virmans,
            'expenses' => $expenses,
            'accessorySales' => $accessorySales,
            'debtPayments' => $debtPayments,
            'logs' => $logs,
            'securityPin' => $securityPin,
            'backupEmail' => $backupEmail,
        ];
    }

    public function bootstrap(): Response
    {
        $json = json_encode($this->buildBootstrapData(), JSON_UNESCAPED_UNICODE);
        $acceptEnc = (string) request()->header('Accept-Encoding', '');
        if (str_contains($acceptEnc, 'gzip') && function_exists('gzencode')) {
            return response(gzencode($json, 4), 200, [
                'Content-Type' => 'application/json; charset=UTF-8',
                'Content-Encoding' => 'gzip',
                'Vary' => 'Accept-Encoding',
            ]);
        }

        return response($json, 200, [
            'Content-Type' => 'application/json; charset=UTF-8',
        ]);
    }

    public function sync(Request $request): JsonResponse
    {
        $payload = $request->all();
        $now = now();

        DB::transaction(function () use ($payload, $now) {
            if (array_key_exists('catalog', $payload)) {
                DB::table('app_settings')->upsert([
                    'key' => 'catalog',
                    'value' => json_encode($payload['catalog'], JSON_UNESCAPED_UNICODE),
                    'created_at' => $now,
                    'updated_at' => $now,
                ], ['key'], ['value', 'updated_at']);
            }

            if (array_key_exists('securityPin', $payload)) {
                DB::table('app_settings')->upsert([
                    'key' => 'securityPin',
                    'value' => (string) $payload['securityPin'],
                    'created_at' => $now,
                    'updated_at' => $now,
                ], ['key'], ['value', 'updated_at']);
            }

            if (array_key_exists('backupEmail', $payload)) {
                DB::table('app_settings')->upsert([
                    'key' => 'backupEmail',
                    'value' => trim((string) $payload['backupEmail']),
                    'created_at' => $now,
                    'updated_at' => $now,
                ], ['key'], ['value', 'updated_at']);
            }

            if (isset($payload['customers']) && is_array($payload['customers'])) {
                $this->syncTable('customers', $payload['customers'], fn ($c) => [
                    'id' => (string) ($c['id'] ?? ''),
                    'name' => (string) ($c['name'] ?? 'Müşteri'),
                    'tc_no' => ($c['tcNo'] ?? '') !== '' ? substr((string) $c['tcNo'], 0, 11) : null,
                    'phone' => (string) ($c['phone'] ?? ''),
                    'type' => (string) ($c['type'] ?? 'Bireysel'),
                    'note' => (string) ($c['note'] ?? ''),
                    'debt_to_customer_tl' => (float) ($c['debtToCustomerTL'] ?? 0),
                    'created_at' => $now,
                    'updated_at' => $now,
                ], ['name', 'tc_no', 'phone', 'type', 'note', 'debt_to_customer_tl', 'updated_at']);
            }

            if (isset($payload['accountDeltas']) && is_array($payload['accountDeltas'])) {
                foreach ($payload['accountDeltas'] as $delta) {
                    $accId = (string) ($delta['id'] ?? '');
                    if ($accId === '') continue;
                    $bDiff = round((float) ($delta['balanceDelta'] ?? 0), 2);
                    $inDiff = round((float) ($delta['monthInDelta'] ?? 0), 2);
                    $outDiff = round((float) ($delta['monthOutDelta'] ?? 0), 2);
                    if ($bDiff != 0.0 || $inDiff != 0.0 || $outDiff != 0.0) {
                        DB::table('accounts')->where('id', $accId)->update([
                            'balance' => DB::raw('ROUND(balance + ' . $bDiff . ', 2)'),
                            'month_in' => DB::raw('GREATEST(0, ROUND(month_in + ' . $inDiff . ', 2))'),
                            'month_out' => DB::raw('GREATEST(0, ROUND(month_out + ' . $outDiff . ', 2))'),
                            'updated_at' => $now,
                        ]);
                    }
                }
            }

            if (isset($payload['accounts']) && is_array($payload['accounts'])) {
                $this->syncTable('accounts', $payload['accounts'], fn ($a) => [
                    'id' => (string) ($a['id'] ?? ''),
                    'name' => (string) ($a['name'] ?? 'Hesap'),
                    'bank_name' => (string) ($a['bankName'] ?? ''),
                    'type' => (string) ($a['type'] ?? 'banka'),
                    'card_number' => (string) ($a['cardNumber'] ?? ''),
                    'default_eft_fee' => (float) ($a['defaultEftFee'] ?? 0),
                    'balance' => (float) ($a['balance'] ?? 0),
                    'last_month_balance' => (float) ($a['lastMonthBalance'] ?? 0),
                    'credit_limit' => isset($a['creditLimit']) && $a['creditLimit'] !== null ? (float) $a['creditLimit'] : null,
                    'statement_day' => isset($a['statementDay']) && $a['statementDay'] !== null ? (int) $a['statementDay'] : null,
                    'due_day' => isset($a['dueDay']) && $a['dueDay'] !== null ? (int) $a['dueDay'] : null,
                    'month_in' => (float) ($a['monthIn'] ?? 0),
                    'month_out' => (float) ($a['monthOut'] ?? 0),
                    'color' => (string) ($a['color'] ?? 'from-brand-800 to-brand-600'),
                    'deleted_at' => !empty($a['deletedAt']) ? date('Y-m-d H:i:s', strtotime((string) $a['deletedAt'])) : null,
                    'created_at' => $now,
                    'updated_at' => $now,
                ], ['name', 'bank_name', 'type', 'card_number', 'default_eft_fee', 'balance', 'last_month_balance', 'credit_limit', 'statement_day', 'due_day', 'month_in', 'month_out', 'color', 'deleted_at', 'updated_at']);
            }

            if (isset($payload['devices']) && is_array($payload['devices'])) {
                $this->syncTable('devices', $payload['devices'], fn ($d) => [
                    'id' => (string) ($d['id'] ?? ''),
                    'category' => (string) ($d['category'] ?? 'telefon'),
                    'platform' => (string) ($d['platform'] ?? 'Android'),
                    'brand' => (string) ($d['brand'] ?? ''),
                    'model' => (string) ($d['model'] ?? ''),
                    'ram' => (string) ($d['ram'] ?? ''),
                    'storage' => (string) ($d['storage'] ?? '-'),
                    'color' => (string) ($d['color'] ?? '-'),
                    'imei' => (string) ($d['imei'] ?? ''),
                    'imei2' => (string) ($d['imei2'] ?? ''),
                    'serial_no' => (string) ($d['serialNo'] ?? ''),
                    'stock_code' => (string) ($d['stockCode'] ?? ''),
                    'condition' => (string) ($d['condition'] ?? 'İkinci El'),
                    'region' => (string) ($d['region'] ?? 'Yurt İçi'),
                    'invoice_type' => (string) ($d['invoiceType'] ?? 'MF'),
                    'battery_health' => isset($d['batteryHealth']) && $d['batteryHealth'] !== null && $d['batteryHealth'] !== '' ? (int) $d['batteryHealth'] : null,
                    'warranty_end' => !empty($d['warrantyEnd']) ? (string) $d['warrantyEnd'] : null,
                    'status' => (string) ($d['status'] ?? 'Stokta'),
                    'purchased_from_id' => (string) ($d['purchasedFromId'] ?? ''),
                    'purchase_payment_account_id' => (string) ($d['purchasePaymentAccountId'] ?? 'acc-merkez'),
                    'purchase_currency' => (string) ($d['purchaseCurrency'] ?? 'TL'),
                    'purchase_qty' => (float) ($d['purchaseQty'] ?? 1),
                    'purchase_rate' => (float) ($d['purchaseRate'] ?? 0),
                    'purchase_price_tl' => (float) ($d['purchasePriceTL'] ?? 0),
                    'sale_price_tl' => (float) ($d['salePriceTL'] ?? 0),
                    'purchase_date' => (string) ($d['purchaseDate'] ?? ''),
                    'notes' => json_encode($d['notes'] ?? [], JSON_UNESCAPED_UNICODE),
                    'note' => (string) ($d['note'] ?? ''),
                    'purchase_history' => json_encode($d['purchaseHistory'] ?? [], JSON_UNESCAPED_UNICODE),
                    'deleted_at' => !empty($d['deletedAt']) ? date('Y-m-d H:i:s', strtotime((string) $d['deletedAt'])) : null,
                    'created_at' => $now,
                    'updated_at' => $now,
                ], ['category', 'platform', 'brand', 'model', 'ram', 'storage', 'color', 'imei', 'imei2', 'serial_no', 'stock_code', 'condition', 'region', 'invoice_type', 'battery_health', 'warranty_end', 'status', 'purchased_from_id', 'purchase_payment_account_id', 'purchase_currency', 'purchase_qty', 'purchase_rate', 'purchase_price_tl', 'sale_price_tl', 'purchase_date', 'notes', 'note', 'purchase_history', 'deleted_at', 'updated_at']);
            }

            if (isset($payload['accessories']) && is_array($payload['accessories'])) {
                $hasAccPurchaseCols = Schema::hasColumn('accessories', 'purchased_from_id');
                $accUpdateCols = ['device_platform', 'device_brand', 'device_model', 'barcode', 'name', 'category', 'stock', 'min_stock', 'purchase_price', 'sale_price', 'deleted_at', 'updated_at'];
                if ($hasAccPurchaseCols) {
                    $accUpdateCols[] = 'purchased_from_id';
                    $accUpdateCols[] = 'purchase_payment_account_id';
                }
                $this->syncTable('accessories', $payload['accessories'], function ($a) use ($now, $hasAccPurchaseCols) {
                    $row = [
                        'id' => (string) ($a['id'] ?? ''),
                        'device_platform' => (string) ($a['devicePlatform'] ?? 'Evrensel'),
                        'device_brand' => (string) ($a['deviceBrand'] ?? 'Evrensel'),
                        'device_model' => (string) ($a['deviceModel'] ?? 'Tüm Cihazlar'),
                        'barcode' => (string) ($a['barcode'] ?? ''),
                        'name' => (string) ($a['name'] ?? ''),
                        'category' => (string) ($a['category'] ?? 'Diğer'),
                        'stock' => (int) ($a['stock'] ?? 0),
                        'min_stock' => (int) ($a['minStock'] ?? 5),
                        'purchase_price' => (float) ($a['purchasePrice'] ?? 0),
                        'sale_price' => (float) ($a['salePrice'] ?? 0),
                        'deleted_at' => !empty($a['deletedAt']) ? date('Y-m-d H:i:s', strtotime((string) $a['deletedAt'])) : null,
                        'created_at' => $now,
                        'updated_at' => $now,
                    ];
                    if ($hasAccPurchaseCols) {
                        $row['purchased_from_id'] = (string) ($a['purchasedFromId'] ?? '');
                        $row['purchase_payment_account_id'] = (string) ($a['purchasePaymentAccountId'] ?? '');
                    }
                    return $row;
                }, $accUpdateCols);
            }

            if (isset($payload['sales']) && is_array($payload['sales'])) {
                $this->syncTable('sales', $payload['sales'], fn ($s) => [
                    'id' => (string) ($s['id'] ?? ''),
                    'date' => (string) ($s['date'] ?? $now->toIso8601String()),
                    'customer_id' => (string) ($s['customerId'] ?? ''),
                    'device_id' => (string) ($s['deviceId'] ?? ''),
                    'method' => (string) ($s['method'] ?? 'nakit'),
                    'method_label' => (string) ($s['methodLabel'] ?? ''),
                    'total_amount_tl' => (float) ($s['totalAmountTL'] ?? 0),
                    'purchase_cost_tl' => (float) ($s['purchaseCostTL'] ?? 0),
                    'cash_amount_tl' => (float) ($s['cashAmountTL'] ?? 0),
                    'cash_currency' => (string) ($s['cashCurrency'] ?? 'TL'),
                    'cash_qty' => (float) ($s['cashQty'] ?? 0),
                    'cash_rate' => (float) ($s['cashRate'] ?? 0),
                    'cash_payments' => json_encode($s['cashPayments'] ?? [], JSON_UNESCAPED_UNICODE),
                    'card_amount_tl' => (float) ($s['cardAmountTL'] ?? 0),
                    'card_account_id' => (string) ($s['cardAccountId'] ?? ''),
                    'card_payments' => json_encode($s['cardPayments'] ?? [], JSON_UNESCAPED_UNICODE),
                    'trade_in_devices' => json_encode($s['tradeInDevices'] ?? [], JSON_UNESCAPED_UNICODE),
                    'gift_accessories' => json_encode($s['giftAccessories'] ?? [], JSON_UNESCAPED_UNICODE),
                    'gift_cost_tl' => (float) ($s['giftCostTL'] ?? 0),
                    'device_snapshot' => isset($s['deviceSnapshot']) ? json_encode($s['deviceSnapshot'], JSON_UNESCAPED_UNICODE) : null,
                    'note' => (string) ($s['note'] ?? ''),
                    'created_at' => $now,
                    'updated_at' => $now,
                ], ['date', 'customer_id', 'device_id', 'method', 'method_label', 'total_amount_tl', 'purchase_cost_tl', 'cash_amount_tl', 'cash_currency', 'cash_qty', 'cash_rate', 'cash_payments', 'card_amount_tl', 'card_account_id', 'card_payments', 'trade_in_devices', 'gift_accessories', 'gift_cost_tl', 'device_snapshot', 'note', 'updated_at']);
            }

            if (isset($payload['returns']) && is_array($payload['returns'])) {
                $this->syncTable('device_returns', $payload['returns'], fn ($r) => [
                    'id' => (string) ($r['id'] ?? ''),
                    'date' => (string) ($r['date'] ?? $now->toIso8601String()),
                    'device_id' => (string) ($r['deviceId'] ?? ''),
                    'customer_id' => (string) ($r['customerId'] ?? ''),
                    'return_method' => (string) ($r['returnMethod'] ?? ''),
                    'refund_account_id' => (string) ($r['refundAccountId'] ?? ''),
                    'currency' => (string) ($r['currency'] ?? 'TL'),
                    'qty' => (float) ($r['qty'] ?? 1),
                    'rate' => (float) ($r['rate'] ?? 0),
                    'amount_tl' => (float) ($r['amountTL'] ?? 0),
                    'stock_action' => (string) ($r['stockAction'] ?? 'Stokta'),
                    'reason' => (string) ($r['reason'] ?? ''),
                    'settlement' => isset($r['settlement']) ? json_encode($r['settlement'], JSON_UNESCAPED_UNICODE) : null,
                    'exchange' => isset($r['exchange']) ? json_encode($r['exchange'], JSON_UNESCAPED_UNICODE) : null,
                    'device_snapshot' => isset($r['deviceSnapshot']) ? json_encode($r['deviceSnapshot'], JSON_UNESCAPED_UNICODE) : null,
                    'created_at' => $now,
                    'updated_at' => $now,
                ], ['date', 'device_id', 'customer_id', 'return_method', 'refund_account_id', 'currency', 'qty', 'rate', 'amount_tl', 'stock_action', 'reason', 'settlement', 'exchange', 'device_snapshot', 'updated_at']);
            }

            if (isset($payload['virmans']) && is_array($payload['virmans'])) {
                $this->syncTable('virmans', $payload['virmans'], fn ($v) => [
                    'id' => (string) ($v['id'] ?? ''),
                    'date' => (string) ($v['date'] ?? $now->toIso8601String()),
                    'from_account_id' => (string) ($v['fromAccountId'] ?? ''),
                    'to_account_id' => (string) ($v['toAccountId'] ?? ''),
                    'amount_tl' => (float) ($v['amountTL'] ?? 0),
                    'eft_fee_tl' => (float) ($v['eftFeeTL'] ?? 0),
                    'note' => (string) ($v['note'] ?? ''),
                    'created_at' => $now,
                    'updated_at' => $now,
                ], ['date', 'from_account_id', 'to_account_id', 'amount_tl', 'eft_fee_tl', 'note', 'updated_at']);
            }

            if (isset($payload['expenses']) && is_array($payload['expenses'])) {
                $this->syncTable('expenses', $payload['expenses'], fn ($e) => [
                    'id' => (string) ($e['id'] ?? ''),
                    'date' => (string) ($e['date'] ?? $now->toIso8601String()),
                    'expense_type' => (string) ($e['expenseType'] ?? ''),
                    'account_id' => (string) ($e['accountId'] ?? ''),
                    'amount_tl' => (float) ($e['amountTL'] ?? 0),
                    'note' => (string) ($e['note'] ?? ''),
                    'created_at' => $now,
                    'updated_at' => $now,
                ], ['date', 'expense_type', 'account_id', 'amount_tl', 'note', 'updated_at']);
            }

            if (isset($payload['accessorySales']) && is_array($payload['accessorySales'])) {
                $this->syncTable('accessory_sales', $payload['accessorySales'], fn ($a) => [
                    'id' => (string) ($a['id'] ?? ''),
                    'date' => (string) ($a['date'] ?? $now->toIso8601String()),
                    'accessory_id' => (string) ($a['accessoryId'] ?? ''),
                    'accessory_name' => (string) ($a['accessoryName'] ?? ''),
                    'category' => (string) ($a['category'] ?? ''),
                    'device_model' => (string) ($a['deviceModel'] ?? ''),
                    'customer_id' => (string) ($a['customerId'] ?? ''),
                    'qty' => (int) ($a['qty'] ?? 1),
                    'unit_cost_tl' => (float) ($a['unitCostTL'] ?? 0),
                    'unit_sale_tl' => (float) ($a['unitSaleTL'] ?? 0),
                    'total_sale_tl' => (float) ($a['totalSaleTL'] ?? 0),
                    'total_cost_tl' => (float) ($a['totalCostTL'] ?? 0),
                    'is_gift' => !empty($a['isGift']),
                    'payment_method' => (string) ($a['paymentMethod'] ?? 'nakit'),
                    'account_id' => (string) ($a['accountId'] ?? ''),
                    'linked_sale_id' => (string) ($a['linkedSaleId'] ?? ''),
                    'note' => (string) ($a['note'] ?? ''),
                    'created_at' => $now,
                    'updated_at' => $now,
                ], ['date', 'accessory_id', 'accessory_name', 'category', 'device_model', 'customer_id', 'qty', 'unit_cost_tl', 'unit_sale_tl', 'total_sale_tl', 'total_cost_tl', 'is_gift', 'payment_method', 'account_id', 'linked_sale_id', 'note', 'updated_at']);
            }

            if (isset($payload['debtPayments']) && is_array($payload['debtPayments'])) {
                $this->syncTable('debt_payments', $payload['debtPayments'], fn ($dp) => [
                    'id' => (string) ($dp['id'] ?? ''),
                    'date' => (string) ($dp['date'] ?? $now->toIso8601String()),
                    'customer_id' => (string) ($dp['customerId'] ?? ''),
                    'account_id' => (string) ($dp['accountId'] ?? ''),
                    'amount_tl' => (float) ($dp['amountTL'] ?? 0),
                    'note' => (string) ($dp['note'] ?? ''),
                    'created_at' => $now,
                    'updated_at' => $now,
                ], ['date', 'customer_id', 'account_id', 'amount_tl', 'note', 'updated_at']);
            }

            if (isset($payload['logs']) && is_array($payload['logs'])) {
                $limitedLogs = array_slice($payload['logs'], 0, 500);
                $this->syncTable('activity_logs', $limitedLogs, fn ($l) => [
                    'id' => (string) ($l['id'] ?? ''),
                    'date' => (string) ($l['date'] ?? $now->toIso8601String()),
                    'user' => (string) ($l['user'] ?? 'Yönetici (Mavi İletişim)'),
                    'module' => (string) ($l['module'] ?? 'Sistem'),
                    'action' => (string) ($l['action'] ?? ''),
                    'type' => (string) ($l['type'] ?? 'info'),
                    'summary' => (string) ($l['summary'] ?? ''),
                    'changes' => json_encode($l['changes'] ?? [], JSON_UNESCAPED_UNICODE),
                    'detail' => (string) ($l['detail'] ?? ''),
                    'created_at' => $now,
                    'updated_at' => $now,
                ], ['date', 'user', 'module', 'action', 'type', 'summary', 'changes', 'detail', 'updated_at']);
            }
        });

        return response()->json(['ok' => true, 'syncedAt' => $now->toIso8601String()]);
    }

    public function reset(): JsonResponse
    {
        DB::transaction(function () {
            foreach ([
                'activity_logs', 'debt_payments', 'accessory_sales', 'expenses',
                'virmans', 'device_returns', 'sales', 'accessories', 'devices',
                'accounts', 'customers', 'app_settings',
            ] as $table) {
                DB::table($table)->delete();
            }
            $this->ensureMerkezKasa();
        });

        return response()->json(['ok' => true]);
    }

    public function sendBackupMail(Request $request): JsonResponse
    {
        $email = trim((string) $request->input('email', ''));
        if ($email !== '') {
            if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
                return response()->json(['ok' => false, 'message' => 'Geçerli bir e-posta adresi girin.'], 422);
            }
            DB::table('app_settings')->upsert([
                'key' => 'backupEmail',
                'value' => $email,
                'created_at' => now(),
                'updated_at' => now(),
            ], ['key'], ['value', 'updated_at']);
        }

        $exitCode = \Illuminate\Support\Facades\Artisan::call('backup:send-daily', $email !== '' ? ['--email' => $email] : []);
        $output = trim(\Illuminate\Support\Facades\Artisan::output());

        if ($exitCode !== 0) {
            return response()->json(['ok' => false, 'message' => $output ?: 'Yedek maili gönderilemedi.'], 422);
        }

        return response()->json(['ok' => true, 'message' => $output ?: 'Yedek maili gönderildi.']);
    }

    private function syncTable(string $table, array $items, callable $mapper, array $updateCols): void
    {
        $rows = [];
        $preserveExplicitDeletedAt = in_array($table, ['accounts', 'devices', 'accessories'], true);

        foreach ($items as $item) {
            $mapped = $mapper($item);
            if (($mapped['id'] ?? '') === '') {
                continue;
            }
            if (!$preserveExplicitDeletedAt) {
                $mapped['deleted_at'] = null;
            }
            $rows[] = $mapped;
        }

        if (empty($rows)) {
            return;
        }

        if (!$preserveExplicitDeletedAt && !in_array('deleted_at', $updateCols, true)) {
            $updateCols[] = 'deleted_at';
        }

        // Concurrent-safe upsert ONLY — never mass-delete rows created by another device!
        foreach (array_chunk($rows, 200) as $chunk) {
            DB::table($table)->upsert($chunk, ['id'], $updateCols);
        }
    }
}
