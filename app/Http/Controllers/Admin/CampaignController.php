<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\Campaign;
use App\Models\Category;
use App\Models\ItemCampaign;
use App\Models\Module;
use App\Models\Store;
use App\Support\FileStorage;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Inertia\Response;
use Rap2hpoutre\FastExcel\FastExcel;

class CampaignController extends Controller
{
    public function basicIndex(Request $request): Response
    {
        $search = trim((string) $request->query('search', ''));
        $moduleId = $request->query('module_id') ? (int) $request->query('module_id') : (int) (config('module.current_module_id') ?: 0);

        $campaigns = Campaign::query()
            ->when($moduleId > 0, fn ($q) => $q->where('module_id', $moduleId))
            ->when($search !== '', fn ($q) => $q->where('title', 'like', "%{$search}%"))
            ->orderByDesc('id')
            ->paginate(20)
            ->withQueryString();

        $campaignIds = $campaigns->pluck('id')->all();
        $storeLinks = empty($campaignIds)
            ? collect()
            : DB::table('campaign_store')
                ->join('stores', 'stores.id', '=', 'campaign_store.store_id')
                ->whereIn('campaign_store.campaign_id', $campaignIds)
                ->get(['campaign_store.campaign_id', 'campaign_store.store_id', 'campaign_store.campaign_status', 'stores.name as store_name'])
                ->groupBy('campaign_id');

        $campaigns->through(function (Campaign $c) use ($storeLinks) {
            $c->setAttribute('enrolled_stores', $storeLinks->get($c->id, collect())->values());

            return $c;
        });

        return Inertia::render('Marketing/BasicCampaigns', [
            'campaigns' => $campaigns,
            'stores' => Store::query()->where('status', true)->orderBy('name')->get(['id', 'name', 'module_id']),
            'modules' => Module::query()->where('status', true)->orderBy('id')->get(['id', 'module_name', 'module_type']),
            'filters' => [
                'search' => $search,
                'module_id' => $moduleId ?: null,
            ],
        ]);
    }

