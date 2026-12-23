<?php

namespace App\Http\Middleware;

use App\Models\BusinessSetting;
use App\Models\Conversation;
use App\Models\DeliveryMan;
use App\Models\Module;
use App\Models\Order;
use App\Models\Refund;
use App\Models\Store;
use App\Models\TempProduct;
use App\Services\Admin\AdminService;
use Illuminate\Http\Request;
use Inertia\Middleware;

class HandleInertiaRequests extends Middleware
{
    protected $rootView = 'app';

    public function version(Request $request): ?string
    {
        return parent::version($request);
    }

    public function share(Request $request): array
    {
        $adminService = app(AdminService::class);
        $admin = $adminService->current();
        $activeModule = app()->bound('current_module') ? app('current_module') : null;

        $modules = [];
        try {
            $modules = Module::query()
                ->where('status', 1)
                ->orderBy('id')
                ->get(['id', 'module_name', 'module_type', 'icon', 'thumbnail'])
                ->toArray();
        } catch (\Throwable) {
            $modules = [];
        }

        $businessName = 'Dawood Provision';
        $languages = [['code' => 'en', 'label' => 'English', 'direction' => 'ltr']];
        try {
            $nameSetting = BusinessSetting::query()->where('key', 'business_name')->value('value');
            if ($nameSetting) {
                $businessName = $nameSetting;
            }
            $langJson = BusinessSetting::query()->where('key', 'system_language')->value('value');
            if ($langJson) {
                $decoded = json_decode((string) $langJson, true);
                if (is_array($decoded) && ! empty($decoded)) {
                    $languages = $decoded;
                }
            }
        } catch (\Throwable) {
            // fallback defaults before DB seeded
        }

        $moduleType = $activeModule?->module_type ?? 'grocery';
        $sidebarCounts = [
            'all' => 0,
            'scheduled' => 0,
            'pending' => 0,
            'accepted' => 0,
            'processing' => 0,
            'item_on_the_way' => 0,
            'delivered' => 0,
            'canceled' => 0,
            'failed' => 0,
            'refunded' => 0,
            'offline_payments' => 0,
            'refund_requests' => 0,
            'pending_items' => 0,
            'pending_stores' => 0,
            'pending_dm' => 0,
            'unread_messages' => 0,
        ];

        if ($admin) {
            try {
                $moduleId = $activeModule?->id ?? (int) config('module.current_module_id', 1);
                $zoneId = $admin->zone_id ?: null;
                $orderAgg = Order::query()
                    ->currentSeries()
                    ->where('module_id', $moduleId)
                    ->when($zoneId, fn ($q, $z) => $q->where('zone_id', $z))
                    ->toBase()
                    ->selectRaw("
                        COUNT(*) as total_all,
                        SUM(CASE WHEN scheduled = 1 AND order_status NOT IN ('delivered','canceled','refunded','failed') THEN 1 ELSE 0 END) as scheduled_cnt,
                        SUM(CASE WHEN order_status = 'pending' THEN 1 ELSE 0 END) as pending_cnt,
                        SUM(CASE WHEN order_status = 'accepted' THEN 1 ELSE 0 END) as accepted_cnt,
                        SUM(CASE WHEN order_status IN ('processing','handover') THEN 1 ELSE 0 END) as processing_cnt,
                        SUM(CASE WHEN order_status = 'picked_up' THEN 1 ELSE 0 END) as otw_cnt,
                        SUM(CASE WHEN order_status = 'delivered' THEN 1 ELSE 0 END) as delivered_cnt,
                        SUM(CASE WHEN order_status = 'canceled' THEN 1 ELSE 0 END) as canceled_cnt,
                        SUM(CASE WHEN order_status = 'failed' THEN 1 ELSE 0 END) as failed_cnt,
                        SUM(CASE WHEN order_status = 'refunded' THEN 1 ELSE 0 END) as refunded_cnt,
                        SUM(CASE WHEN payment_method = 'offline_payment' THEN 1 ELSE 0 END) as offline_cnt
                    ")
                    ->first();

                if ($orderAgg) {
                    $sidebarCounts['all'] = (int) ($orderAgg->total_all ?? 0);
                    $sidebarCounts['scheduled'] = (int) ($orderAgg->scheduled_cnt ?? 0);
                    $sidebarCounts['pending'] = (int) ($orderAgg->pending_cnt ?? 0);
                    $sidebarCounts['accepted'] = (int) ($orderAgg->accepted_cnt ?? 0);
                    $sidebarCounts['processing'] = (int) ($orderAgg->processing_cnt ?? 0);
                    $sidebarCounts['item_on_the_way'] = (int) ($orderAgg->otw_cnt ?? 0);
                    $sidebarCounts['delivered'] = (int) ($orderAgg->delivered_cnt ?? 0);
                    $sidebarCounts['canceled'] = (int) ($orderAgg->canceled_cnt ?? 0);
                    $sidebarCounts['failed'] = (int) ($orderAgg->failed_cnt ?? 0);
                    $sidebarCounts['refunded'] = (int) ($orderAgg->refunded_cnt ?? 0);
                    $sidebarCounts['offline_payments'] = (int) ($orderAgg->offline_cnt ?? 0);
                }

                $sidebarCounts['refund_requests'] = Refund::query()
                    ->where('refund_status', 'pending')
                    ->whereHas('order', fn ($q) => $q->where('module_id', $moduleId)->when($zoneId, fn ($z, $zid) => $z->where('zone_id', $zid)))
                    ->count();
                $sidebarCounts['pending_items'] = TempProduct::query()->where('module_id', $moduleId)->where('is_rejected', 0)->count();
                $sidebarCounts['pending_stores'] = Store::query()
                    ->where('module_id', $moduleId)
                    ->whereHas('vendor', fn ($q) => $q->whereNull('status'))
                    ->when($zoneId, fn ($q, $z) => $q->where('zone_id', $z))
                    ->count();
                $sidebarCounts['pending_dm'] = DeliveryMan::query()
                    ->where('application_status', 'pending')
                    ->when($zoneId, fn ($q, $z) => $q->where('zone_id', $z))
                    ->count();
                $sidebarCounts['unread_messages'] = Conversation::query()
                    ->where('unread_message_count', '>', 0)
                    ->count();
            } catch (\Throwable) {
                // fallback zero counts on isolated schema tests
            }
        }

        return [
            ...parent::share($request),
            'appName' => $businessName,
            'auth' => [
                'user' => $admin ? [
                    'id' => $admin->id,
                    'f_name' => $admin->f_name,
                    'l_name' => $admin->l_name,
                    'email' => $admin->email,
                    'phone' => $admin->phone,
                    'image' => $admin->image,
                    'role_id' => (int) $admin->role_id,
                    'role_name' => $admin->role?->name ?? 'Admin',
                    'zone_id' => $admin->zone_id,
                    'is_super_admin' => (int) $admin->role_id === 1,
                ] : null,
                'permissions' => $admin ? $adminService->grantedPermissions($admin) : [],
            ],
            'activeModule' => $activeModule ? [
                'id' => $activeModule->id,
                'module_name' => $activeModule->module_name,
                'module_type' => $moduleType,
                'capabilities' => config("module.{$moduleType}", config('module.grocery')),
            ] : null,
            'modules' => $modules,
            'languages' => $languages,
            'siteDirection' => $request->session()->get('site_direction', 'ltr'),
            'sidebarCounts' => $sidebarCounts,
            'flash' => [
                'success' => fn () => $request->session()->get('success'),
                'error' => fn () => $request->session()->get('error'),
                'warning' => fn () => $request->session()->get('warning'),
            ],
        ];
    }
}
