<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('automated_messages', function (Blueprint $table) {
            $table->id('id');
            $table->string('question_for', 255)->default('customer');
            $table->string('question', 255);
            $table->string('message', 255)->nullable();
            $table->boolean('status')->default(true);
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
        });
        Schema::create('contacts', function (Blueprint $table) {
            $table->id('id');
            $table->string('name', 100);
            $table->string('email', 100);
            $table->text('subject');
            $table->text('message');
            $table->tinyInteger('seen')->default(0);
            $table->string('feedback', 255)->default('0');
            $table->longText('reply')->nullable();
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
        });
        Schema::create('conversations', function (Blueprint $table) {
            $table->id('id');
            $table->unsignedBigInteger('sender_id');
            $table->string('sender_type', 255);
            $table->unsignedBigInteger('receiver_id');
            $table->string('receiver_type', 255);
            $table->unsignedBigInteger('last_message_id')->nullable();
            $table->timestamp('last_message_time')->nullable();
            $table->integer('unread_message_count')->default(0);
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
        });
        Schema::create('customer_addresses', function (Blueprint $table) {
            $table->id('id');
            $table->string('address_type', 100);
            $table->string('contact_person_number', 20);
            $table->text('address')->nullable();
            $table->string('latitude', 255)->nullable();
            $table->string('longitude', 255)->nullable();
            $table->unsignedBigInteger('user_id')->nullable();
            $table->string('contact_person_name', 100)->nullable();
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
            $table->unsignedBigInteger('zone_id');
            $table->string('floor', 255)->nullable();
            $table->string('road', 255)->nullable();
            $table->string('house', 255)->nullable();
        });
        Schema::create('guests', function (Blueprint $table) {
            $table->id('id');
            $table->string('ip_address', 255)->nullable();
            $table->string('fcm_token', 255)->nullable();
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
        });
        Schema::create('loyalty_point_transactions', function (Blueprint $table) {
            $table->id('id');
            $table->unsignedBigInteger('user_id')->nullable();
            $table->char('transaction_id', 36);
            $table->decimal('credit', 24, 3)->default(0.000);
            $table->decimal('debit', 24, 3)->default(0.000);
            $table->decimal('balance', 24, 3)->default(0.000);
            $table->string('reference', 191)->nullable();
            $table->string('transaction_type', 191)->nullable();
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
        });
        Schema::create('messages', function (Blueprint $table) {
            $table->id('id');
            $table->unsignedBigInteger('conversation_id')->nullable();
            $table->unsignedBigInteger('sender_id')->nullable();
            $table->text('message')->nullable();
            $table->text('file')->nullable();
            $table->boolean('is_seen')->default(false);
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
            $table->unsignedBigInteger('order_id')->nullable();
        });
        Schema::create('monthly_order_reminders', function (Blueprint $table) {
            $table->id('id');
            $table->unsignedBigInteger('user_id')->nullable();
            $table->unsignedBigInteger('order_id')->nullable();
            $table->unsignedInteger('module_id')->nullable();
            $table->string('module_type', 50)->nullable();
            $table->string('zone_id', 255)->nullable();
            $table->date('remind_at')->nullable();
            $table->timestamp('dispatched_at')->nullable();
            $table->timestamp('notified_at')->nullable();
            $table->enum('status', ['pending', 'sent', 'cancelled'])->default('pending');
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
            $table->index(['remind_at', 'status'], 'monthly_order_reminders_1_index');
            $table->index(['user_id', 'order_id'], 'monthly_order_reminders_2_index');
        });
        Schema::create('pro_customer_benefit_settings', function (Blueprint $table) {
            $table->id('id');
            $table->string('benefit_type', 50);
            $table->string('module_type', 50)->nullable();
            $table->json('settings');
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
            $table->unique(['benefit_type', 'module_type'], 'pro_customer_benefit_settings_1_unique');
        });
        Schema::create('pro_customer_faqs', function (Blueprint $table) {
            $table->id('id');
            $table->string('question', 150);
            $table->text('answer');
            $table->unsignedInteger('priority')->default(0);
            $table->boolean('status')->default(true);
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
        });
        Schema::create('pro_customer_subscription_plans', function (Blueprint $table) {
            $table->id('id');
            $table->string('plan_name', 191);
            $table->enum('plan_type', ['free_trial', 'paid'])->default('paid');
            $table->double('price')->default(0);
            $table->integer('duration')->default(0);
            $table->boolean('status')->default(true);
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
        });
        Schema::create('pro_customer_subscriptions', function (Blueprint $table) {
            $table->id('id');
            $table->unsignedBigInteger('user_id');
            $table->unsignedBigInteger('plan_id')->nullable();
            $table->string('plan_name', 191);
            $table->enum('plan_type', ['free_trial', 'paid'])->default('paid');
            $table->double('plan_price')->default(0);
            $table->dateTime('start_at');
            $table->dateTime('end_at');
            $table->enum('status', ['active', 'expired', 'canceled'])->default('active');
            $table->boolean('auto_renew')->default(false);
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
            $table->index(['user_id', 'status'], 'pro_customer_subscriptions_1_index');
            $table->index(['plan_id'], 'pro_customer_subscriptions_2_index');
            $table->index(['end_at'], 'pro_customer_subscriptions_3_index');
        });
        Schema::create('pro_customer_transactions', function (Blueprint $table) {
            $table->id('id');
            $table->unsignedBigInteger('user_id');
            $table->unsignedBigInteger('subscription_id')->nullable();
            $table->unsignedBigInteger('plan_id')->nullable();
            $table->string('transaction_reference', 191)->nullable();
            $table->string('plan_name', 191);
            $table->enum('plan_type', ['free_trial', 'paid'])->default('paid');
            $table->double('plan_price')->default(0);
            $table->double('amount')->default(0);
            $table->string('payment_method', 100)->nullable();
            $table->enum('payment_status', ['success', 'pending', 'failed', 'refunded'])->default('pending');
            $table->dateTime('start_at')->nullable();
            $table->dateTime('end_at')->nullable();
            $table->unsignedInteger('order_count')->default(0);
            $table->dateTime('paid_at')->nullable();
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
            $table->index(['user_id'], 'pro_customer_transactions_1_index');
            $table->index(['subscription_id'], 'pro_customer_transactions_2_index');
            $table->index(['plan_id'], 'pro_customer_transactions_3_index');
            $table->index(['transaction_reference'], 'pro_customer_transactions_4_index');
            $table->index(['payment_method'], 'pro_customer_transactions_5_index');
            $table->index(['payment_status'], 'pro_customer_transactions_6_index');
            $table->index(['paid_at'], 'pro_customer_transactions_7_index');
        });
        Schema::create('recent_searches', function (Blueprint $table) {
            $table->id('id');
            $table->unsignedBigInteger('user_id')->nullable();
            $table->unsignedBigInteger('module_id')->nullable();
            $table->string('user_type', 255)->nullable();
            $table->string('route_name', 255)->nullable();
            $table->string('route_uri', 255)->nullable();
            $table->string('route_full_url', 255)->nullable();
            $table->string('keyword', 255)->nullable();
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
        });
        Schema::create('search_logs', function (Blueprint $table) {
            $table->id('id');
            $table->string('keyword', 255);
            $table->unsignedBigInteger('user_id')->nullable();
            $table->string('guest_id', 255)->nullable();
            $table->unsignedInteger('module_id');
            $table->string('zone_id', 255);
            $table->unsignedInteger('result_count')->default(0);
            $table->timestamp('created_at')->useCurrent();
            $table->index(['module_id', 'zone_id', 'created_at'], 'search_logs_1_index');
            $table->index(['keyword', 'module_id', 'zone_id'], 'search_logs_2_index');
        });
        Schema::create('user_files', function (Blueprint $table) {
            $table->id('id');
            $table->unsignedBigInteger('user_id');
            $table->string('file_name', 255);
            $table->string('storage', 255)->default('public');
            $table->string('mime_type', 255)->nullable();
            $table->string('type', 255)->nullable();
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
            $table->index(['user_id'], 'user_files_1_index');
        });
        Schema::create('user_infos', function (Blueprint $table) {
            $table->id('id');
            $table->string('f_name', 100)->nullable();
            $table->string('l_name', 100)->nullable();
            $table->string('phone', 20)->nullable();
            $table->string('email', 100)->nullable();
            $table->string('image', 100)->nullable();
            $table->unsignedBigInteger('admin_id')->nullable();
            $table->unsignedBigInteger('user_id')->nullable();
            $table->unsignedBigInteger('vendor_id')->nullable();
            $table->unsignedBigInteger('deliveryman_id')->nullable();
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
            $table->unsignedBigInteger('store_id')->nullable();
            $table->index(['store_id'], 'user_infos_1_index');
        });
        Schema::create('user_notifications', function (Blueprint $table) {
            $table->id('id');
            $table->text('data')->nullable();
            $table->boolean('status')->default(true);
            $table->unsignedBigInteger('user_id')->nullable();
            $table->unsignedBigInteger('vendor_id')->nullable();
            $table->unsignedBigInteger('delivery_man_id')->nullable();
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
            $table->string('order_type', 255)->nullable();
            $table->unsignedBigInteger('serviceman_id')->nullable();
            $table->unsignedBigInteger('store_id')->nullable();
            $table->index(['user_id', 'updated_at'], 'user_notifications_1_index');
            $table->index(['vendor_id', 'updated_at'], 'user_notifications_2_index');
            $table->index(['delivery_man_id', 'updated_at'], 'user_notifications_3_index');
            $table->index(['serviceman_id', 'updated_at'], 'user_notifications_4_index');
            $table->index(['store_id'], 'user_notifications_5_index');
        });
        Schema::create('visitor_logs', function (Blueprint $table) {
            $table->id('id');
            $table->string('visitor_log_type', 255);
            $table->unsignedBigInteger('visitor_log_id');
            $table->unsignedBigInteger('user_id')->nullable();
            $table->integer('visit_count')->default(0);
            $table->integer('order_count')->default(0);
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
        });
        Schema::create('wishlists', function (Blueprint $table) {
            $table->id('id');
            $table->unsignedBigInteger('user_id');
            $table->unsignedBigInteger('item_id')->nullable();
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
            $table->unsignedBigInteger('store_id')->nullable();
            $table->unsignedBigInteger('service_id')->nullable();
            $table->index(['user_id'], 'wishlists_1_index');
            $table->index(['item_id'], 'wishlists_2_index');
            $table->index(['store_id'], 'wishlists_3_index');
            $table->index(['service_id'], 'wishlists_4_index');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('wishlists');
        Schema::dropIfExists('visitor_logs');
        Schema::dropIfExists('user_notifications');
        Schema::dropIfExists('user_infos');
        Schema::dropIfExists('user_files');
        Schema::dropIfExists('search_logs');
        Schema::dropIfExists('recent_searches');
        Schema::dropIfExists('pro_customer_transactions');
        Schema::dropIfExists('pro_customer_subscriptions');
        Schema::dropIfExists('pro_customer_subscription_plans');
        Schema::dropIfExists('pro_customer_faqs');
        Schema::dropIfExists('pro_customer_benefit_settings');
        Schema::dropIfExists('monthly_order_reminders');
        Schema::dropIfExists('messages');
        Schema::dropIfExists('loyalty_point_transactions');
        Schema::dropIfExists('guests');
        Schema::dropIfExists('customer_addresses');
        Schema::dropIfExists('conversations');
        Schema::dropIfExists('contacts');
        Schema::dropIfExists('automated_messages');
    }
};
