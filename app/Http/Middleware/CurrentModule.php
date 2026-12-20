<?php

namespace App\Http\Middleware;

use App\Models\Module;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class CurrentModule
{
    public function handle(Request $request, Closure $next): Response
    {
        $requestedId = $request->query('module_id') ?? $request->session()->get('current_module_id');
        $module = null;

        if ($requestedId) {
            $module = Module::query()->where('id', (int) $requestedId)->where('status', 1)->first();
        }

        if (! $module) {
            $module = Module::query()->where('status', 1)->orderBy('id')->first();
        }

        if ($module) {
            $request->session()->put('current_module_id', $module->id);
            app()->instance('current_module', $module);
            config(['module.current_module_id' => $module->id]);
            config(['module.current_module_type' => $module->module_type]);
        }

        return $next($request);
    }
}
