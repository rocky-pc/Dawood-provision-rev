<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('module_zone') && ! Schema::hasColumn('module_zone', 'status')) {
            Schema::table('module_zone', function (Blueprint $table) {
                $table->boolean('status')->default(true)->after('minimum_delivery_charge');
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('module_zone') && Schema::hasColumn('module_zone', 'status')) {
            Schema::table('module_zone', function (Blueprint $table) {
                $table->dropColumn('status');
            });
        }
    }
};
