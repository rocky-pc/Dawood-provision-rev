<?php

namespace Tests\Feature\Api;

use App\Models\ErpApiToken;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

class ErpApiTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DatabaseSeeder::class);
    }

    public function test_erp_api_requires_valid_bearer_and_sha256_secret(): void
    {
        $this->getJson('/api/v1/erp/ping')->assertStatus(401);

        $plainSecret = Str::random(40);
        $apiKey = 'erp_'.Str::random(24);
        ErpApiToken::query()->create([
            'name' => 'ERP Sync',
            'api_key' => $apiKey,
            'api_secret' => hash('sha256', $plainSecret),
            'is_active' => 1,
        ]);

        // Wrong secret fails
        $this->withHeaders([
            'Authorization' => "Bearer {$apiKey}",
            'X-API-Secret' => 'wrong-secret',
        ])->getJson('/api/v1/erp/ping')->assertStatus(401);

        // Valid credentials succeed with standard API envelope
        $this->withHeaders([
            'Authorization' => "Bearer {$apiKey}",
            'X-API-Secret' => $plainSecret,
        ])->getJson('/api/v1/erp/ping')
            ->assertStatus(200)
            ->assertJsonPath('identical_code', 'default_200')
            ->assertJsonPath('content.status', 'ok');

        $this->withHeaders([
            'Authorization' => "Bearer {$apiKey}",
            'X-API-Secret' => $plainSecret,
        ])->getJson('/api/v1/erp/vendors-count')
            ->assertStatus(200)
            ->assertJsonPath('content.count', 2);

        $this->withHeaders([
            'Authorization' => "Bearer {$apiKey}",
            'X-API-Secret' => $plainSecret,
        ])->getJson('/api/v1/erp/delivery-men-count')
            ->assertStatus(200)
            ->assertJsonPath('content.count', 2);
    }
}
