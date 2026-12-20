<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('d_m_reviews', function (Blueprint $table) {
            $table->id('id');
            $table->unsignedBigInteger('delivery_man_id');
            $table->unsignedBigInteger('user_id');
            $table->unsignedBigInteger('order_id');
            $table->mediumText('comment')->nullable();
            $table->string('attachment', 255)->nullable();
            $table->integer('rating')->default(0);
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
            $table->boolean('status')->nullable()->default(true);
        });
        Schema::create('d_m_vehicle_dimension', function (Blueprint $table) {
            $table->id('id');
            $table->unsignedBigInteger('d_m_vehicle_id');
            $table->unsignedBigInteger('dimension_id');
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
            $table->unique(['d_m_vehicle_id', 'dimension_id'], 'd_m_vehicle_dimension_1_unique');
        });
        Schema::create('d_m_vehicles', function (Blueprint $table) {
            $table->id('id');
            $table->string('type', 255);
            $table->double('starting_coverage_area')->default(0);
            $table->double('maximum_coverage_area')->default(0);
            $table->double('extra_charges')->default(0);
            $table->boolean('status')->default(false);
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
            $table->string('name', 255)->nullable();
            $table->text('description')->nullable();
            $table->string('image', 255)->nullable();
            $table->string('map_icon', 255)->nullable();
            $table->boolean('is_delivery')->default(true);
            $table->boolean('is_ride')->default(false);
            $table->unsignedTinyInteger('priority')->nullable();
            $table->decimal('max_weight', 10, 2)->nullable();
        });
        Schema::create('delivery_histories', function (Blueprint $table) {
            $table->id('id');
            $table->unsignedBigInteger('order_id')->nullable();
            $table->unsignedBigInteger('delivery_man_id')->nullable();
            $table->dateTime('time')->nullable();
            $table->string('longitude', 255)->nullable();
            $table->decimal('driver_heading', 5, 2)->nullable();
            $table->string('latitude', 255)->nullable();
            $table->string('location', 255)->nullable();
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
            $table->index(['delivery_man_id'], 'delivery_histories_1_index');
        });
        Schema::create('delivery_men', function (Blueprint $table) {
            $table->id('id');
            $table->string('f_name', 100)->nullable();
            $table->string('l_name', 100)->nullable();
            $table->string('phone', 20);
            $table->string('email', 100)->nullable();
            $table->string('identity_number', 30)->nullable();
            $table->string('identity_type', 50)->nullable();
            $table->text('identity_image');
            $table->string('image', 100)->nullable();
            $table->string('password', 100);
            $table->string('auth_token', 255)->nullable();
            $table->string('fcm_token', 255)->nullable();
            $table->bigInteger('zone_id')->nullable();
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
            $table->boolean('status')->default(true);
            $table->boolean('active')->default(true);
            $table->boolean('earning')->nullable();
            $table->integer('current_orders')->default(0);
            $table->string('type', 191)->default('zone_wise');
            $table->bigInteger('store_id')->nullable();
            $table->unsignedBigInteger('vendor_id')->nullable();
            $table->enum('application_status', ['approved', 'denied', 'pending'])->default('approved');
            $table->unsignedInteger('order_count')->default(0);
            $table->unsignedInteger('assigned_order_count')->default(0);
            $table->unsignedBigInteger('vehicle_id')->nullable();
            $table->double('loyalty_point')->nullable()->default(0);
            $table->string('ref_code', 255)->nullable();
            $table->unsignedBigInteger('ref_by')->nullable();
            $table->boolean('is_delivery')->default(true);
            $table->boolean('is_ride')->default(false);
            $table->unsignedBigInteger('area_id')->nullable();
            $table->unsignedBigInteger('zip_code_id')->nullable();
            $table->unique(['phone'], 'delivery_men_1_unique');
            $table->index(['zone_id'], 'delivery_men_2_index');
            $table->index(['vehicle_id'], 'delivery_men_3_index');
            $table->index(['area_id'], 'delivery_men_4_index');
            $table->index(['zip_code_id'], 'delivery_men_5_index');
            $table->index(['vendor_id'], 'delivery_men_6_index');
        });
        Schema::create('deliveryman_loyalty_point_histories', function (Blueprint $table) {
            $table->id('id');
            $table->unsignedBigInteger('delivery_man_id');
            $table->char('transaction_id', 36);
            $table->string('transaction_type', 255);
            $table->string('point_conversion_type', 20);
            $table->decimal('point', 24, 3)->default(0.000);
            $table->decimal('converted_amount', 24, 3)->default(0.000);
            $table->string('reference', 255)->nullable();
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
            $table->index(['delivery_man_id'], 'deliveryman_loyalty_point_histories_1_index');
        });
        Schema::create('deliveryman_referral_histories', function (Blueprint $table) {
            $table->id('id');
            $table->unsignedBigInteger('delivery_man_id');
            $table->unsignedBigInteger('referrer_id')->nullable();
            $table->char('transaction_id', 36);
            $table->string('refer_type', 20)->default('referral');
            $table->decimal('amount', 24, 3)->default(0.000);
            $table->string('reference', 255)->nullable();
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
            $table->unique(['transaction_id'], 'deliveryman_referral_histories_1_unique');
            $table->index(['delivery_man_id'], 'deliveryman_referral_histories_2_index');
            $table->index(['referrer_id'], 'deliveryman_referral_histories_3_index');
        });
        Schema::create('track_deliverymen', function (Blueprint $table) {
            $table->id('id');
            $table->unsignedBigInteger('order_id')->nullable();
            $table->unsignedBigInteger('delivery_man_id')->nullable();
            $table->string('longitude', 20)->nullable();
            $table->string('latitude', 20)->nullable();
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('track_deliverymen');
        Schema::dropIfExists('deliveryman_referral_histories');
        Schema::dropIfExists('deliveryman_loyalty_point_histories');
        Schema::dropIfExists('delivery_men');
        Schema::dropIfExists('delivery_histories');
        Schema::dropIfExists('d_m_vehicles');
        Schema::dropIfExists('d_m_vehicle_dimension');
        Schema::dropIfExists('d_m_reviews');
    }
};
