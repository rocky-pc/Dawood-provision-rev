<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('additional_delivery_charge_module', function (Blueprint $table) {
            $table->id('id');
            $table->unsignedBigInteger('additional_delivery_charge_id');
            $table->unsignedBigInteger('module_id');
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
            $table->unique(['additional_delivery_charge_id', 'module_id'], 'additional_delivery_charge_module_1_unique');
            $table->index(['module_id', 'additional_delivery_charge_id'], 'additional_delivery_charge_module_2_index');
        });
        Schema::create('additional_delivery_charge_vehicle', function (Blueprint $table) {
            $table->id('id');
            $table->unsignedBigInteger('additional_delivery_charge_id');
            $table->unsignedBigInteger('d_m_vehicle_id');
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
            $table->unique(['additional_delivery_charge_id', 'd_m_vehicle_id'], 'additional_delivery_charge_vehicle_1_unique');
        });
        Schema::create('additional_delivery_charges', function (Blueprint $table) {
            $table->id('id');
            $table->unsignedBigInteger('zone_id');
            $table->decimal('express_extra_charge', 10, 2)->nullable();
            $table->unsignedSmallInteger('express_reduce_delivery_time')->nullable();
            $table->decimal('delay_reduce_charge', 10, 2)->nullable();
            $table->unsignedSmallInteger('delay_add_delivery_time')->nullable();
            $table->boolean('status')->default(true);
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
            $table->index(['zone_id', 'status'], 'additional_delivery_charges_1_index');
        });
        Schema::create('areas', function (Blueprint $table) {
            $table->id('id');
            $table->unsignedBigInteger('zone_id');
            $table->string('name', 255);
            $table->string('display_name', 255)->nullable();
            $table->boolean('status')->default(true);
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
            $table->index(['zone_id', 'status'], 'areas_1_index');
        });
        Schema::create('delivery_rule_charges', function (Blueprint $table) {
            $table->id('id');
            $table->unsignedBigInteger('delivery_rule_id');
            $table->unsignedBigInteger('area_id')->nullable();
            $table->unsignedBigInteger('zip_code_id')->nullable();
            $table->decimal('charge', 10, 2)->default(0.00);
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
            $table->index(['delivery_rule_id'], 'delivery_rule_charges_1_index');
            $table->index(['delivery_rule_id', 'area_id'], 'delivery_rule_charges_2_index');
            $table->index(['delivery_rule_id', 'zip_code_id'], 'delivery_rule_charges_3_index');
        });
        Schema::create('delivery_rule_dimension_charges', function (Blueprint $table) {
            $table->id('id');
            $table->unsignedBigInteger('delivery_rule_id');
            $table->unsignedBigInteger('dimension_id');
            $table->decimal('charge', 10, 2)->default(0.00);
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
            $table->unique(['delivery_rule_id', 'dimension_id'], 'delivery_rule_dimension_charges_1_unique');
        });
        Schema::create('delivery_rule_module', function (Blueprint $table) {
            $table->id('id');
            $table->unsignedBigInteger('delivery_rule_id');
            $table->unsignedBigInteger('module_id');
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
            $table->unique(['delivery_rule_id', 'module_id'], 'delivery_rule_module_1_unique');
            $table->index(['module_id', 'delivery_rule_id'], 'delivery_rule_module_2_index');
        });
        Schema::create('delivery_rule_weight_charges', function (Blueprint $table) {
            $table->id('id');
            $table->unsignedBigInteger('delivery_rule_id');
            $table->unsignedBigInteger('weight_id');
            $table->decimal('charge', 10, 2)->default(0.00);
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
            $table->unique(['delivery_rule_id', 'weight_id'], 'delivery_rule_weight_charges_1_unique');
        });
        Schema::create('delivery_rules', function (Blueprint $table) {
            $table->id('id');
            $table->unsignedBigInteger('zone_id');
            $table->unsignedBigInteger('module_id')->nullable();
            $table->string('name', 255);
            $table->decimal('minimum_delivery_charge', 10, 2)->default(0.00);
            $table->string('pricing_method', 20)->default('fixed_amount');
            $table->decimal('per_km_charge', 10, 2)->nullable();
            $table->decimal('maximum_delivery_charge', 10, 2)->nullable();
            $table->decimal('fixed_charge', 10, 2)->nullable();
            $table->boolean('status')->default(false);
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
            $table->boolean('weight_charge_status')->default(false);
            $table->boolean('dimension_charge_status')->default(false);
            $table->index(['zone_id', 'module_id', 'status'], 'delivery_rules_1_index');
        });
        Schema::create('eta_configuration_module', function (Blueprint $table) {
            $table->id('id');
            $table->unsignedBigInteger('eta_configuration_id');
            $table->unsignedBigInteger('module_id');
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
            $table->unique(['eta_configuration_id', 'module_id'], 'eta_configuration_module_1_unique');
            $table->index(['module_id', 'eta_configuration_id'], 'eta_configuration_module_2_index');
        });
        Schema::create('eta_configurations', function (Blueprint $table) {
            $table->id('id');
            $table->string('name', 100)->nullable();
            $table->unsignedBigInteger('zone_id');
            $table->string('calculation_method', 30)->default('distance_based');
            $table->unsignedSmallInteger('minimum_delivery_time')->nullable();
            $table->unsignedSmallInteger('preparation_buffer')->nullable();
            $table->unsignedSmallInteger('transit_buffer')->nullable();
            $table->unsignedSmallInteger('time_gap')->nullable();
            $table->boolean('status')->default(true);
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
            $table->unsignedSmallInteger('parcel_minimum_delivery_time')->nullable();
            $table->unsignedSmallInteger('parcel_transit_buffer')->nullable();
            $table->unsignedSmallInteger('parcel_time_gap')->nullable();
            $table->index(['zone_id', 'status'], 'eta_configurations_1_index');
        });
        Schema::create('free_deliveries', function (Blueprint $table) {
            $table->id('id');
            $table->unsignedBigInteger('zone_id');
            $table->string('type', 30)->default('all_store');
            $table->decimal('minimum_order_amount', 10, 2)->nullable();
            $table->boolean('status')->default(true);
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
            $table->index(['zone_id', 'status'], 'free_deliveries_1_index');
        });
        Schema::create('free_delivery_module', function (Blueprint $table) {
            $table->id('id');
            $table->unsignedBigInteger('free_delivery_id');
            $table->unsignedBigInteger('module_id');
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
            $table->unique(['free_delivery_id', 'module_id'], 'free_delivery_module_1_unique');
            $table->index(['module_id', 'free_delivery_id'], 'free_delivery_module_2_index');
        });
        Schema::create('module_zone', function (Blueprint $table) {
            $table->id('id');
            $table->unsignedBigInteger('module_id');
            $table->unsignedBigInteger('zone_id');
            $table->decimal('per_km_shipping_charge', 23, 2)->nullable();
            $table->decimal('minimum_shipping_charge', 23, 2)->nullable();
            $table->decimal('maximum_cod_order_amount', 23, 2)->nullable();
            $table->decimal('maximum_shipping_charge', 23, 2)->nullable();
            $table->enum('delivery_charge_type', ['fixed', 'distance'])->default('distance');
            $table->decimal('fixed_shipping_charge', 23, 2)->nullable();
            $table->boolean('additional_delivery_option_status')->default(false);
            $table->integer('minimum_delivery_time')->nullable();
            $table->decimal('minimum_delivery_charge', 10, 4)->nullable();
        });
        Schema::create('module_zone_delivery_options', function (Blueprint $table) {
            $table->id('id');
            $table->unsignedBigInteger('module_id');
            $table->unsignedBigInteger('zone_id');
            $table->enum('delivery_type', ['standard', 'express', 'slightly_delay'])->default('standard');
            $table->decimal('extra_charge', 10, 4)->nullable();
            $table->decimal('reduce_charge', 10, 4)->nullable();
            $table->integer('add_delivery_time')->nullable();
            $table->integer('reduce_delivery_time')->nullable();
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
            $table->unique(['module_id', 'zone_id', 'delivery_type'], 'module_zone_delivery_options_1_unique');
            $table->index(['module_id', 'zone_id'], 'module_zone_delivery_options_2_index');
        });
        Schema::create('surge_price_dates', function (Blueprint $table) {
            $table->id('id');
            $table->unsignedBigInteger('surge_price_id');
            $table->unsignedBigInteger('zone_id');
            $table->unsignedBigInteger('module_id');
            $table->boolean('status')->default(true);
            $table->date('applicable_date')->nullable();
            $table->time('start_time')->nullable();
            $table->time('end_time')->nullable();
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
        });
        Schema::create('surge_prices', function (Blueprint $table) {
            $table->id('id');
            $table->string('surge_price_name', 255);
            $table->text('customer_note')->nullable();
            $table->boolean('customer_note_status')->default(true);
            $table->json('module_ids')->nullable();
            $table->unsignedBigInteger('zone_id');
            $table->decimal('price', 10, 2)->default(0.00);
            $table->enum('price_type', ['amount', 'percent'])->default('amount');
            $table->boolean('status')->default(true);
            $table->boolean('is_permanent')->default(false);
            $table->enum('duration_type', ['daily', 'weekly', 'custom'])->default('daily');
            $table->json('weekly_days')->nullable();
            $table->json('custom_days')->nullable();
            $table->json('custom_times')->nullable();
            $table->date('start_date')->nullable();
            $table->date('end_date')->nullable();
            $table->time('start_time')->nullable();
            $table->time('end_time')->nullable();
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
        });
        Schema::create('zip_codes', function (Blueprint $table) {
            $table->id('id');
            $table->unsignedBigInteger('zone_id');
            $table->string('zip_code', 20);
            $table->boolean('status')->default(true);
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
            $table->index(['zone_id', 'status'], 'zip_codes_1_index');
            $table->index(['zip_code'], 'zip_codes_2_index');
        });
        Schema::create('zones', function (Blueprint $table) {
            $table->id('id');
            $table->string('name', 255);
            if (Schema::getConnection()->getDriverName() === 'mysql') {
                $table->geometry('coordinates', subtype: 'polygon')->nullable();
            } else {
                $table->text('coordinates')->nullable();
            }
            $table->boolean('status')->default(true);
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
            $table->string('store_wise_topic', 255)->nullable();
            $table->string('customer_wise_topic', 255)->nullable();
            $table->string('deliveryman_wise_topic', 255)->nullable();
            $table->string('rider_wise_topic', 255)->nullable();
            $table->boolean('cash_on_delivery')->default(false);
            $table->boolean('digital_payment')->default(false);
            $table->decimal('increased_delivery_fee', 8, 2)->default(0.00);
            $table->boolean('increased_delivery_fee_status')->default(false);
            $table->string('increase_delivery_charge_message', 255)->nullable();
            $table->boolean('offline_payment')->default(false);
            $table->string('display_name', 255)->nullable();
            $table->boolean('is_default')->default(false);
            $table->unique(['name'], 'zones_1_unique');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('zones');
        Schema::dropIfExists('zip_codes');
        Schema::dropIfExists('surge_prices');
        Schema::dropIfExists('surge_price_dates');
        Schema::dropIfExists('module_zone_delivery_options');
        Schema::dropIfExists('module_zone');
        Schema::dropIfExists('free_delivery_module');
        Schema::dropIfExists('free_deliveries');
        Schema::dropIfExists('eta_configurations');
        Schema::dropIfExists('eta_configuration_module');
        Schema::dropIfExists('delivery_rules');
        Schema::dropIfExists('delivery_rule_weight_charges');
        Schema::dropIfExists('delivery_rule_module');
        Schema::dropIfExists('delivery_rule_dimension_charges');
        Schema::dropIfExists('delivery_rule_charges');
        Schema::dropIfExists('areas');
        Schema::dropIfExists('additional_delivery_charges');
        Schema::dropIfExists('additional_delivery_charge_vehicle');
        Schema::dropIfExists('additional_delivery_charge_module');
    }
};
