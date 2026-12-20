<?php

namespace App\Http\Controllers\Admin\Subscription;

use App\Http\Controllers\Controller;
use App\Models\BusinessSetting;
use App\Models\Store;
use App\Models\StoreSubscription;
use App\Models\SubscriptionPackage;
use App\Models\SubscriptionTransaction;
use Barryvdh\DomPDF\Facade\Pdf;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;
use Inertia\Response;

class SubscriptionController extends Controller
{
    private const SETTING_KEYS = [
        'subscription_deadline_warning_days',
        'subscription_deadline_warning_message',
        'subscription_free_trial_days',
        'subscription_free_trial_type',
        'subscription_free_trial_status',
        'subscription_usage_max_time',
    ];

    public function index(Request $request): Response
    {
        $search = trim((string) $request->query('search', ''));
        $moduleType = $request->query('module_type', 'all');

        $packages = SubscriptionPackage::query()
            ->when(in_array($moduleType, ['all', 'rental', 'service'], true) && $moduleType !== 'all', fn ($q) => $q->where('module_type', $moduleType))
            ->when($search !== '', fn ($q) => $q->where('package_name', 'like', "%{$search}%"))
            ->orderByDesc('id')
            ->get();

        $activeCounts = StoreSubscription::query()
            ->where('status', 1)
            ->select('package_id', DB::raw('COUNT(*) as total'))
            ->groupBy('package_id')
            ->pluck('total', 'package_id');

        $packages->each(function (SubscriptionPackage $pkg) use ($activeCounts) {
            $pkg->setAttribute('active_subscribers_count', (int) ($activeCounts[$pkg->id] ?? 0));
        });

        $settings = [];
        foreach (self::SETTING_KEYS as $key) {
            $settings[$key] = BusinessSetting::getValue($key);
        }

        return Inertia::render('Subscriptions/Packages', [
            'packages' => $packages,
            'settings' => $settings,
            'filters' => [
                'search' => $search,
                'module_type' => $moduleType,
            ],
        ]);
    }

