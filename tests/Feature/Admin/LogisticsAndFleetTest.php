<?php

namespace Tests\Feature\Admin;

use App\Models\Admin;
use App\Models\AdminRole;
use App\Models\Area;
use App\Models\DeliveryMan;
use App\Models\DeliveryRule;
use App\Models\DMVehicle;
use App\Models\EtaConfiguration;
use App\Models\Module;
use App\Models\Zone;
use Database\Seeders\AdminRoleSeeder;
use Database\Seeders\BusinessSettingSeeder;
use Database\Seeders\ModuleSeeder;
use Database\Seeders\SingaporeZone2Seeder;
use Database\Seeders\SuperAdminSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

class LogisticsAndFleetTest extends TestCase
{
    use RefreshDatabase;

    private Admin $superAdmin;

    private array $adminSession;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed([
            AdminRoleSeeder::class,
            ModuleSeeder::class,
            BusinessSettingSeeder::class,
            SingaporeZone2Seeder::class,
            SuperAdminSeeder::class,
        ]);

        $this->superAdmin = Admin::query()->where('role_id', 1)->firstOrFail();
        $this->superAdmin->login_remember_token = Str::random(60);
        $this->superAdmin->save();
        $this->adminSession = ['login_remember_token' => $this->superAdmin->login_remember_token];
    }

    public function test_zone_z3_readiness_gate_and_location_check(): void
    {
        $polygon = json_encode([
            'type' => 'Polygon',
            'coordinates' => [[
                [103.70, 1.30],
                [103.78, 1.30],
                [103.78, 1.37],
                [103.70, 1.37],
                [103.70, 1.30],
            ]],
        ]);

        // 1. New zone starts inactive (status = 0)
        $createRes = $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/business-settings/zone/store', [
                'name' => 'Singapore West Jurong',
                'coordinates' => $polygon,
            ]);

        $createRes->assertStatus(201);
        $zoneId = (int) $createRes->json('zone.id');
        $this->assertDatabaseHas('zones', ['id' => $zoneId, 'status' => 0]);

        // 2. Activating before connecting module + rule + ETA fails with 422
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson("/admin/business-settings/zone/status/{$zoneId}", ['status' => 1])
            ->assertStatus(422)
            ->assertJson([
                'message' => 'Zone cannot be activated until at least one connected module has DeliveryRule & EtaConfiguration.',
            ]);

        // 3. Connect Grocery module, create DeliveryRule + EtaConfiguration, then activate succeeds
        $groceryId = (int) Module::query()->where('module_type', 'grocery')->value('id');

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson("/admin/business-settings/zone/connect-module/{$zoneId}", [
                'module_id' => $groceryId,
                'per_km_shipping_charge' => 1.25,
                'minimum_shipping_charge' => 3.00,
                'maximum_shipping_charge' => 15.00,
                'delivery_charge_type' => 'distance',
                'status' => 1,
            ])
            ->assertStatus(200);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/delivery-management/delivery-rule/store', [
                'zone_id' => $zoneId,
                'module_ids' => [$groceryId],
                'name' => 'Jurong Distance Rule',
                'pricing_method' => DeliveryRule::METHOD_DISTANCE,
                'minimum_delivery_charge' => 3.00,
                'per_km_charge' => 1.50,
                'maximum_delivery_charge' => 14.00,
                'status' => 1,
            ])
            ->assertStatus(201);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/delivery-management/eta/store', [
                'zone_id' => $zoneId,
                'module_ids' => [$groceryId],
                'name' => 'Jurong ETA',
                'calculation_method' => EtaConfiguration::METHOD_DISTANCE,
                'minimum_delivery_time' => 25,
                'transit_buffer' => 5,
                'time_gap' => 10,
                'status' => 1,
            ])
            ->assertStatus(201);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson("/admin/business-settings/zone/status/{$zoneId}", ['status' => 1])
            ->assertStatus(200)
            ->assertJson(['ok' => true, 'status' => true]);

        // 4. Check location inside zone (lat 1.335, lng 103.74)
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->getJson('/admin/zone/check-location?lat=1.335&lng=103.74')
            ->assertStatus(200)
            ->assertJsonPath('inside', true);

        // 5. Zone index Inertia page passes Google Maps config & existingZonePolygons
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->get('/admin/business-settings/zone')
            ->assertStatus(200)
            ->assertSee('Logistics\/Zones')
            ->assertSee('existingZonePolygons')
            ->assertSee('mapConfig');
    }

    public function test_delivery_management_quote_and_crud_endpoints(): void
    {
        $groceryId = (int) Module::query()->where('module_type', 'grocery')->value('id');

        // Area + ZipCode CRUD
        $areaRes = $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/delivery-management/area/store', [
                'zone_id' => 2,
                'name' => 'Tampines',
            ]);
        $areaRes->assertStatus(201);
        $areaId = (int) $areaRes->json('area.id');

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson("/admin/delivery-management/area/status/{$areaId}", ['status' => 0])
            ->assertStatus(200)
            ->assertJson(['ok' => true, 'status' => false]);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/delivery-management/zip-code/store', [
                'zone_id' => 2,
                'zip_code' => '520101',
            ])
            ->assertStatus(201);

        // Vehicle CRUD
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/delivery-management/vehicle/store', [
                'type' => 'E-Bike',
                'name' => 'Electric Cargo Bike',
                'starting_coverage_area' => 0,
                'maximum_coverage_area' => 12,
                'extra_charges' => 0,
            ])
            ->assertStatus(201);

        // Quote API using SingaporeZone2Seeder rule (min 3.00, 1.20/km, max 15.00)
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/delivery-management/delivery-rule/quote', [
                'zone_id' => 2,
                'module_id' => $groceryId,
                'distance' => 5.0,
            ])
            ->assertStatus(200)
            ->assertJsonPath('delivery_charge', 6)
            ->assertJsonPath('pricing_source', 'delivery_rule');
    }

    public function test_panel_managed_deliveryman_crud_online_toggle_and_rbac(): void
    {
        $vehicle = DMVehicle::query()->create([
            'type' => 'Motorcycle',
            'name' => 'Motorcycle',
            'starting_coverage_area' => 0,
            'maximum_coverage_area' => 25,
            'status' => true,
        ]);

        // Create DM from panel
        $storeRes = $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson('/admin/users/delivery-man/store', [
                'f_name' => 'Ahmad',
                'l_name' => 'Razak',
                'phone' => '+6598887777',
                'email' => 'ahmad.dm@dawoodprovision.com',
                'zone_id' => 2,
                'vehicle_id' => $vehicle->id,
                'password' => 'StrongPass@123',
            ]);

        $storeRes->assertStatus(201);
        $dmId = (int) $storeRes->json('deliveryMan.id');

        $this->assertDatabaseHas('delivery_men', [
            'id' => $dmId,
            'application_status' => 'approved',
            'active' => 1,
            'status' => 1,
        ]);
        $this->assertDatabaseHas('delivery_man_wallets', ['delivery_man_id' => $dmId]);

        // Toggle Online -> Offline -> Online directly from panel
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson("/admin/users/delivery-man/active/{$dmId}/0")
            ->assertStatus(200)
            ->assertJson(['ok' => true, 'active' => false]);

        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->postJson("/admin/users/delivery-man/active/{$dmId}/1")
            ->assertStatus(200)
            ->assertJson(['ok' => true, 'active' => true]);

        // Employee without deliveryman module permission is rejected with 403
        $settingsOnlyRole = AdminRole::query()->create([
            'name' => 'Settings Only',
            'modules' => json_encode(['settings']),
            'status' => 1,
        ]);
        $employee = Admin::query()->where('role_id', '>', 1)->firstOrFail();
        $employee->role_id = $settingsOnlyRole->id;
        $employee->login_remember_token = Str::random(60);
        $employee->save();
        $employee->refresh();

        $this->actingAs($employee, 'admin')
            ->withSession(['login_remember_token' => $employee->login_remember_token])
            ->postJson("/admin/users/delivery-man/active/{$dmId}")
            ->assertStatus(403);

        // Export CSV works
        $this->actingAs($this->superAdmin, 'admin')
            ->withSession($this->adminSession)
            ->get('/admin/users/delivery-man/export/csv')
            ->assertStatus(200);
    }
}
