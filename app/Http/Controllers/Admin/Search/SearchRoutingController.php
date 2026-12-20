<?php

namespace App\Http\Controllers\Admin\Search;

use App\Http\Controllers\Controller;
use App\Models\Item;
use App\Models\Order;
use App\Models\RecentSearch;
use App\Models\Store;
use App\Models\User;
use App\Services\Admin\AdminService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class SearchRoutingController extends Controller
{
    public function __construct(private readonly AdminService $adminService)
    {
    }

    private const ROUTE_CATALOG = [
        ['title' => 'Module Dashboard', 'url' => '/admin', 'category' => 'Dashboard', 'permission' => 'dashboard'],
        ['title' => 'POS Terminal', 'url' => '/admin/pos', 'category' => 'Sales', 'permission' => 'pos'],
        ['title' => 'All Orders', 'url' => '/admin/order/list/all', 'category' => 'Orders', 'permission' => 'order'],
        ['title' => 'Pending Orders', 'url' => '/admin/order/list/pending', 'category' => 'Orders', 'permission' => 'order'],
        ['title' => 'Offline Payments Queue', 'url' => '/admin/order/offline/payment/list/all', 'category' => 'Orders', 'permission' => 'order'],
        ['title' => 'Refund Requests', 'url' => '/admin/refund/requested', 'category' => 'Orders', 'permission' => 'order'],
        ['title' => 'Stores List', 'url' => '/admin/store/list', 'category' => 'Stores', 'permission' => 'store'],
        ['title' => 'Vendor Accounts', 'url' => '/admin/users/vendor/list', 'category' => 'Vendors', 'permission' => 'store'],
        ['title' => 'Items Catalog', 'url' => '/admin/item/list', 'category' => 'Catalog', 'permission' => 'item'],
        ['title' => 'Categories', 'url' => '/admin/category/add', 'category' => 'Catalog', 'permission' => 'category'],
        ['title' => 'Deliverymen (Panel)', 'url' => '/admin/users/delivery-man/list', 'category' => 'Fleet', 'permission' => 'deliveryman'],
        ['title' => 'Live Dispatch Overview', 'url' => '/admin/dispatch', 'category' => 'Dispatch', 'permission' => 'dispatch'],
        ['title' => 'Customers List', 'url' => '/admin/users/customer/list', 'category' => 'Customers', 'permission' => 'customer_management'],
        ['title' => 'Singapore Zones & Polygons', 'url' => '/admin/business-settings/zone', 'category' => 'Logistics', 'permission' => 'settings'],
        ['title' => 'Delivery Rules', 'url' => '/admin/delivery-management/delivery-rule', 'category' => 'Logistics', 'permission' => 'settings'],
        ['title' => 'Singapore Areas', 'url' => '/admin/delivery-management/area', 'category' => 'Logistics', 'permission' => 'settings'],
        ['title' => 'Postal / Zip Codes', 'url' => '/admin/delivery-management/zip-code', 'category' => 'Logistics', 'permission' => 'settings'],
        ['title' => 'Finance & Settlements', 'url' => '/admin/transactions', 'category' => 'Finance', 'permission' => 'dashboard'],
        ['title' => 'Day-Wise Transaction Report', 'url' => '/admin/transactions/report/day-wise-report', 'category' => 'Reports', 'permission' => 'report'],
        ['title' => 'Business Setup', 'url' => '/admin/business-settings/business-setup', 'category' => 'Settings', 'permission' => 'settings'],
        ['title' => 'Custom Roles & Permissions', 'url' => '/admin/users/custom-role/create', 'category' => 'Staff', 'permission' => 'employee'],
        ['title' => 'Admin Employees', 'url' => '/admin/users/employee/list', 'category' => 'Staff', 'permission' => 'employee'],
    ];

    public function search(Request $request): JsonResponse
    {
        $q = trim((string) $request->input('query', ''));
        $admin = $this->adminService->current();
        $zoneId = $admin?->zone_id;

        $results = [];
        foreach (self::ROUTE_CATALOG as $route) {
            if (! $this->adminService->modulePermission($route['permission'])) {
                continue;
            }
            if ($q === '' || stripos($route['title'], $q) !== false || stripos($route['category'], $q) !== false) {
                $results[] = [
                    'title' => $route['title'],
                    'subtitle' => $route['url'],
                    'url' => $route['url'],
                    'category' => $route['category'],
                ];
            }
        }

        if ($q !== '') {
            if ($this->adminService->modulePermission('order')) {
                Order::query()
                    ->when($zoneId, fn ($qr, $z) => $qr->where('zone_id', $z))
                    ->where('id', 'like', "%{$q}%")
                    ->limit(4)
                    ->get(['id', 'order_status', 'order_amount'])
                    ->each(function (Order $o) use (&$results) {
                        $results[] = [
                            'title' => "Order #{$o->id}",
                            'subtitle' => strtoupper($o->order_status).' · S$'.number_format((float) $o->order_amount, 2),
                            'url' => "/admin/order/details/{$o->id}",
                            'category' => 'Order Record',
                        ];
                    });
            }

            if ($this->adminService->modulePermission('store')) {
                Store::query()
                    ->when($zoneId, fn ($qr, $z) => $qr->where('zone_id', $z))
                    ->where('name', 'like', "%{$q}%")
                    ->limit(4)
                    ->get(['id', 'name', 'address'])
                    ->each(function (Store $s) use (&$results) {
                        $results[] = [
                            'title' => $s->name,
                            'subtitle' => (string) ($s->address ?? 'Store'),
                            'url' => "/admin/store/view/{$s->id}",
                            'category' => 'Store Record',
                        ];
                    });
            }

            if ($this->adminService->modulePermission('item')) {
                Item::query()
                    ->where('name', 'like', "%{$q}%")
                    ->limit(4)
                    ->get(['id', 'name', 'price'])
                    ->each(function (Item $item) use (&$results) {
                        $results[] = [
                            'title' => $item->name,
                            'subtitle' => 'S$'.number_format((float) $item->price, 2),
                            'url' => "/admin/item/view/{$item->id}",
                            'category' => 'Item Record',
                        ];
                    });
            }

            if ($this->adminService->modulePermission('customer_management')) {
                User::query()
                    ->where(function ($qr) use ($q) {
                        $qr->where('f_name', 'like', "%{$q}%")
                            ->orWhere('l_name', 'like', "%{$q}%")
                            ->orWhere('email', 'like', "%{$q}%");
                    })
                    ->limit(4)
                    ->get(['id', 'f_name', 'l_name', 'email'])
                    ->each(function (User $u) use (&$results) {
                        $results[] = [
                            'title' => trim("{$u->f_name} {$u->l_name}") ?: $u->email,
                            'subtitle' => $u->email ?? '',
                            'url' => "/admin/users/customer/view/{$u->id}",
                            'category' => 'Customer Record',
                        ];
                    });
            }
        }

        return response()->json(['results' => array_slice($results, 0, 18)]);
    }

    public function recent(): JsonResponse
    {
        $admin = $this->adminService->current();
        $rows = RecentSearch::query()
            ->where('user_id', $admin?->id)
            ->orderByDesc('id')
            ->limit(8)
            ->get();

        return response()->json(['recent' => $rows]);
    }

    public function storeClicked(Request $request): JsonResponse
    {
        $admin = $this->adminService->current();
        if ($admin) {
            RecentSearch::query()->create([
                'user_id' => $admin->id,
                'user_type' => 'admin',
                'route_name' => (string) $request->input('title', ''),
                'route_uri' => (string) $request->input('url', ''),
            ]);
        }

        return response()->json(['ok' => true]);
    }
}
