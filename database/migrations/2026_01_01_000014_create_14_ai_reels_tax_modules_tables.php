<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('ai_conversations', function (Blueprint $table) {
            $table->id('id');
            $table->unsignedBigInteger('user_id')->nullable();
            $table->string('guest_id', 255)->nullable();
            $table->unsignedBigInteger('module_id')->nullable();
            $table->unsignedBigInteger('zone_id')->nullable();
            $table->string('title', 255)->nullable();
            $table->enum('status', ['active', 'archived'])->default('active');
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
            $table->index(['user_id'], 'ai_conversations_1_index');
            $table->index(['guest_id'], 'ai_conversations_2_index');
            $table->index(['user_id', 'status', 'module_id', 'zone_id', 'updated_at'], 'ai_conversations_3_index');
            $table->index(['guest_id', 'status', 'module_id', 'zone_id', 'updated_at'], 'ai_conversations_4_index');
        });
        Schema::create('ai_messages', function (Blueprint $table) {
            $table->id('id');
            $table->unsignedBigInteger('conversation_id');
            $table->enum('role', ['user', 'assistant', 'tool']);
            $table->longText('content')->nullable();
            $table->string('tool_name', 255)->nullable();
            $table->json('metadata')->nullable();
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
            $table->index(['conversation_id'], 'ai_messages_1_index');
        });
        Schema::create('customer_preference_summaries', function (Blueprint $table) {
            $table->id('id');
            $table->unsignedBigInteger('user_id');
            $table->unsignedBigInteger('module_id')->nullable();
            $table->json('top_items')->nullable();
            $table->json('top_categories')->nullable();
            $table->json('top_stores')->nullable();
            $table->json('ai_keywords')->nullable();
            $table->json('keyword_item_ids')->nullable();
            $table->json('keyword_category_ids')->nullable();
            $table->json('keyword_store_ids')->nullable();
            $table->unsignedInteger('update_count')->default(0);
            $table->timestamp('last_rebuilt_at')->nullable();
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
            $table->unique(['user_id', 'module_id'], 'customer_preference_summaries_1_unique');
            $table->index(['update_count'], 'customer_preference_summaries_2_index');
        });
        Schema::create('customer_preferences', function (Blueprint $table) {
            $table->id('id');
            $table->unsignedBigInteger('user_id');
            $table->string('preference_type', 30);
            $table->unsignedBigInteger('reference_id');
            $table->decimal('score', 10, 2)->default(0.00);
            $table->unsignedBigInteger('module_id')->nullable();
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
            $table->unique(['user_id', 'preference_type', 'reference_id', 'module_id'], 'customer_preferences_1_unique');
            $table->index(['user_id', 'preference_type', 'module_id', 'score'], 'customer_preferences_2_index');
        });
        Schema::create('reel_engagements', function (Blueprint $table) {
            $table->id('id');
            $table->unsignedBigInteger('reel_id');
            $table->unsignedBigInteger('user_id')->nullable();
            $table->string('guest_id', 255)->nullable();
            $table->string('type', 20);
            $table->decimal('amount', 12, 4)->nullable();
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
            $table->unique(['reel_id', 'user_id', 'type'], 'reel_engagements_1_unique');
            $table->unique(['reel_id', 'guest_id', 'type'], 'reel_engagements_2_unique');
            $table->index(['reel_id', 'user_id', 'guest_id', 'type'], 'reel_engagements_3_index');
        });
        Schema::create('reels', function (Blueprint $table) {
            $table->id('id');
            $table->unsignedBigInteger('store_id');
            $table->unsignedBigInteger('module_id');
            $table->string('module_type', 50);
            $table->text('description');
            $table->string('thumbnail', 255)->nullable();
            $table->string('video', 255)->nullable();
            $table->boolean('is_always_visible')->default(false);
            $table->dateTime('start_date')->nullable();
            $table->dateTime('end_date')->nullable();
            $table->boolean('status')->default(true);
            $table->unsignedBigInteger('total_views')->default(0);
            $table->unsignedBigInteger('total_likes')->default(0);
            $table->unsignedBigInteger('total_store_visits')->default(0);
            $table->unsignedBigInteger('order_count')->default(0);
            $table->decimal('total_sale_amount', 12, 4)->default(0.0000);
            $table->unsignedBigInteger('created_by_id')->nullable();
            $table->string('created_by_type', 255)->nullable();
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
            $table->string('productable_type', 255)->nullable();
            $table->unsignedBigInteger('productable_id')->nullable();
            $table->boolean('order_now_button')->default(false);
            $table->index(['store_id'], 'reels_1_index');
            $table->index(['module_id'], 'reels_2_index');
            $table->index(['module_type'], 'reels_3_index');
            $table->index(['productable_type', 'productable_id'], 'reels_4_index');
        });
        Schema::create('order_taxes', function (Blueprint $table) {
            $table->id('id');
            $table->string('tax_name', 255);
            $table->string('tax_type', 255);
            $table->string('tax_on', 255);
            $table->decimal('tax_rate', 23, 8)->default(0.00000000);
            $table->decimal('tax_amount', 23, 8)->default(0.00000000);
            $table->decimal('before_tax_amount', 23, 8)->default(0.00000000);
            $table->decimal('after_tax_amount', 23, 8)->default(0.00000000);
            $table->string('tax_payer', 255)->nullable();
            $table->string('country_code', 20)->nullable();
            $table->unsignedBigInteger('order_id')->nullable();
            $table->string('order_type', 255)->nullable();
            $table->integer('quantity')->nullable()->default(1);
            $table->unsignedBigInteger('tax_id');
            $table->unsignedBigInteger('taxable_id')->nullable();
            $table->string('taxable_type', 255)->nullable();
            $table->unsignedBigInteger('store_id')->nullable();
            $table->string('store_type', 255)->nullable();
            $table->unsignedBigInteger('system_tax_setup_id');
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
            $table->index(['country_code'], 'order_taxes_1_index');
        });
        Schema::create('system_tax_setups', function (Blueprint $table) {
            $table->id('id');
            $table->string('tax_type', 100)->default('order_wise');
            $table->string('country_code', 20)->nullable();
            $table->string('tax_payer', 20)->nullable()->default('vendor');
            $table->tinyText('tax_ids')->nullable();
            $table->boolean('is_default')->default(false);
            $table->boolean('is_active')->default(true);
            $table->boolean('is_included')->default(false);
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
            $table->index(['country_code'], 'system_tax_setups_1_index');
        });
        Schema::create('tax_additional_setups', function (Blueprint $table) {
            $table->id('id');
            $table->string('name', 255);
            $table->unsignedBigInteger('system_tax_setup_id')->nullable();
            $table->tinyText('tax_ids')->nullable();
            $table->boolean('is_active')->default(true);
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
            $table->index(['name'], 'tax_additional_setups_1_index');
        });
        Schema::create('taxables', function (Blueprint $table) {
            $table->id('id');
            $table->string('taxable_type', 255);
            $table->unsignedBigInteger('taxable_id');
            $table->unsignedBigInteger('tax_id');
            $table->unsignedBigInteger('system_tax_setup_id');
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
        });
        Schema::create('taxes', function (Blueprint $table) {
            $table->id('id');
            $table->string('name', 255);
            $table->decimal('tax_rate', 23, 8)->default(0.00000000);
            $table->string('country_code', 20)->nullable();
            $table->boolean('is_default')->default(false);
            $table->boolean('is_active')->default(true);
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
            $table->index(['country_code'], 'taxes_1_index');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('taxes');
        Schema::dropIfExists('taxables');
        Schema::dropIfExists('tax_additional_setups');
        Schema::dropIfExists('system_tax_setups');
        Schema::dropIfExists('order_taxes');
        Schema::dropIfExists('reels');
        Schema::dropIfExists('reel_engagements');
        Schema::dropIfExists('customer_preferences');
        Schema::dropIfExists('customer_preference_summaries');
        Schema::dropIfExists('ai_messages');
        Schema::dropIfExists('ai_conversations');
    }
};
