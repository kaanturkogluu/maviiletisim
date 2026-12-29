<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('app_settings', function (Blueprint $table) {
            $table->string('key', 64)->primary();
            $table->longText('value')->nullable();
            $table->timestamps();
        });

        Schema::create('customers', function (Blueprint $table) {
            $table->string('id', 64)->primary();
            $table->string('name');
            $table->string('tc_no', 11)->nullable()->index();
            $table->string('phone', 32)->nullable()->index();
            $table->string('type', 64)->default('Bireysel');
            $table->text('note')->nullable();
            $table->decimal('debt_to_customer_tl', 14, 2)->default(0);
            $table->timestamps();
        });

        Schema::create('accounts', function (Blueprint $table) {
            $table->string('id', 64)->primary();
            $table->string('name');
            $table->string('bank_name')->nullable();
            $table->string('type', 32)->default('banka')->index(); // merkez_kasa | banka | kredi_karti
            $table->string('card_number', 64)->nullable();
            $table->decimal('default_eft_fee', 10, 2)->default(0);
            $table->decimal('balance', 14, 2)->default(0);
            $table->decimal('last_month_balance', 14, 2)->default(0);
            $table->decimal('credit_limit', 14, 2)->nullable();
            $table->unsignedTinyInteger('statement_day')->nullable();
            $table->unsignedTinyInteger('due_day')->nullable();
            $table->decimal('month_in', 14, 2)->default(0);
            $table->decimal('month_out', 14, 2)->default(0);
            $table->string('color', 64)->nullable();
            $table->timestamp('deleted_at')->nullable()->index();
            $table->timestamps();
        });

        Schema::create('devices', function (Blueprint $table) {
            $table->string('id', 64)->primary();
            $table->string('category', 32)->default('telefon')->index(); // telefon | tablet
            $table->string('platform', 32)->default('Android')->index(); // Android | iPhone
            $table->string('brand')->nullable()->index();
            $table->string('model')->nullable()->index();
            $table->string('ram', 32)->nullable();
            $table->string('storage', 32)->nullable();
            $table->string('color', 64)->nullable();
            $table->string('imei', 64)->nullable()->index();
            $table->string('imei2', 64)->nullable();
            $table->string('serial_no', 64)->nullable()->index();
            $table->string('stock_code', 32)->nullable()->index();
            $table->string('condition', 32)->default('İkinci El');
            $table->string('region', 32)->default('Yurt İçi');
            $table->string('invoice_type', 16)->default('MF');
            $table->unsignedTinyInteger('battery_health')->nullable();
            $table->string('warranty_end', 32)->nullable();
            $table->string('status', 32)->default('Stokta')->index();
            $table->string('purchased_from_id', 64)->nullable()->index();
            $table->string('purchase_payment_account_id', 64)->nullable()->index();
            $table->string('purchase_currency', 16)->default('TL');
            $table->decimal('purchase_qty', 12, 4)->default(1);
            $table->decimal('purchase_rate', 14, 4)->default(0);
            $table->decimal('purchase_price_tl', 14, 2)->default(0);
            $table->decimal('sale_price_tl', 14, 2)->default(0);
            $table->string('purchase_date', 64)->nullable();
            $table->json('notes')->nullable();
            $table->text('note')->nullable();
            $table->json('purchase_history')->nullable();
            $table->timestamps();
        });

        Schema::create('accessories', function (Blueprint $table) {
            $table->string('id', 64)->primary();
            $table->string('device_platform', 32)->default('Evrensel');
            $table->string('device_brand')->nullable();
            $table->string('device_model')->nullable();
            $table->string('barcode', 64)->nullable()->index();
            $table->string('name');
            $table->string('category', 64)->default('Diğer')->index();
            $table->integer('stock')->default(0);
            $table->integer('min_stock')->default(5);
            $table->decimal('purchase_price', 14, 2)->default(0);
            $table->decimal('sale_price', 14, 2)->default(0);
            $table->timestamps();
        });

        Schema::create('sales', function (Blueprint $table) {
            $table->string('id', 64)->primary();
            $table->string('date', 64)->index();
            $table->string('customer_id', 64)->nullable()->index();
            $table->string('device_id', 64)->nullable()->index();
            $table->string('method', 64)->default('nakit');
            $table->string('method_label')->nullable();
            $table->decimal('total_amount_tl', 14, 2)->default(0);
            $table->decimal('purchase_cost_tl', 14, 2)->default(0);
            $table->decimal('cash_amount_tl', 14, 2)->default(0);
            $table->string('cash_currency', 16)->default('TL');
            $table->decimal('cash_qty', 12, 4)->default(0);
            $table->decimal('cash_rate', 14, 4)->default(0);
            $table->json('cash_payments')->nullable();
            $table->decimal('card_amount_tl', 14, 2)->default(0);
            $table->string('card_account_id', 64)->nullable()->index();
            $table->json('card_payments')->nullable();
            $table->json('trade_in_devices')->nullable();
            $table->json('gift_accessories')->nullable();
            $table->decimal('gift_cost_tl', 14, 2)->default(0);
            $table->json('device_snapshot')->nullable();
            $table->text('note')->nullable();
            $table->timestamps();
        });

        Schema::create('device_returns', function (Blueprint $table) {
            $table->string('id', 64)->primary();
            $table->string('date', 64)->index();
            $table->string('device_id', 64)->nullable()->index();
            $table->string('customer_id', 64)->nullable()->index();
            $table->string('return_method')->nullable();
            $table->string('refund_account_id', 64)->nullable()->index();
            $table->string('currency', 16)->default('TL');
            $table->decimal('qty', 12, 4)->default(1);
            $table->decimal('rate', 14, 4)->default(0);
            $table->decimal('amount_tl', 14, 2)->default(0);
            $table->string('stock_action', 32)->default('Stokta');
            $table->text('reason')->nullable();
            $table->json('settlement')->nullable();
            $table->json('exchange')->nullable();
            $table->json('device_snapshot')->nullable();
            $table->timestamps();
        });

        Schema::create('virmans', function (Blueprint $table) {
            $table->string('id', 64)->primary();
            $table->string('date', 64)->index();
            $table->string('from_account_id', 64)->index();
            $table->string('to_account_id', 64)->index();
            $table->decimal('amount_tl', 14, 2)->default(0);
            $table->decimal('eft_fee_tl', 10, 2)->default(0);
            $table->text('note')->nullable();
            $table->timestamps();
        });

        Schema::create('expenses', function (Blueprint $table) {
            $table->string('id', 64)->primary();
            $table->string('date', 64)->index();
            $table->string('expense_type');
            $table->string('account_id', 64)->index();
            $table->decimal('amount_tl', 14, 2)->default(0);
            $table->text('note')->nullable();
            $table->timestamps();
        });

        Schema::create('accessory_sales', function (Blueprint $table) {
            $table->string('id', 64)->primary();
            $table->string('date', 64)->index();
            $table->string('accessory_id', 64)->nullable()->index();
            $table->string('accessory_name');
            $table->string('category', 64)->nullable();
            $table->string('device_model')->nullable();
            $table->string('customer_id', 64)->nullable()->index();
            $table->integer('qty')->default(1);
            $table->decimal('unit_cost_tl', 14, 2)->default(0);
            $table->decimal('unit_sale_tl', 14, 2)->default(0);
            $table->decimal('total_sale_tl', 14, 2)->default(0);
            $table->decimal('total_cost_tl', 14, 2)->default(0);
            $table->boolean('is_gift')->default(false)->index();
            $table->string('payment_method', 32)->default('nakit');
            $table->string('account_id', 64)->nullable()->index();
            $table->string('linked_sale_id', 64)->nullable()->index();
            $table->text('note')->nullable();
            $table->timestamps();
        });

        Schema::create('debt_payments', function (Blueprint $table) {
            $table->string('id', 64)->primary();
            $table->string('date', 64)->index();
            $table->string('customer_id', 64)->index();
            $table->string('account_id', 64)->index();
            $table->decimal('amount_tl', 14, 2)->default(0);
            $table->text('note')->nullable();
            $table->timestamps();
        });

        Schema::create('activity_logs', function (Blueprint $table) {
            $table->string('id', 64)->primary();
            $table->string('date', 64)->index();
            $table->string('user')->default('Yönetici (Mavi İletişim)');
            $table->string('module', 64)->index();
            $table->string('action');
            $table->string('type', 32)->default('info');
            $table->text('summary')->nullable();
            $table->json('changes')->nullable();
            $table->text('detail')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('activity_logs');
        Schema::dropIfExists('debt_payments');
        Schema::dropIfExists('accessory_sales');
        Schema::dropIfExists('expenses');
        Schema::dropIfExists('virmans');
        Schema::dropIfExists('device_returns');
        Schema::dropIfExists('sales');
        Schema::dropIfExists('accessories');
        Schema::dropIfExists('devices');
        Schema::dropIfExists('accounts');
        Schema::dropIfExists('customers');
        Schema::dropIfExists('app_settings');
    }
};
