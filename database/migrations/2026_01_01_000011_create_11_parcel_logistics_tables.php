<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('parcel_cancellation_reasons', function (Blueprint $table) {
            $table->id('id');
            $table->string('reason', 255);
            $table->enum('user_type', ['customer', 'admin', 'deliveryman', 'vendor'])->default('customer');
            $table->enum('cancellation_type', ['before_pickup', 'after_pickup'])->default('before_pickup');
            $table->tinyInteger('status')->default(1);
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
        });
        Schema::create('parcel_cancellations', function (Blueprint $table) {
            $table->id('id');
            $table->unsignedBigInteger('order_id');
            $table->text('reason')->nullable();
            $table->string('cancel_by', 255)->nullable();
            $table->text('note')->nullable();
            $table->string('return_otp', 255)->nullable();
            $table->double('return_fee')->nullable()->default(0);
            $table->string('return_fee_payment_status', 255)->nullable()->default('unpaid');
            $table->dateTime('return_date')->nullable();
            $table->double('dm_penalty_fee')->nullable()->default(0);
            $table->boolean('before_pickup')->default(true);
            $table->boolean('set_return_date')->default(false);
            $table->boolean('is_delivery_charge_refundable')->default(false);
            $table->boolean('is_refunded')->default(false);
            $table->double('refund_amount')->default(0);
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
            $table->index(['order_id'], 'parcel_cancellations_1_index');
        });
        Schema::create('parcel_categories', function (Blueprint $table) {
            $table->id('id');
            $table->string('image', 191)->nullable();
            $table->string('name', 191);
            $table->text('description');
            $table->boolean('status')->default(true);
            $table->integer('orders_count')->default(0);
            $table->unsignedBigInteger('module_id');
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
            $table->decimal('parcel_per_km_shipping_charge', 23, 2)->nullable();
            $table->decimal('parcel_minimum_shipping_charge', 23, 2)->nullable();
            $table->decimal('charge', 10, 2)->default(0.00);
            $table->unique(['name'], 'parcel_categories_1_unique');
            $table->index(['module_id'], 'parcel_categories_2_index');
        });
        Schema::create('parcel_delivery_instructions', function (Blueprint $table) {
            $table->id('id');
            $table->string('instruction', 255);
            $table->boolean('status')->default(true);
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
        });
        Schema::create('parcel_penalty_fees', function (Blueprint $table) {
            $table->id('id');
            $table->string('transaction_id', 255)->nullable();
            $table->unsignedBigInteger('delivery_man_id');
            $table->unsignedBigInteger('order_id');
            $table->decimal('amount', 10, 5)->default(0.00000);
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
            $table->index(['transaction_id'], 'parcel_penalty_fees_1_index');
            $table->index(['delivery_man_id'], 'parcel_penalty_fees_2_index');
            $table->index(['order_id'], 'parcel_penalty_fees_3_index');
        });
        Schema::create('parcel_return_fees', function (Blueprint $table) {
            $table->id('id');
            $table->string('transaction_id', 255)->nullable();
            $table->unsignedBigInteger('delivery_man_id')->nullable();
            $table->unsignedBigInteger('user_id');
            $table->unsignedBigInteger('order_id');
            $table->decimal('amount', 10, 5)->default(0.00000);
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
            $table->index(['transaction_id'], 'parcel_return_fees_1_index');
            $table->index(['delivery_man_id'], 'parcel_return_fees_2_index');
            $table->index(['user_id'], 'parcel_return_fees_3_index');
            $table->index(['order_id'], 'parcel_return_fees_4_index');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('parcel_return_fees');
        Schema::dropIfExists('parcel_penalty_fees');
        Schema::dropIfExists('parcel_delivery_instructions');
        Schema::dropIfExists('parcel_categories');
        Schema::dropIfExists('parcel_cancellations');
        Schema::dropIfExists('parcel_cancellation_reasons');
    }
};