    public function packageStore(Request $request): RedirectResponse|JsonResponse
    {
        $data = $request->validate([
            'package_name' => ['required', 'string', 'max:191'],
            'price' => ['required', 'numeric', 'min:0'],
            'validity' => ['required', 'integer', 'min:1'],
            'max_order' => ['required', 'string', 'max:255'],
            'max_product' => ['required', 'string', 'max:255'],
            'pos' => ['nullable', 'boolean'],
            'mobile_app' => ['nullable', 'boolean'],
            'chat' => ['nullable', 'boolean'],
            'review' => ['nullable', 'boolean'],
            'self_delivery' => ['nullable', 'boolean'],
            'status' => ['nullable', 'boolean'],
            'default' => ['nullable', 'boolean'],
            'colour' => ['nullable', 'string', 'max:50'],
            'text' => ['nullable', 'string'],
            'module_type' => ['nullable', 'string', 'max:20'],
        ]);

        $package = SubscriptionPackage::query()->create([
            'package_name' => $data['package_name'],
            'price' => (float) $data['price'],
            'validity' => (int) $data['validity'],
            'max_order' => $data['max_order'],
            'max_product' => $data['max_product'],
            'pos' => (bool) ($data['pos'] ?? false),
            'mobile_app' => (bool) ($data['mobile_app'] ?? false),
            'chat' => (bool) ($data['chat'] ?? false),
            'review' => (bool) ($data['review'] ?? false),
            'self_delivery' => (bool) ($data['self_delivery'] ?? false),
            'status' => array_key_exists('status', $data) ? (bool) $data['status'] : true,
            'default' => (bool) ($data['default'] ?? false),
            'colour' => $data['colour'] ?? null,
            'text' => $data['text'] ?? null,
            'module_type' => $data['module_type'] ?? 'all',
        ]);

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'message' => 'Subscription package created.',
                'package' => $package,
            ], 201);
        }

        return back()->with('success', 'Subscription package created.');
    }

    public function packageUpdate(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $package = SubscriptionPackage::query()->findOrFail($id);

        $data = $request->validate([
            'package_name' => ['required', 'string', 'max:191'],
            'price' => ['required', 'numeric', 'min:0'],
            'validity' => ['required', 'integer', 'min:1'],
            'max_order' => ['required', 'string', 'max:255'],
            'max_product' => ['required', 'string', 'max:255'],
            'pos' => ['nullable', 'boolean'],
            'mobile_app' => ['nullable', 'boolean'],
            'chat' => ['nullable', 'boolean'],
            'review' => ['nullable', 'boolean'],
            'self_delivery' => ['nullable', 'boolean'],
            'status' => ['nullable', 'boolean'],
            'default' => ['nullable', 'boolean'],
            'colour' => ['nullable', 'string', 'max:50'],
            'text' => ['nullable', 'string'],
            'module_type' => ['nullable', 'string', 'max:20'],
        ]);

        $package->update([
            'package_name' => $data['package_name'],
            'price' => (float) $data['price'],
            'validity' => (int) $data['validity'],
            'max_order' => $data['max_order'],
            'max_product' => $data['max_product'],
            'pos' => (bool) ($data['pos'] ?? $package->pos),
            'mobile_app' => (bool) ($data['mobile_app'] ?? $package->mobile_app),
            'chat' => (bool) ($data['chat'] ?? $package->chat),
            'review' => (bool) ($data['review'] ?? $package->review),
            'self_delivery' => (bool) ($data['self_delivery'] ?? $package->self_delivery),
            'status' => array_key_exists('status', $data) ? (bool) $data['status'] : $package->status,
            'default' => array_key_exists('default', $data) ? (bool) $data['default'] : $package->default,
            'colour' => $data['colour'] ?? $package->colour,
            'text' => $data['text'] ?? $package->text,
            'module_type' => $data['module_type'] ?? $package->module_type,
        ]);

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'message' => 'Subscription package updated.',
                'package' => $package->fresh(),
            ]);
        }

        return back()->with('success', 'Subscription package updated.');
    }

    public function packageStatus(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $package = SubscriptionPackage::query()->findOrFail($id);
        $data = $request->validate([
            'status' => ['nullable', 'boolean'],
        ]);

        $package->status = array_key_exists('status', $data) ? (bool) $data['status'] : ! $package->status;
        $package->save();

        if ($this->wantsRawJson($request)) {
            return response()->json(['ok' => true, 'status' => (bool) $package->status]);
        }

        return back()->with('success', 'Package status updated.');
    }

    public function packageDestroy(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $package = SubscriptionPackage::query()->findOrFail($id);

        if (StoreSubscription::query()->where('package_id', $package->id)->where('status', 1)->exists()) {
            $message = 'Cannot delete a package with active subscribers.';
            if ($this->wantsRawJson($request)) {
                return response()->json(['message' => $message], 422);
            }

            return back()->with('error', $message);
        }

        $package->delete();

        if ($this->wantsRawJson($request)) {
            return response()->json(['message' => 'Subscription package deleted.']);
        }

        return back()->with('success', 'Subscription package deleted.');
    }

    public function packageShow(Request $request, int $id): Response
    {
        $package = SubscriptionPackage::query()->findOrFail($id);

        $transactions = SubscriptionTransaction::query()
            ->where('package_id', $package->id)
            ->orderByDesc('id')
            ->paginate(20)
            ->withQueryString();

        $storeIds = $transactions->getCollection()->pluck('store_id')->unique()->filter()->all();
        $stores = Store::withoutGlobalScopes()->whereIn('id', $storeIds)->get(['id', 'name', 'phone', 'email'])->keyBy('id');

        $transactions->through(function (SubscriptionTransaction $txn) use ($stores) {
            $txn->setAttribute('store', $stores->get($txn->store_id));

            return $txn;
        });

        $overview = [
            'total_subscribers' => StoreSubscription::query()->where('package_id', $package->id)->count(),
            'active_subscribers' => StoreSubscription::query()->where('package_id', $package->id)->where('status', 1)->count(),
            'total_transactions' => SubscriptionTransaction::query()->where('package_id', $package->id)->count(),
            'total_revenue' => (float) SubscriptionTransaction::query()
                ->where('package_id', $package->id)
                ->where('payment_status', 'success')
                ->sum('paid_amount'),
        ];

        return Inertia::render('Subscriptions/PackageShow', [
            'package' => $package,
            'transactions' => $transactions,
            'overview' => $overview,
        ]);
    }

    public function invoice(Request $request, int $transactionId)
    {
        $transaction = SubscriptionTransaction::query()->findOrFail($transactionId);
        $store = Store::withoutGlobalScopes()->find($transaction->store_id);
        $package = SubscriptionPackage::query()->find($transaction->package_id);
        $businessName = e((string) BusinessSetting::getValue('business_name', 'Dawood Provision'));
        $currency = e((string) BusinessSetting::getValue('currency', 'SGD'));

        $storeName = e($store?->name ?? 'Store #'.$transaction->store_id);
        $packageName = e($package?->package_name ?? 'Package #'.$transaction->package_id);
        $paidAmount = number_format((float) $transaction->paid_amount, 2);
        $paymentMethod = e($transaction->payment_method);
        $paymentStatus = e($transaction->payment_status);
        $date = $transaction->created_at?->format('Y-m-d H:i') ?? now()->format('Y-m-d H:i');

        $html = <<<HTML
<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><title>Subscription Invoice #{$transaction->id}</title>
<style>body{font-family:DejaVu Sans,sans-serif;font-size:13px;color:#1e293b}h1{font-size:20px;margin-bottom:4px}table{width:100%;border-collapse:collapse;margin-top:20px}th,td{border:1px solid #cbd5e1;padding:8px;text-align:left}</style>
</head>
<body>
<h1>{$businessName} — Subscription Invoice</h1>
<p>Invoice #: {$transaction->id} | Date: {$date}</p>
<p>Store: {$storeName} | Package: {$packageName}</p>
<table>
<thead><tr><th>Plan Type</th><th>Validity (Days)</th><th>Payment Method</th><th>Status</th><th>Paid Amount ({$currency})</th></tr></thead>
<tbody><tr><td>{$transaction->plan_type}</td><td>{$transaction->validity}</td><td>{$paymentMethod}</td><td>{$paymentStatus}</td><td>{$paidAmount}</td></tr></tbody>
</table>
</body>
</html>
HTML;

        $pdf = Pdf::loadHTML($html);
        $filename = "subscription-invoice-{$transaction->id}.pdf";

        return $request->boolean('download') ? $pdf->download($filename) : $pdf->stream($filename);
    }

    public function settingsUpdate(Request $request): RedirectResponse|JsonResponse
    {
        $data = $request->validate([
            'subscription_deadline_warning_days' => ['nullable', 'integer', 'min:0'],
            'subscription_deadline_warning_message' => ['nullable', 'string', 'max:500'],
            'subscription_free_trial_days' => ['nullable', 'integer', 'min:1'],
            'subscription_free_trial_type' => ['nullable', 'in:day,month,year'],
            'subscription_free_trial_status' => ['nullable', 'boolean'],
            'subscription_usage_max_time' => ['nullable', 'numeric', 'min:0'],
        ]);

        foreach (self::SETTING_KEYS as $key) {
            if (! array_key_exists($key, $data)) {
                continue;
            }

            $value = $data[$key];
            if ($key === 'subscription_free_trial_days' && $value !== null) {
                $unit = $data['subscription_free_trial_type'] ?? 'day';
                $value = match ($unit) {
                    'year' => (int) $value * 365,
                    'month' => (int) $value * 30,
                    default => (int) $value,
                };
            } elseif ($key === 'subscription_free_trial_status') {
                $value = (bool) $value ? '1' : '0';
            }

            BusinessSetting::setValue($key, $value ?? '');
        }

        if ($this->wantsRawJson($request)) {
            return response()->json(['message' => 'Subscription settings saved.']);
        }

        return back()->with('success', 'Subscription settings saved.');
    }

    private function wantsRawJson(Request $request): bool
    {
        return $request->expectsJson() && ! $request->header('X-Inertia');
    }
}
