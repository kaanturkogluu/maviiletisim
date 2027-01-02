<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('accessories', function (Blueprint $table) {
            if (! Schema::hasColumn('accessories', 'purchased_from_id')) {
                $table->string('purchased_from_id', 64)->nullable()->after('sale_price');
            }
            if (! Schema::hasColumn('accessories', 'purchase_payment_account_id')) {
                $table->string('purchase_payment_account_id', 64)->nullable()->after('purchased_from_id');
            }
        });
    }

    public function down(): void
    {
        Schema::table('accessories', function (Blueprint $table) {
            if (Schema::hasColumn('accessories', 'purchase_payment_account_id')) {
                $table->dropColumn('purchase_payment_account_id');
            }
            if (Schema::hasColumn('accessories', 'purchased_from_id')) {
                $table->dropColumn('purchased_from_id');
            }
        });
    }
};
