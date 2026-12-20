<?php

namespace App\Services\Store;

use App\Models\BusinessSetting;
use App\Models\Store;
use App\Models\StoreSubscription;
use App\Models\StoreWallet;
use App\Models\SubscriptionBillingAndRefundHistory;
use App\Models\SubscriptionTransaction;
use App\Models\Vendor;
use App\Services\Vendor\VendorApprovalService;
use App\Services\Vendor\VendorCashLimitService;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

class StoreApprovalService
{
    public function __construct(
        private readonly VendorApprovalService $vendorApproval,
        private readonly VendorCashLimitService $cashLimitService,
    ) {
    }

    public function approve(Store $store): Store
    {
        $store->loadMissing('vendor');

        // Legacy single-store bridge: deciding a vendor's only store decides the parent vendor too.
        if ($store->vendor && $store->vendor->approval_status !== Vendor::APPROVAL_APPROVED && $this->isVendorsOnlyStore($store)) {
            $this->vendorApproval->approve($store->vendor);
            $store->vendor->refresh();
        }

        $store->forceFill([
            'approval_status' => 'approved',
            'approved_at' => now(),
            'denied_at' => null,
            'rejection_note' => null,
            'status' => 1,
        ]);

        $this->holdIfVendorOff($store);
        $this->startSubscriptionPeriod($store);
        $store->save();

        if ($store->vendor) {
            $this->cashLimitService->enforce($store->vendor);
        }

        return $store->fresh();
    }

    public function deny(Store $store, string $note): Store
    {
        $store->loadMissing('vendor');

        if ($store->vendor && $store->vendor->approval_status === Vendor::APPROVAL_PENDING && $this->isVendorsOnlyStore($store)) {
            $this->vendorApproval->deny($store->vendor, $note);
        }

        $store->forceFill([
            'approval_status' => 'denied',
            'denied_at' => now(),
            'rejection_note' => $note,
            'status' => 0,
        ])->save();

        $this->refundHeldPlan($store);

        return $store->fresh();
    }

    public function holdIfVendorOff(Store $store): void
    {
        if ($store->vendor && ! $store->vendor->status) {
            $store->forceFill([
                'status' => 0,
                'paused_by_vendor' => true,
            ]);
        }
    }

    public function markCreatedByAdmin(Store $store): void
    {
        $store->forceFill([
            'approval_status' => 'approved',
            'approved_at' => now(),
        ]);
    }

    private function startSubscriptionPeriod(Store $store): void
    {
        if ($store->store_business_model !== 'subscription') {
            return;
        }

        $held = StoreSubscription::query()
            ->where('store_id', $store->id)
            ->where('status', 0)
            ->where('is_canceled', 0)
            ->latest('id')
            ->first();

        if (! $held) {
            return;
        }

        $latestTxnStatus = SubscriptionTransaction::query()
            ->where('store_subscription_id', $held->id)
            ->latest('id')
            ->value('payment_status');

        if ($latestTxnStatus === 'on_hold') {
            return;
        }

        $days = $held->is_trial
            ? (int) BusinessSetting::getValue('subscription_free_trial_days', 1)
            : (int) $held->validity;

        $held->forceFill([
            'expiry_date' => Carbon::now()->addDays(max(1, $days))->format('Y-m-d'),
            'status' => 1,
        ])->save();
    }

    private function refundHeldPlan(Store $store): float
    {
        $held = StoreSubscription::query()
            ->where('store_id', $store->id)
            ->where('status', 0)
            ->where('is_canceled', 0)
            ->where('is_trial', 0)
            ->latest('id')
            ->first();

        if (! $held) {
            return 0.0;
        }

        $paid = SubscriptionTransaction::query()
            ->where('store_subscription_id', $held->id)
            ->where('payment_status', 'success')
            ->where('paid_amount', '>', 0)
            ->latest('id')
            ->first();

        if (! $paid) {
            return 0.0;
        }

        DB::transaction(function () use ($store, $held, $paid) {
            $wallet = StoreWallet::query()->firstOrNew(['vendor_id' => $store->vendor_id]);
            $wallet->total_earning = (float) ($wallet->total_earning ?? 0) + (float) $paid->paid_amount;
            $wallet->save();

            SubscriptionBillingAndRefundHistory::query()->create([
                'store_id' => $store->id,
                'subscription_id' => $held->id,
                'package_id' => $held->package_id,
                'transaction_type' => 'refund',
                'amount' => (float) $paid->paid_amount,
                'is_success' => true,
                'reference' => 'store_not_approved',
            ]);

            $held->forceFill([
                'is_canceled' => true,
                'canceled_by' => 'admin',
            ])->save();
        });

        return (float) $paid->paid_amount;
    }

    private function isVendorsOnlyStore(Store $store): bool
    {
        return Store::withoutGlobalScopes()
            ->where('vendor_id', $store->vendor_id)
            ->count() === 1;
    }
}
