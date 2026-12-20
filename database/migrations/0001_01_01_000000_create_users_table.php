<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('users', function (Blueprint $table) {
            $table->id('id');
            $table->unsignedBigInteger('tenant_id')->default(0);
            $table->unsignedBigInteger('sub_tenant_id')->default(0);
            $table->string('f_name', 100)->nullable();
            $table->string('l_name', 100)->nullable();
            $table->string('phone', 255)->nullable();
            $table->string('email', 100)->nullable();
            $table->string('image', 100)->nullable();
            $table->boolean('is_phone_verified')->default(false);
            $table->timestamp('email_verified_at')->nullable();
            $table->string('password', 100)->nullable();
            $table->string('remember_token', 100)->nullable();
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
            $table->string('interest', 255)->nullable();
            $table->text('user_context')->nullable();
            $table->string('cm_firebase_token', 255)->nullable();
            $table->boolean('status')->default(true);
            $table->boolean('pro_status')->default(false);
            $table->integer('order_count')->default(0);
            $table->string('login_medium', 255)->nullable();
            $table->string('social_id', 255)->nullable();
            $table->unsignedBigInteger('zone_id')->nullable();
            $table->decimal('wallet_balance', 24, 3)->default(0.000);
            $table->decimal('loyalty_point', 24, 3)->default(0.000);
            $table->string('ref_code', 10)->nullable();
            $table->string('current_language_key', 255)->nullable()->default('en');
            $table->unsignedBigInteger('ref_by')->nullable();
            $table->string('temp_token', 255)->nullable();
            $table->string('module_ids', 255)->nullable();
            $table->boolean('is_email_verified')->default(false);
            $table->boolean('is_from_pos')->default(false);
            $table->unique(['email', 'tenant_id', 'sub_tenant_id'], 'users_1_unique');
            $table->unique(['phone', 'tenant_id', 'sub_tenant_id'], 'users_2_unique');
            $table->unique(['ref_code', 'tenant_id', 'sub_tenant_id'], 'users_3_unique');
            $table->index(['zone_id'], 'users_4_index');
            $table->index(['tenant_id', 'sub_tenant_id'], 'users_5_index');
        });

        Schema::create('password_reset_tokens', function (Blueprint $table) {
            $table->string('email')->primary();
            $table->string('token');
            $table->timestamp('created_at')->nullable();
        });

        Schema::create('sessions', function (Blueprint $table) {
            $table->string('id')->primary();
            $table->foreignId('user_id')->nullable()->index();
            $table->string('ip_address', 45)->nullable();
            $table->text('user_agent')->nullable();
            $table->longText('payload');
            $table->integer('last_activity')->index();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('sessions');
        Schema::dropIfExists('password_reset_tokens');
        Schema::dropIfExists('users');
    }
};
