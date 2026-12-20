<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('happy_hour_store', function (Blueprint $table) {
            $table->id('id');
            $table->unsignedBigInteger('happy_hour_id');
            $table->unsignedBigInteger('store_id');
            $table->string('status', 20)->default('pending');
            $table->string('rejection_reason', 255)->nullable();
            $table->string('requested_by', 10)->default('vendor');
            $table->string('rejected_by', 10)->nullable();
            $table->boolean('checked')->default(false);
            $table->timestamp('joined_at')->nullable();
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
            $table->unique(['happy_hour_id', 'store_id'], 'happy_hour_store_1_unique');
            $table->index(['store_id', 'status'], 'happy_hour_store_2_index');
        });
        Schema::create('item_campaign_nutrition', function (Blueprint $table) {
            $table->id('id');
            $table->unsignedBigInteger('item_campaign_id');
            $table->unsignedBigInteger('nutrition_id');
        });
        Schema::create('item_nutrition', function (Blueprint $table) {
            $table->id('id');
            $table->unsignedBigInteger('item_id');
            $table->unsignedBigInteger('nutrition_id');
        });
        Schema::create('item_tag', function (Blueprint $table) {
            $table->id('id');
            $table->unsignedBigInteger('item_id');
            $table->unsignedBigInteger('tag_id');
        });
        Schema::create('websockets_statistics_entries', function (Blueprint $table) {
            $table->increments('id');
            $table->string('app_id', 255);
            $table->integer('peak_connection_count');
            $table->integer('websocket_message_count');
            $table->integer('api_message_count');
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('websockets_statistics_entries');
        Schema::dropIfExists('item_tag');
        Schema::dropIfExists('item_nutrition');
        Schema::dropIfExists('item_campaign_nutrition');
        Schema::dropIfExists('happy_hour_store');
    }
};
