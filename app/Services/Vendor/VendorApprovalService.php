<?php

namespace App\Services\Vendor;

use App\Models\Store;
use App\Models\Vendor;
use App\Models\VendorEmployee;

class VendorApprovalService
{
    public function approve(Vendor $vendor): Vendor
    {
        $vendor->forceFill([
            'approval_status' => Vendor::APPROVAL_APPROVED,
            'status' => true,
            'rejection_note' => null,
            'denied_at' => null,
        ])->save();

        return $vendor;
    }

    public function deny(Vendor $vendor, ?string $note): Vendor
    {
        $vendor->forceFill([
            'approval_status' => Vendor::APPROVAL_DENIED,
            'status' => false,
            'rejection_note' => $note,
            'denied_at' => now(),
        ])->save();

        return $vendor;
    }

    /**
     * Admin on/off switch for an approved vendor.
     * Suspending clears auth tokens on vendor & employees and latches paused_by_vendor on active stores.
     * Reactivating restores only stores with paused_by_vendor = 1, suspended_for_cash = 0, and approval_status = 'approved'.
     */
    public function setActive(Vendor $vendor, bool $active): bool
    {
        if ($active && $vendor->approval_status !== Vendor::APPROVAL_APPROVED) {
            return false;
        }

        $vendor->forceFill(['status' => $active])->save();

        if ($active) {
            $paused = Store::withoutGlobalScopes()
                ->where('vendor_id', $vendor->id)
                ->where('paused_by_vendor', true);

            (clone $paused)
                ->where('suspended_for_cash', false)
                ->where('approval_status', 'approved')
                ->update([
                    'status' => 1,
                    'paused_by_vendor' => false,
                ]);

            $paused->update(['paused_by_vendor' => false]);
        } else {
            Store::withoutGlobalScopes()
                ->where('vendor_id', $vendor->id)
                ->where('status', 1)
                ->update([
                    'status' => 0,
                    'paused_by_vendor' => true,
                ]);

            $vendor->forceFill(['auth_token' => null])->save();
            VendorEmployee::query()->where('vendor_id', $vendor->id)->update(['auth_token' => null]);
        }

        return true;
    }
}
