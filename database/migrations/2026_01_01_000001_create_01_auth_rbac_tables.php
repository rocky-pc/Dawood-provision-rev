<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('admin_roles', function (Blueprint $table) {
            $table->id('id');
            $table->string('name', 100);
            $table->text('modules')->nullable();
            $table->boolean('status')->default(true);
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
        });
        Schema::create('admins', function (Blueprint $table) {
            $table->id('id');
            $table->string('f_name', 100)->nullable();
            $table->string('l_name', 100)->nullable();
            $table->string('phone', 20)->nullable();
            $table->string('email', 100);
            $table->string('image', 100)->nullable();
            $table->string('password', 100);
            $table->string('remember_token', 100)->nullable();
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
            $table->unsignedBigInteger('role_id');
            $table->unsignedBigInteger('zone_id')->nullable();
            $table->boolean('is_logged_in')->default(true);
            $table->string('login_remember_token', 255)->nullable();
            $table->unique(['email'], 'admins_1_unique');
        });
        Schema::create('email_verifications', function (Blueprint $table) {
            $table->id('id');
            $table->string('email', 255)->nullable();
            $table->string('token', 255)->nullable();
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
            $table->unsignedBigInteger('tenant_id')->default(0);
            $table->unsignedBigInteger('sub_tenant_id')->default(0);
            $table->index(['tenant_id', 'sub_tenant_id'], 'email_verifications_1_index');
        });
        Schema::create('employee_roles', function (Blueprint $table) {
            $table->id('id');
            $table->string('name', 100);
            $table->text('modules')->nullable();
            $table->boolean('status')->default(true);
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
            $table->unsignedBigInteger('store_id')->nullable();
            $table->unsignedBigInteger('vendor_id')->nullable();
            $table->index(['vendor_id'], 'employee_roles_1_index');
        });
        Schema::create('password_resets', function (Blueprint $table) {
            $table->id('id');
            $table->string('email', 255)->nullable();
            $table->string('token', 255);
            $table->timestamp('created_at')->nullable();
            $table->tinyInteger('otp_hit_count')->default(0);
            $table->boolean('is_blocked')->default(false);
            $table->boolean('is_temp_blocked')->default(false);
            $table->timestamp('temp_block_time')->nullable();
            $table->string('created_by', 50)->nullable()->default('user');
            $table->string('phone', 50)->nullable();
            $table->unsignedBigInteger('tenant_id')->default(0);
            $table->unsignedBigInteger('sub_tenant_id')->default(0);
            $table->index(['email'], 'password_resets_1_index');
            $table->index(['tenant_id', 'sub_tenant_id'], 'password_resets_2_index');
            $table->index(['phone'], 'password_resets_3_index');
            $table->index(['token'], 'password_resets_4_index');
        });
        Schema::create('phone_verifications', function (Blueprint $table) {
            $table->id('id');
            $table->string('phone', 255);
            $table->string('token', 255);
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
            $table->tinyInteger('otp_hit_count')->default(0);
            $table->boolean('is_blocked')->default(false);
            $table->boolean('is_temp_blocked')->default(false);
            $table->timestamp('temp_block_time')->nullable();
            $table->unsignedBigInteger('tenant_id')->default(0);
            $table->unsignedBigInteger('sub_tenant_id')->default(0);
            $table->unique(['phone', 'tenant_id', 'sub_tenant_id'], 'phone_verifications_1_unique');
            $table->index(['tenant_id', 'sub_tenant_id'], 'phone_verifications_2_index');
        });
        Schema::create('vendor_employee_stores', function (Blueprint $table) {
            $table->id('id');
            $table->unsignedBigInteger('vendor_employee_id');
            $table->unsignedBigInteger('store_id');
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
            $table->unique(['vendor_employee_id', 'store_id'], 'vendor_employee_stores_1_unique');
            $table->index(['store_id'], 'vendor_employee_stores_2_index');
        });
        Schema::create('vendor_employees', function (Blueprint $table) {
            $table->id('id');
            $table->string('f_name', 100)->nullable();
            $table->string('l_name', 100)->nullable();
            $table->string('phone', 20)->nullable();
            $table->string('email', 100);
            $table->string('image', 100)->nullable();
            $table->unsignedBigInteger('employee_role_id');
            $table->unsignedBigInteger('vendor_id');
            $table->unsignedBigInteger('store_id')->nullable();
            $table->string('password', 100);
            $table->boolean('status')->default(true);
            $table->string('remember_token', 100)->nullable();
            $table->string('firebase_token', 255)->nullable();
            $table->string('auth_token', 255)->nullable();
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
            $table->boolean('is_logged_in')->default(true);
            $table->string('login_remember_token', 255)->nullable();
            $table->unique(['email'], 'vendor_employees_1_unique');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('vendor_employees');
        Schema::dropIfExists('vendor_employee_stores');
        Schema::dropIfExists('phone_verifications');
        Schema::dropIfExists('password_resets');
        Schema::dropIfExists('employee_roles');
        Schema::dropIfExists('email_verifications');
        Schema::dropIfExists('admins');
        Schema::dropIfExists('admin_roles');
    }
};
