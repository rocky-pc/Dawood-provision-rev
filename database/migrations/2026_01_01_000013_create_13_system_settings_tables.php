<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('addon_settings', function (Blueprint $table) {
            $table->char('id', 36)->primary();
            $table->string('key_name', 191)->nullable();
            $table->longText('live_values')->nullable();
            $table->longText('test_values')->nullable();
            $table->string('settings_type', 255)->nullable();
            $table->string('mode', 20)->default('live');
            $table->boolean('is_active')->default(true);
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
            $table->longText('additional_data')->nullable();
            $table->index(['id'], 'addon_settings_1_index');
        });
        Schema::create('analytic_scripts', function (Blueprint $table) {
            $table->id('id');
            $table->string('name', 255);
            $table->string('type', 255)->nullable();
            $table->text('script_id')->nullable();
            $table->longText('script')->nullable();
            $table->boolean('is_active')->default(false);
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
        });
        Schema::create('business_settings', function (Blueprint $table) {
            $table->id('id');
            $table->string('key', 255);
            $table->text('value')->nullable();
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
        });
        Schema::create('currencies', function (Blueprint $table) {
            $table->id('id');
            $table->string('country', 255)->nullable();
            $table->string('currency_code', 255)->nullable();
            $table->string('currency_symbol', 255)->nullable();
            $table->decimal('exchange_rate', 8, 2)->nullable();
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
        });
        Schema::create('data_settings', function (Blueprint $table) {
            $table->id('id');
            $table->string('key', 255)->nullable();
            $table->text('value')->nullable();
            $table->string('type', 255)->nullable();
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
        });
        Schema::create('email_templates', function (Blueprint $table) {
            $table->id('id');
            $table->string('title', 100)->nullable();
            $table->text('body')->nullable();
            $table->string('background_image', 100)->nullable();
            $table->string('image', 100)->nullable();
            $table->string('logo', 100)->nullable();
            $table->string('icon', 100)->nullable();
            $table->string('button_name', 100)->nullable();
            $table->string('button_url', 255)->nullable();
            $table->string('footer_text', 255)->nullable();
            $table->string('copyright_text', 255)->nullable();
            $table->string('type', 255)->nullable();
            $table->string('email_type', 255)->nullable();
            $table->string('email_template', 255)->nullable();
            $table->boolean('privacy')->default(false);
            $table->boolean('refund')->default(false);
            $table->boolean('cancelation')->default(false);
            $table->boolean('contact')->default(false);
            $table->boolean('facebook')->default(false);
            $table->boolean('instagram')->default(false);
            $table->boolean('twitter')->default(false);
            $table->boolean('linkedin')->default(false);
            $table->boolean('pinterest')->default(false);
            $table->boolean('status')->default(true);
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
            $table->text('body_2')->nullable();
        });
        Schema::create('erp_api_tokens', function (Blueprint $table) {
            $table->id('id');
            $table->string('name', 100);
            $table->string('api_key', 64);
            $table->string('api_secret', 64);
            $table->string('webhook_url', 500)->nullable();
            $table->boolean('is_active')->default(true);
            $table->timestamp('last_used_at')->nullable();
            $table->timestamp('webhook_last_dispatched_at')->nullable();
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
            $table->unique(['api_key'], 'erp_api_tokens_1_unique');
        });
        Schema::create('module_types', function (Blueprint $table) {
            $table->id('id');
            $table->string('type', 191)->nullable();
            $table->text('description')->nullable();
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
        });
        Schema::create('modules', function (Blueprint $table) {
            $table->id('id');
            $table->string('module_name', 191);
            $table->string('module_type', 191);
            $table->string('thumbnail', 255)->nullable();
            $table->boolean('status')->default(true);
            $table->integer('stores_count')->default(0);
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
            $table->string('icon', 191)->nullable();
            $table->integer('theme_id')->default(1);
            $table->text('description')->nullable();
            $table->string('short_description', 1000)->nullable();
            $table->boolean('all_zone_service')->default(false);
            $table->string('slug', 255)->nullable();
        });
        Schema::create('notification_delivery_logs', function (Blueprint $table) {
            $table->id('id');
            $table->string('dedupe_key', 64);
            $table->string('notification');
            $table->string('channel', 32);
            $table->string('recipient_type', 32)->nullable();
            $table->string('recipient_id', 64)->nullable();
            $table->string('status', 16)->default('pending');
            $table->unsignedSmallInteger('attempts')->default(0);
            $table->text('error')->nullable();
            $table->timestamp('sent_at')->nullable();
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
            $table->unique(['dedupe_key'], 'notification_delivery_logs_1_unique');
            $table->index(['notification', 'status'], 'notification_delivery_logs_2_index');
            $table->index(['recipient_type', 'recipient_id'], 'notification_delivery_logs_3_index');
            $table->index(['created_at'], 'notification_delivery_logs_4_index');
        });
        Schema::create('notification_messages', function (Blueprint $table) {
            $table->id('id');
            $table->string('module_type', 255)->nullable();
            $table->string('key', 255)->nullable();
            $table->text('message')->nullable();
            $table->boolean('status')->default(true);
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
        });
        Schema::create('notification_settings', function (Blueprint $table) {
            $table->id('id');
            $table->string('title', 255)->nullable();
            $table->text('sub_title')->nullable();
            $table->string('key', 255)->nullable();
            $table->enum('type', ['admin', 'customer', 'store', 'deliveryman', 'provider'])->nullable()->default('admin');
            $table->enum('mail_status', ['active', 'inactive', 'disable'])->default('disable');
            $table->enum('sms_status', ['active', 'inactive', 'disable'])->default('disable');
            $table->enum('push_notification_status', ['active', 'inactive', 'disable'])->default('disable');
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
            $table->string('module_type', 20)->default('all');
            $table->unique(['type', 'key', 'module_type'], 'notification_settings_1_unique');
        });
        Schema::create('notifications', function (Blueprint $table) {
            $table->id('id');
            $table->string('title', 191)->nullable();
            $table->text('description')->nullable();
            $table->string('image', 50)->nullable();
            $table->boolean('status')->default(true);
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
            $table->string('tergat', 255)->nullable();
            $table->unsignedBigInteger('zone_id')->nullable();
        });
        Schema::create('priority_lists', function (Blueprint $table) {
            $table->id('id');
            $table->string('name', 255);
            $table->string('value', 255);
            $table->string('type', 255);
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
        });
        Schema::create('soft_credentials', function (Blueprint $table) {
            $table->id('id');
            $table->string('key', 255)->nullable();
            $table->longText('value')->nullable();
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
        });
        Schema::create('storages', function (Blueprint $table) {
            $table->id('id');
            $table->string('data_type', 255);
            $table->unsignedBigInteger('data_id');
            $table->string('key', 255)->nullable();
            $table->string('value', 255);
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
            $table->index(['data_id'], 'storages_1_index');
            $table->index(['value'], 'storages_2_index');
            $table->index(['data_type', 'data_id'], 'storages_3_index');
        });
        Schema::create('translations', function (Blueprint $table) {
            $table->id('id');
            $table->string('translationable_type', 255);
            $table->unsignedBigInteger('translationable_id');
            $table->string('locale', 255);
            $table->string('key', 255)->nullable();
            $table->text('value')->nullable();
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
            $table->index(['translationable_id'], 'translations_1_index');
            $table->index(['locale'], 'translations_2_index');
            $table->index(['translationable_type', 'translationable_id', 'locale'], 'translations_3_index');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('translations');
        Schema::dropIfExists('storages');
        Schema::dropIfExists('soft_credentials');
        Schema::dropIfExists('priority_lists');
        Schema::dropIfExists('notifications');
        Schema::dropIfExists('notification_settings');
        Schema::dropIfExists('notification_messages');
        Schema::dropIfExists('notification_delivery_logs');
        Schema::dropIfExists('modules');
        Schema::dropIfExists('module_types');
        Schema::dropIfExists('erp_api_tokens');
        Schema::dropIfExists('email_templates');
        Schema::dropIfExists('data_settings');
        Schema::dropIfExists('currencies');
        Schema::dropIfExists('business_settings');
        Schema::dropIfExists('analytic_scripts');
        Schema::dropIfExists('addon_settings');
    }
};
