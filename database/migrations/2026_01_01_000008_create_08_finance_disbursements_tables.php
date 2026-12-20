<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('account_transactions', function (Blueprint $table) {
            $table->id('id');
            $table->string('from_type', 255);
            $table->bigInteger('from_id');
            $table->decimal('current_balance', 24, 2);
            $table->decimal('amount', 24, 2);
            $table->string('method', 255);
            $table->string('ref', 255)->nullable();
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
            $table->string('type', 20)->default('collected');
            $table->string('created_by', 20)->default('admin');
        });
        Schema::create('admin_wallets', function (Blueprint $table) {
            $table->id('id');
            $table->unsignedBigInteger('admin_id');
            $table->decimal('total_commission_earning', 24, 2)->default(0.00);
            $table->decimal('digital_received', 24, 2)->default(0.00);
            $table->decimal('manual_received', 24, 2)->default(0.00);
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
            $table->decimal('delivery_charge', 24, 3)->default(0.000);
        });
        Schema::create('delivery_man_wallets', function (Blueprint $table) {
            $table->id('id');
            $table->unsignedBigInteger('delivery_man_id');
            $table->decimal('collected_cash', 24, 2)->default(0.00);
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
            $table->decimal('total_earning', 24, 2)->default(0.00);
            $table->decimal('total_withdrawn', 24, 2)->default(0.00);
            $table->decimal('pending_withdraw', 24, 2)->default(0.00);
            $table->index(['delivery_man_id'], 'delivery_man_wallets_1_index');
        });
        Schema::create('disbursement_details', function (Blueprint $table) {
            $table->id('id');
            $table->unsignedBigInteger('disbursement_id');
            $table->unsignedBigInteger('store_id')->nullable();
            $table->unsignedBigInteger('delivery_man_id')->nullable();
            $table->decimal('disbursement_amount', 23, 3)->default(0.000);
            $table->unsignedBigInteger('payment_method');
            $table->string('status', 255)->default('pending');
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
            $table->unsignedBigInteger('vendor_id')->nullable();
            $table->index(['vendor_id'], 'disbursement_details_1_index');
        });
        Schema::create('disbursement_withdrawal_methods', function (Blueprint $table) {
            $table->id('id');
            $table->unsignedBigInteger('store_id')->nullable();
            $table->unsignedBigInteger('delivery_man_id')->nullable();
            $table->unsignedBigInteger('withdrawal_method_id');
            $table->string('method_name', 255);
            $table->text('method_fields');
            $table->tinyInteger('is_default')->default(0);
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
            $table->unsignedBigInteger('vendor_id')->nullable();
            $table->index(['vendor_id'], 'disbursement_withdrawal_methods_1_index');
        });
        Schema::create('disbursements', function (Blueprint $table) {
            $table->id('id');
            $table->string('title', 255);
            $table->text('description')->nullable();
            $table->decimal('total_amount', 23, 3)->default(0.000);
            $table->string('status', 255)->default('pending');
            $table->string('created_for', 255);
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
        });
        Schema::create('expenses', function (Blueprint $table) {
            $table->id('id');
            $table->string('type', 255)->default('custom');
            $table->decimal('amount', 23, 3)->default(0.000);
            $table->unsignedBigInteger('order_id')->nullable();
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
            $table->text('description')->nullable();
            $table->string('created_by', 50)->nullable()->default('admin');
            $table->unsignedBigInteger('store_id')->nullable();
            $table->unsignedBigInteger('delivery_man_id')->nullable();
            $table->unsignedBigInteger('user_id')->nullable();
            $table->unsignedBigInteger('trip_id')->nullable();
            $table->unsignedBigInteger('ride_id')->nullable();
            $table->unsignedBigInteger('service_booking_id')->nullable();
            $table->index(['service_booking_id'], 'expenses_1_index');
        });
        Schema::create('offline_payment_methods', function (Blueprint $table) {
            $table->id('id');
            $table->string('method_name', 255);
            $table->text('method_fields');
            $table->text('method_informations');
            $table->tinyInteger('status')->default(0);
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
        });
        Schema::create('offline_payments', function (Blueprint $table) {
            $table->id('id');
            $table->unsignedBigInteger('order_id');
            $table->longText('payment_info')->nullable();
            $table->string('status', 10)->default('pending');
            $table->text('note')->nullable();
            $table->text('customer_note')->nullable();
            $table->text('method_fields')->nullable();
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
        });
        Schema::create('payment_requests', function (Blueprint $table) {
            $table->char('id', 36)->primary();
            $table->string('payer_id', 64)->nullable();
            $table->string('receiver_id', 64)->nullable();
            $table->decimal('payment_amount', 24, 2)->default(0.00);
            $table->string('gateway_callback_url', 191)->nullable();
            $table->string('success_hook', 100)->nullable();
            $table->string('failure_hook', 100)->nullable();
            $table->string('transaction_id', 100)->nullable();
            $table->string('currency_code', 20)->default('USD');
            $table->string('payment_method', 50)->nullable();
            $table->longText('additional_data')->nullable();
            $table->boolean('is_paid')->default(false);
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
            $table->longText('payer_information')->nullable();
            $table->string('external_redirect_link', 255)->nullable();
            $table->longText('receiver_information')->nullable();
            $table->string('attribute_id', 64)->nullable();
            $table->string('attribute', 255)->nullable();
            $table->string('payment_platform', 255)->nullable();
        });
        Schema::create('provide_d_m_earnings', function (Blueprint $table) {
            $table->id('id');
            $table->unsignedBigInteger('delivery_man_id');
            $table->decimal('amount', 24, 2)->default(0.00);
            $table->string('method', 255)->nullable();
            $table->string('ref', 255)->nullable();
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
        });
        Schema::create('wallet_bonuses', function (Blueprint $table) {
            $table->id('id');
            $table->string('title', 255);
            $table->text('description')->nullable();
            $table->string('bonus_type', 255);
            $table->decimal('bonus_amount', 23, 3)->default(0.000);
            $table->decimal('minimum_add_amount', 23, 3)->default(0.000);
            $table->decimal('maximum_bonus_amount', 23, 3)->default(0.000);
            $table->date('start_date')->nullable();
            $table->date('end_date')->nullable();
            $table->boolean('status')->default(true);
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
        });
        Schema::create('wallet_payments', function (Blueprint $table) {
            $table->id('id');
            $table->unsignedBigInteger('user_id');
            $table->string('transaction_ref', 255)->nullable();
            $table->decimal('amount', 8, 2)->default(0.00);
            $table->string('payment_status', 50);
            $table->string('payment_method', 100);
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
        });
        Schema::create('wallet_transactions', function (Blueprint $table) {
            $table->id('id');
            $table->unsignedBigInteger('user_id')->nullable();
            $table->char('transaction_id', 36);
            $table->decimal('credit', 24, 3)->default(0.000);
            $table->decimal('debit', 24, 3)->default(0.000);
            $table->decimal('admin_bonus', 24, 3)->default(0.000);
            $table->decimal('balance', 24, 3)->default(0.000);
            $table->string('transaction_type', 191)->nullable();
            $table->string('reference', 191)->nullable();
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
        });
        Schema::create('withdraw_requests', function (Blueprint $table) {
            $table->id('id');
            $table->unsignedBigInteger('vendor_id')->nullable();
            $table->unsignedBigInteger('admin_id')->nullable();
            $table->string('transaction_note', 255)->nullable();
            $table->decimal('amount', 23, 3)->default(0.000);
            $table->boolean('approved')->default(false);
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
            $table->unsignedBigInteger('delivery_man_id')->nullable();
            $table->unsignedBigInteger('withdrawal_method_id')->nullable();
            $table->longText('withdrawal_method_fields')->nullable();
            $table->string('type', 20)->default('manual');
            $table->text('sender_note')->nullable();
            $table->string('user_note', 255)->nullable();
        });
        Schema::create('withdrawal_methods', function (Blueprint $table) {
            $table->id('id');
            $table->string('method_name', 255);
            $table->text('method_fields');
            $table->tinyInteger('is_default')->default(0);
            $table->tinyInteger('is_active')->default(1);
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('withdrawal_methods');
        Schema::dropIfExists('withdraw_requests');
        Schema::dropIfExists('wallet_transactions');
        Schema::dropIfExists('wallet_payments');
        Schema::dropIfExists('wallet_bonuses');
        Schema::dropIfExists('provide_d_m_earnings');
        Schema::dropIfExists('payment_requests');
        Schema::dropIfExists('offline_payments');
        Schema::dropIfExists('offline_payment_methods');
        Schema::dropIfExists('expenses');
        Schema::dropIfExists('disbursements');
        Schema::dropIfExists('disbursement_withdrawal_methods');
        Schema::dropIfExists('disbursement_details');
        Schema::dropIfExists('delivery_man_wallets');
        Schema::dropIfExists('admin_wallets');
        Schema::dropIfExists('account_transactions');
    }
};
