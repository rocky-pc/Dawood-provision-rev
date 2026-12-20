<?php

namespace Tests\Feature\Admin;

use App\Models\Admin;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

class DashboardAndSearchTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DatabaseSeeder::class);
    }

    public function test_dashboards_render_and_search_returns_permitted_hits(): void
    {
        $admin = Admin::query()->where('role_id', 1)->firstOrFail();
        $admin->login_remember_token = Str::random(60);
        $admin->save();

        $session = ['login_remember_token' => $admin->login_remember_token];

        $this->actingAs($admin, 'admin')->withSession($session)->get('/admin')->assertStatus(200);
        $this->actingAs($admin, 'admin')->withSession($session)->get('/admin/users')->assertStatus(200);
        $this->actingAs($admin, 'admin')->withSession($session)->get('/admin/dispatch')->assertStatus(200);
        $this->actingAs($admin, 'admin')->withSession($session)->get('/admin/transactions')->assertStatus(200);

        $searchRes = $this->actingAs($admin, 'admin')
            ->withSession($session)
            ->postJson('/admin/search-routing', ['query' => '1st Store']);

        $searchRes->assertStatus(200)->assertJsonFragment(['title' => '1st Store']);
    }
}
