<?php

namespace App\Services\Vendor;

use App\Models\BusinessSetting;
use App\Models\Store;
use App\Models\StoreWallet;
use App\Models\Vendor;

class VendorCashLimitService
{
    public function isOverLimit(Vendor $vendor): bool
    {
        if ((int) BusinessSetting::getValue('cash_in_hand_overflow_store', 0) !== 1) {
            return false;
        }

        $limit = BusinessSetting::getValue('cash_in_hand_overflow_store_amount');
        if ($limit === null || $limit === '') {
            return false;
        }

        $wallet = StoreWallet::query()->where('vendor_id', $vendor->id)->first();
        if (! $wallet || (float) $wallet->collected_cash <= 0) {
            return false;
        }

        return abs((float) $wallet->collected_cash) >= (float) $limit;
    }

    public function enforce(Vendor $vendor): void
    {
        if ($this->isOverLimit($vendor)) {
            $this->suspend($vendor);
        } else {
            $this->restore($vendor);
        }
    }

    public function enforceAll(): void
    {
        $vendorIds = StoreWallet::query()
            ->where('collected_cash', '>', 0)
            ->pluck('vendor_id')
            ->merge(
                Store::withoutGlobalScopes()
                    ->where('suspended_for_cash', true)
                    ->pluck('vendor_id')
            )
            ->filter()
            ->unique();

        foreach ($vendorIds as $vendorId) {
            $vendor = Vendor::query()->find($vendorId);
            if ($vendor) {
                $this->enforce($vendor);
            }
        }
    }

    private function suspend(Vendor $vendor): void
    {
        $stores = Store::withoutGlobalScopes()
            ->where('vendor_id', $vendor->id)
            ->where('suspended_for_cash', false);

        (clone $stores)
            ->where('status', 1)
            ->update([
                'status' => 0,
                'suspended_for_cash' => true,
            ]);

        (clone $stores)
            ->where('paused_by_vendor', true)
            ->update([
                'suspended_for_cash' => true,
            ]);
    }

    private function restore(Vendor $vendor): void
    {
        $held = Store::withoutGlobalScopes()
            ->where('vendor_id', $vendor->id)
            ->where('suspended_for_cash', true);

        if (! (clone $held)->exists()) {
            return;
        }

        $vendorOn = (bool) $vendor->status;

        (clone $held)
            ->where('paused_by_vendor', false)
            ->where('approval_status', 'approved')
            ->update($vendorOn ? ['status' => 1] : ['paused_by_vendor' => true]);

        $held->update(['suspended_for_cash' => false]);
    }
}
