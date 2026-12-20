<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('admin_features', function (Blueprint $table) {
            $table->id('id');
            $table->string('title', 100)->nullable();
            $table->string('sub_title', 100)->nullable();
            $table->string('image', 100)->nullable();
            $table->boolean('status')->default(true);
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
        });
        Schema::create('admin_promotional_banners', function (Blueprint $table) {
            $table->id('id');
            $table->string('title', 100)->nullable();
            $table->string('sub_title', 100)->nullable();
            $table->string('image', 100)->nullable();
            $table->boolean('status')->default(true);
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
            $table->index(['status'], 'admin_promotional_banners_1_index');
        });
        Schema::create('admin_special_criterias', function (Blueprint $table) {
            $table->id('id');
            $table->string('title', 100)->nullable();
            $table->string('image', 100)->nullable();
            $table->boolean('status')->default(true);
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
        });
        Schema::create('admin_testimonials', function (Blueprint $table) {
            $table->id('id');
            $table->string('name', 100)->nullable();
            $table->string('designation', 100)->nullable();
            $table->text('review')->nullable();
            $table->string('reviewer_image', 255)->nullable();
            $table->string('company_image', 255)->nullable();
            $table->boolean('status')->default(true);
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
        });
        Schema::create('f_a_q_s', function (Blueprint $table) {
            $table->id('id');
            $table->string('question', 255);
            $table->text('answer');
            $table->string('page_type', 255)->nullable();
            $table->string('user_type', 255)->nullable();
            $table->boolean('status')->default(true);
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
            $table->string('faqable_type', 255)->nullable();
            $table->unsignedBigInteger('faqable_id')->nullable();
            $table->index(['faqable_type', 'faqable_id'], 'f_a_q_s_1_index');
        });
        Schema::create('flutter_special_criterias', function (Blueprint $table) {
            $table->id('id');
            $table->string('title', 100)->nullable();
            $table->string('image', 100)->nullable();
            $table->boolean('status')->default(true);
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
        });
        Schema::create('module_wise_banners', function (Blueprint $table) {
            $table->id('id');
            $table->unsignedBigInteger('module_id');
            $table->string('key', 255)->nullable();
            $table->text('value')->nullable();
            $table->string('type', 255)->nullable();
            $table->boolean('status')->default(true);
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
        });
        Schema::create('module_wise_why_chooses', function (Blueprint $table) {
            $table->id('id');
            $table->unsignedBigInteger('module_id');
            $table->string('title', 100)->nullable();
            $table->string('short_description', 100)->nullable();
            $table->string('image', 100)->nullable();
            $table->boolean('status')->default(true);
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
        });
        Schema::create('newsletters', function (Blueprint $table) {
            $table->id('id');
            $table->string('email', 255);
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
            $table->unique(['email'], 'newsletters_1_unique');
        });
        Schema::create('page_seo_data', function (Blueprint $table) {
            $table->id('id');
            $table->string('page_name', 255);
            $table->string('slug', 255)->nullable();
            $table->string('title', 255);
            $table->string('description', 255);
            $table->string('image', 255)->nullable();
            $table->json('meta_data')->nullable();
            $table->boolean('status')->default(true);
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
            $table->unique(['page_name'], 'page_seo_data_1_unique');
        });
        Schema::create('react_promotional_banners', function (Blueprint $table) {
            $table->id('id');
            $table->string('title', 100)->nullable();
            $table->text('description')->nullable();
            $table->string('image', 100)->nullable();
            $table->boolean('status')->default(true);
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
        });
        Schema::create('react_testimonials', function (Blueprint $table) {
            $table->id('id');
            $table->string('name', 100)->nullable();
            $table->string('designation', 100)->nullable();
            $table->text('review')->nullable();
            $table->string('reviewer_image', 255)->nullable();
            $table->string('company_image', 255)->nullable();
            $table->boolean('status')->default(true);
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
        });
        Schema::create('social_media', function (Blueprint $table) {
            $table->id('id');
            $table->string('name', 255);
            $table->string('link', 255);
            $table->boolean('status')->default(true);
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('social_media');
        Schema::dropIfExists('react_testimonials');
        Schema::dropIfExists('react_promotional_banners');
        Schema::dropIfExists('page_seo_data');
        Schema::dropIfExists('newsletters');
        Schema::dropIfExists('module_wise_why_chooses');
        Schema::dropIfExists('module_wise_banners');
        Schema::dropIfExists('flutter_special_criterias');
        Schema::dropIfExists('f_a_q_s');
        Schema::dropIfExists('admin_testimonials');
        Schema::dropIfExists('admin_special_criterias');
        Schema::dropIfExists('admin_promotional_banners');
        Schema::dropIfExists('admin_features');
    }
};
