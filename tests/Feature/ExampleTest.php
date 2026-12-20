<?php

namespace Tests\Feature;

use Tests\TestCase;

class ExampleTest extends TestCase
{
    public function test_root_redirects_unauthenticated_visitor_to_admin_login(): void
    {
        $response = $this->get('/');

        $response->assertRedirect('/login/admin');
    }
}