    public function basicStore(Request $request): RedirectResponse|JsonResponse
    {
        $data = $request->validate([
            'title' => ['required', 'string', 'max:191'],
            'description' => ['nullable', 'string'],
            'start_date' => ['required', 'date'],
            'end_date' => ['required', 'date', 'after_or_equal:start_date'],
            'start_time' => ['nullable', 'string'],
            'end_time' => ['nullable', 'string'],
            'module_id' => ['nullable', 'integer', 'exists:modules,id'],
            'status' => ['nullable', 'boolean'],
            'image' => ['nullable', 'image', 'max:2048'],
        ]);

        $image = $request->hasFile('image') ? FileStorage::uploadImage('campaign', $request->file('image')) : null;
        $moduleId = (int) ($data['module_id'] ?? config('module.current_module_id') ?: 1);

        $campaign = Campaign::query()->create([
            'title' => $data['title'],
            'description' => $data['description'] ?? null,
            'start_date' => $data['start_date'],
            'end_date' => $data['end_date'],
            'start_time' => $data['start_time'] ?? null,
            'end_time' => $data['end_time'] ?? null,
            'module_id' => $moduleId,
            'admin_id' => auth('admin')->id() ?: 1,
            'status' => array_key_exists('status', $data) ? (bool) $data['status'] : true,
            'image' => $image,
            'slug' => Str::slug($data['title']).'-'.Str::lower(Str::random(4)),
        ]);

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'message' => 'Basic campaign created successfully.',
                'campaign' => $campaign,
            ], 201);
        }

        return back()->with('success', 'Basic campaign created successfully.');
    }

    public function basicUpdate(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $campaign = Campaign::query()->findOrFail($id);

        $data = $request->validate([
            'title' => ['required', 'string', 'max:191'],
            'description' => ['nullable', 'string'],
            'start_date' => ['required', 'date'],
            'end_date' => ['required', 'date', 'after_or_equal:start_date'],
            'start_time' => ['nullable', 'string'],
            'end_time' => ['nullable', 'string'],
            'module_id' => ['nullable', 'integer', 'exists:modules,id'],
            'status' => ['nullable', 'boolean'],
            'image' => ['nullable', 'image', 'max:2048'],
        ]);

        $image = $request->hasFile('image')
            ? FileStorage::uploadImage('campaign', $request->file('image'), $campaign->image)
            : $campaign->image;

        $campaign->update([
            'title' => $data['title'],
            'description' => $data['description'] ?? $campaign->description,
            'start_date' => $data['start_date'],
            'end_date' => $data['end_date'],
            'start_time' => $data['start_time'] ?? $campaign->start_time,
            'end_time' => $data['end_time'] ?? $campaign->end_time,
            'module_id' => (int) ($data['module_id'] ?? $campaign->module_id),
            'status' => array_key_exists('status', $data) ? (bool) $data['status'] : $campaign->status,
            'image' => $image,
        ]);

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'message' => 'Basic campaign updated successfully.',
                'campaign' => $campaign->fresh(),
            ]);
        }

        return back()->with('success', 'Basic campaign updated successfully.');
    }

    public function basicStatus(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $campaign = Campaign::query()->findOrFail($id);
        $data = $request->validate(['status' => ['nullable', 'boolean']]);

        $campaign->status = array_key_exists('status', $data) ? (bool) $data['status'] : ! $campaign->status;
        $campaign->save();

        if ($this->wantsRawJson($request)) {
            return response()->json(['ok' => true, 'status' => (bool) $campaign->status]);
        }

        return back()->with('success', 'Basic campaign status updated.');
    }

    public function basicDestroy(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $campaign = Campaign::query()->findOrFail($id);

        DB::transaction(function () use ($campaign): void {
            DB::table('campaign_store')->where('campaign_id', $campaign->id)->delete();
            $campaign->delete();
        });

        if ($this->wantsRawJson($request)) {
            return response()->json(['ok' => true, 'message' => 'Basic campaign deleted.']);
        }

        return back()->with('success', 'Basic campaign deleted.');
    }

    public function basicStoreJoin(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $campaign = Campaign::query()->findOrFail($id);

        $data = $request->validate([
            'store_id' => ['required', 'integer', 'exists:stores,id'],
            'campaign_status' => ['nullable', 'in:pending,confirmed,rejected'],
        ]);

        $status = $data['campaign_status'] ?? 'confirmed';

        DB::table('campaign_store')->updateOrInsert(
            ['campaign_id' => $campaign->id, 'store_id' => (int) $data['store_id']],
            ['campaign_status' => $status, 'updated_at' => now(), 'created_at' => now()]
        );

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'ok' => true,
                'message' => 'Store joined campaign.',
                'campaign_id' => $campaign->id,
                'store_id' => (int) $data['store_id'],
                'campaign_status' => $status,
            ]);
        }

        return back()->with('success', 'Store joined campaign.');
    }

    public function basicStoreRemove(Request $request, int $id, int $storeId): RedirectResponse|JsonResponse
    {
        Campaign::query()->findOrFail($id);

        DB::table('campaign_store')
            ->where('campaign_id', $id)
            ->where('store_id', $storeId)
            ->delete();

        if ($this->wantsRawJson($request)) {
            return response()->json(['ok' => true, 'message' => 'Store removed from campaign.']);
        }

        return back()->with('success', 'Store removed from campaign.');
    }

    public function itemIndex(Request $request): Response
    {
        $search = trim((string) $request->query('search', ''));
        $moduleId = $request->query('module_id') ? (int) $request->query('module_id') : (int) (config('module.current_module_id') ?: 0);

        $campaigns = ItemCampaign::query()
            ->when($moduleId > 0, fn ($q) => $q->where('module_id', $moduleId))
            ->when($search !== '', fn ($q) => $q->where('title', 'like', "%{$search}%"))
            ->orderByDesc('id')
            ->paginate(20)
            ->withQueryString();

        return Inertia::render('Marketing/ItemCampaigns', [
            'campaigns' => $campaigns,
            'stores' => Store::query()->where('status', true)->orderBy('name')->get(['id', 'name', 'module_id']),
            'categories' => Category::query()->where('status', true)->orderBy('name')->get(['id', 'name', 'module_id']),
            'modules' => Module::query()->where('status', true)->orderBy('id')->get(['id', 'module_name', 'module_type']),
            'filters' => [
                'search' => $search,
                'module_id' => $moduleId ?: null,
            ],
        ]);
    }

    public function itemStore(Request $request): RedirectResponse|JsonResponse
    {
        $data = $request->validate([
            'title' => ['required', 'string', 'max:191'],
            'description' => ['nullable', 'string'],
            'store_id' => ['required', 'integer', 'exists:stores,id'],
            'category_id' => ['nullable', 'integer', 'exists:categories,id'],
            'module_id' => ['nullable', 'integer', 'exists:modules,id'],
            'price' => ['required', 'numeric', 'min:0'],
            'discount' => ['nullable', 'numeric', 'min:0'],
            'discount_type' => ['nullable', 'in:percent,percentage,amount'],
            'tax' => ['nullable', 'numeric', 'min:0'],
            'tax_type' => ['nullable', 'in:percent,amount'],
            'stock' => ['nullable', 'integer', 'min:0'],
            'veg' => ['nullable', 'boolean'],
            'maximum_cart_quantity' => ['nullable', 'integer', 'min:1'],
            'start_date' => ['required', 'date'],
            'end_date' => ['required', 'date', 'after_or_equal:start_date'],
            'start_time' => ['nullable', 'string'],
            'end_time' => ['nullable', 'string'],
            'status' => ['nullable', 'boolean'],
            'image' => ['nullable', 'image', 'max:2048'],
        ]);

        $store = Store::query()->findOrFail((int) $data['store_id']);
        $image = $request->hasFile('image') ? FileStorage::uploadImage('campaign', $request->file('image')) : null;
        $moduleId = (int) ($data['module_id'] ?? $store->module_id ?? config('module.current_module_id') ?: 1);

        $itemCampaign = ItemCampaign::query()->create([
            'title' => $data['title'],
            'description' => $data['description'] ?? null,
            'store_id' => $store->id,
            'category_id' => $data['category_id'] ?? null,
            'category_ids' => ! empty($data['category_id']) ? json_encode([['id' => (string) $data['category_id'], 'position' => 1]]) : null,
            'module_id' => $moduleId,
            'admin_id' => auth('admin')->id() ?: 1,
            'price' => (float) $data['price'],
            'discount' => (float) ($data['discount'] ?? 0),
            'discount_type' => ($data['discount_type'] ?? 'percent') === 'percentage' ? 'percent' : ($data['discount_type'] ?? 'percent'),
            'tax' => (float) ($data['tax'] ?? 0),
            'tax_type' => $data['tax_type'] ?? 'percent',
            'stock' => (int) ($data['stock'] ?? 0),
            'veg' => (bool) ($data['veg'] ?? false),
            'maximum_cart_quantity' => $data['maximum_cart_quantity'] ?? null,
            'start_date' => $data['start_date'],
            'end_date' => $data['end_date'],
            'start_time' => $data['start_time'] ?? null,
            'end_time' => $data['end_time'] ?? null,
            'status' => array_key_exists('status', $data) ? (bool) $data['status'] : true,
            'image' => $image,
            'slug' => Str::slug($data['title']).'-'.Str::lower(Str::random(4)),
        ]);

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'message' => 'Item campaign created successfully.',
                'campaign' => $itemCampaign,
            ], 201);
        }

        return back()->with('success', 'Item campaign created successfully.');
    }

    public function itemUpdate(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $itemCampaign = ItemCampaign::query()->findOrFail($id);

        $data = $request->validate([
            'title' => ['required', 'string', 'max:191'],
            'description' => ['nullable', 'string'],
            'store_id' => ['nullable', 'integer', 'exists:stores,id'],
            'category_id' => ['nullable', 'integer', 'exists:categories,id'],
            'module_id' => ['nullable', 'integer', 'exists:modules,id'],
            'price' => ['required', 'numeric', 'min:0'],
            'discount' => ['nullable', 'numeric', 'min:0'],
            'discount_type' => ['nullable', 'in:percent,percentage,amount'],
            'tax' => ['nullable', 'numeric', 'min:0'],
            'tax_type' => ['nullable', 'in:percent,amount'],
            'stock' => ['nullable', 'integer', 'min:0'],
            'veg' => ['nullable', 'boolean'],
            'maximum_cart_quantity' => ['nullable', 'integer', 'min:1'],
            'start_date' => ['required', 'date'],
            'end_date' => ['required', 'date', 'after_or_equal:start_date'],
            'start_time' => ['nullable', 'string'],
            'end_time' => ['nullable', 'string'],
            'status' => ['nullable', 'boolean'],
            'image' => ['nullable', 'image', 'max:2048'],
        ]);

        $image = $request->hasFile('image')
            ? FileStorage::uploadImage('campaign', $request->file('image'), $itemCampaign->image)
            : $itemCampaign->image;

        $itemCampaign->update([
            'title' => $data['title'],
            'description' => $data['description'] ?? $itemCampaign->description,
            'store_id' => $data['store_id'] ?? $itemCampaign->store_id,
            'category_id' => array_key_exists('category_id', $data) ? $data['category_id'] : $itemCampaign->category_id,
            'module_id' => (int) ($data['module_id'] ?? $itemCampaign->module_id),
            'price' => (float) $data['price'],
            'discount' => (float) ($data['discount'] ?? $itemCampaign->discount),
            'discount_type' => isset($data['discount_type'])
                ? ($data['discount_type'] === 'percentage' ? 'percent' : $data['discount_type'])
                : $itemCampaign->discount_type,
            'tax' => (float) ($data['tax'] ?? $itemCampaign->tax),
            'tax_type' => $data['tax_type'] ?? $itemCampaign->tax_type,
            'stock' => (int) ($data['stock'] ?? $itemCampaign->stock),
            'veg' => array_key_exists('veg', $data) ? (bool) $data['veg'] : $itemCampaign->veg,
            'maximum_cart_quantity' => array_key_exists('maximum_cart_quantity', $data)
                ? $data['maximum_cart_quantity']
                : $itemCampaign->maximum_cart_quantity,
            'start_date' => $data['start_date'],
            'end_date' => $data['end_date'],
            'start_time' => $data['start_time'] ?? $itemCampaign->start_time,
            'end_time' => $data['end_time'] ?? $itemCampaign->end_time,
            'status' => array_key_exists('status', $data) ? (bool) $data['status'] : $itemCampaign->status,
            'image' => $image,
        ]);

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'message' => 'Item campaign updated successfully.',
                'campaign' => $itemCampaign->fresh(),
            ]);
        }

        return back()->with('success', 'Item campaign updated successfully.');
    }

    public function itemStatus(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $itemCampaign = ItemCampaign::query()->findOrFail($id);
        $data = $request->validate(['status' => ['nullable', 'boolean']]);

        $itemCampaign->status = array_key_exists('status', $data) ? (bool) $data['status'] : ! $itemCampaign->status;
        $itemCampaign->save();

        if ($this->wantsRawJson($request)) {
            return response()->json(['ok' => true, 'status' => (bool) $itemCampaign->status]);
        }

        return back()->with('success', 'Item campaign status updated.');
    }

    public function itemDestroy(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $itemCampaign = ItemCampaign::query()->findOrFail($id);
        $itemCampaign->delete();

        if ($this->wantsRawJson($request)) {
            return response()->json(['ok' => true, 'message' => 'Item campaign deleted.']);
        }

        return back()->with('success', 'Item campaign deleted.');
    }

    public function itemExport(Request $request, string $type)
    {
        $moduleId = $request->query('module_id') ? (int) $request->query('module_id') : (int) (config('module.current_module_id') ?: 0);

        $rows = ItemCampaign::query()
            ->when($moduleId > 0, fn ($q) => $q->where('module_id', $moduleId))
            ->orderByDesc('id')
            ->get()
            ->map(fn (ItemCampaign $c) => [
                'ID' => $c->id,
                'Title' => $c->title,
                'Store ID' => $c->store_id,
                'Price' => $c->price,
                'Discount' => $c->discount,
                'Discount Type' => $c->discount_type,
                'Start Date' => $c->start_date?->toDateString(),
                'End Date' => $c->end_date?->toDateString(),
                'Status' => $c->status ? 'Active' : 'Inactive',
            ]);

        $ext = $type === 'csv' ? 'csv' : 'xlsx';

        return (new FastExcel($rows))->download("item-campaigns.{$ext}");
    }

    private function wantsRawJson(Request $request): bool
    {
        return $request->expectsJson() && ! $request->header('X-Inertia');
    }
}
