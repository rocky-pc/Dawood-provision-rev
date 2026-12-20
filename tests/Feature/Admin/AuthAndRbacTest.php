<?php

namespace Tests\Feature\Admin;

use App\Models\Admin;
use App\Models\AdminRole;
use App\Services\Admin\AdminService;
use Database\Seeders\AdminRoleSeeder;
use Database\Seeders\BusinessSettingSeeder;
use Database\Seeders\ModuleSeeder;
use Database\Seeders\SingaporeZone2Seeder;
use Database\Seeders\SuperAdminSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Str;
use Tests\TestCase;

class AuthAndRbacTest extends TestCase
{
    use RefreshDatabase;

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
    }

    public function test_all_admin_routes_enforce_auth_and_module_middleware(): void
    {
        $adminRoutes = collect(Route::getRoutes())->filter(
            fn ($route) => str_starts_with($route->uri(), 'admin')
        );

        $this->assertGreaterThan(0, $adminRoutes->count());

        foreach ($adminRoutes as $route) {
            $middlewares = $route->gatherMiddleware();
            $this->assertContains('admin', $middlewares, "Missing 'admin' middleware on {$route->uri()}");
            $hasModule = collect($middlewares)->contains(fn ($m) => str_starts_with((string) $m, 'module:'));
            $this->assertTrue($hasModule, "Missing 'module:*' middleware on {$route->uri()}");
        }
    }

    public function test_super_admin_can_login_without_p_token_cookie(): void
    {
        $this->get('/login/admin')->assertStatus(200);
        $captcha = session('six_captcha');
        $this->assertNotEmpty($captcha);

        $response = $this->post('/login_submit', [
            'email' => 'admin@dawoodprovision.com',
            'password' => 'Admin@12345',
            'role' => 'admin',
            'remember' => true,
            'custome_recaptcha' => $captcha,
        ]);

        $response->assertRedirect('/admin');
        $this->assertAuthenticated('admin');
        $response->assertCookieMissing('p_token');
        $response->assertCookieMissing('e_token');
    }

    public function test_session_is_invalidated_on_token_mismatch_or_force_logout(): void
    {
        $admin = Admin::query()->where('role_id', 1)->firstOrFail();
        $admin->login_remember_token = Str::random(60);
        $admin->is_logged_in = 1;
        $admin->save();

        $this->actingAs($admin, 'admin')
            ->withSession(['login_remember_token' => 'stale-token'])
            ->get('/admin')
            ->assertRedirect('/login/admin');

        $this->assertGuest('admin');
    }

    public function test_employee_rbac_and_zone_restriction_enforced(): void
    {
        $limitedRole = AdminRole::query()->create([
            'name' => 'Dashboard Only',
            'modules' => json_encode(['dashboard']),
            'status' => 1,
        ]);

        $employee = Admin::query()->where('role_id', '>', 1)->firstOrFail();
        $employee->role_id = $limitedRole->id;
        $employee->login_remember_token = Str::random(60);
        $employee->save();

        // Permitted route works
        $this->actingAs($employee, 'admin')
            ->withSession(['login_remember_token' => $employee->login_remember_token])
            ->get('/admin')
            ->assertStatus(200);

        // Unpermitted route blocked (403 JSON)
        $this->actingAs($employee, 'admin')
            ->withSession(['login_remember_token' => $employee->login_remember_token])
            ->getJson('/admin/users/employee/list')
            ->assertStatus(403);

        // Zone-scoped super admin cannot manage global zones
        $superWithZone = Admin::query()->where('role_id', 1)->firstOrFail();
        $superWithZone->zone_id = 2;
        $superWithZone->save();
        $this->actingAs($superWithZone, 'admin');
        $this->assertFalse(app(AdminService::class)->modulePermission('zone'));
    }

    public function test_custom_role_cannot_be_deleted_when_assigned(): void
    {
        $admin = Admin::query()->where('role_id', 1)->firstOrFail();
        $admin->login_remember_token = Str::random(60);
        $admin->save();

        $employee = Admin::query()->where('role_id', '>', 1)->firstOrFail();

        $this->actingAs($admin, 'admin')
            ->withSession(['login_remember_token' => $admin->login_remember_token])
            ->delete("/admin/users/custom-role/delete/{$employee->role_id}")
            ->assertSessionHas('error');

        $this->assertDatabaseHas('admin_roles', ['id' => $employee->role_id]);
    }
}
