<?php

namespace App\Services\Order;

use App\Models\AccountTransaction;
use App\Models\Admin;
use App\Models\AdminWallet;
use App\Models\BusinessSetting;
use App\Models\CashBack;
use App\Models\CashBackHistory;
use App\Models\DeliveryManWallet;
use App\Models\Expense;
use App\Models\LoyaltyPointTransaction;
use App\Models\Order;
use App\Models\OrderPayment;
use App\Models\OrderProDiscount;
use App\Models\OrderTransaction;
use App\Models\ParcelCancellation;
use App\Models\ParcelPenaltyFee;
use App\Models\ParcelReturnFees;
use App\Models\Store;
use App\Models\StoreSubscription;
use App\Models\StoreWallet;
use App\Models\User;
use App\Models\WalletTransaction;
use App\Services\Vendor\VendorCashLimitService;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class OrderTransactionService
{
    public function __construct(private readonly VendorCashLimitService $cashLimitService)
    {
    }

    /**
     * Create the canonical OrderTransaction split and credit/debit Admin, Store, DM & Customer wallets.
     */
    public function createOrderTransaction(Order $order, string|bool $receivedBy = false, ?string $status = null): ?OrderTransaction
    {
        $existing = OrderTransaction::query()->where('order_id', $order->id)->first();
        if ($existing) {
            return $existing;
        }

        $order->loadMissing(['store.vendor', 'delivery_man', 'details', 'customer']);
        $type = (string) $order->order_type;

        if ($type !== 'parcel' && ! $order->store) {
            return null;
        }

        $precision = max(0, (int) BusinessSetting::getValue('digit_after_decimal_point', 2));
        $dmTipsEnabled = (int) BusinessSetting::getValue('dm_tips_status', 1) === 1;
        $dmTips = $dmTipsEnabled ? (float) ($order->dm_tips ?? 0) : 0.0;

        $proDiscountRow = OrderProDiscount::query()->where('order_id', $order->id)->first();

        $adminSubsidy = 0.0;
        $storeSubsidy = 0.0;
        $adminCouponSubsidy = 0.0;
        $storeCouponSubsidy = 0.0;
        $storeDiscountAdmin = 0.0;
        $storeDiscountVendor = 0.0;
        $happyHourDiscount = 0.0;
        $adminBundleShare = 0.0;
        $flashAdminDiscount = 0.0;
        $flashStoreDiscount = 0.0;
        $refBonusAmount = 0.0;
        $proDiscount = 0.0;
        $extraDiscount = (float) ($order->extra_discount_amount ?? 0);
        $subscriptionMode = false;
        $commissionPercentage = 0.0;
        $deliveryFeeCommission = 0.0;
        $baseStoreSubsidy = 0.0;
        $storeAmount = 0.0;

        return DB::transaction(function () use (
            $order,
            $type,
            $receivedBy,
            $status,
            $precision,
            $dmTips,
            $proDiscountRow,
            &$adminSubsidy,
            &$storeSubsidy,
            &$adminCouponSubsidy,
            &$storeCouponSubsidy,
            &$storeDiscountAdmin,
            &$storeDiscountVendor,
            &$happyHourDiscount,
            &$adminBundleShare,
            &$flashAdminDiscount,
            &$flashStoreDiscount,
            &$refBonusAmount,
            &$proDiscount,
            $extraDiscount,
            &$subscriptionMode,
            &$commissionPercentage,
            &$deliveryFeeCommission,
            &$baseStoreSubsidy,
            &$storeAmount
        ) {
            if ($order->free_delivery_by === 'admin') {
                $adminSubsidy = (float) ($order->original_delivery_charge ?? 0);
                $expenseType = 'free_delivery';
                if ($proDiscountRow && $proDiscountRow->benefit_type === 'delivery_fee') {
                    $adminSubsidy = (float) ($proDiscountRow->delivery_fee_reduction_amount ?? $adminSubsidy);
                    $expenseType = $proDiscountRow->delivery_offer_type === 'partial_free'
                        ? 'pro_partial_free_delivery'
                        : 'pro_free_delivery';
                }
                $this->bookExpense($expenseType, $adminSubsidy, 'admin', $order->id);
            } elseif ($order->free_delivery_by === 'vendor' && $order->store) {
                $storeSubsidy = (float) ($order->original_delivery_charge ?? 0);
                $this->bookExpense('free_delivery', $storeSubsidy, 'vendor', $order->id, $order->store->id);
            }

            if ($order->coupon_created_by === 'admin' && (float) $order->coupon_discount_amount > 0) {
                $adminCouponSubsidy = (float) $order->coupon_discount_amount;
                $this->bookExpense('coupon_discount', $adminCouponSubsidy, 'admin', $order->id);
            } elseif ($order->coupon_created_by === 'vendor' && (float) $order->coupon_discount_amount > 0 && $order->store) {
                $storeCouponSubsidy = (float) $order->coupon_discount_amount;
                $this->bookExpense('coupon_discount', $storeCouponSubsidy, 'vendor', $order->id, $order->store->id);
            }

            if ((float) $order->ref_bonus_amount > 0) {
                $refBonusAmount = (float) $order->ref_bonus_amount;
                $this->bookExpense('referral_discount', $refBonusAmount, 'admin', $order->id);
            }

            if ($order->delivery_type === 'slightly_delay' && (float) $order->delivery_type_charge > 0) {
                $this->bookExpense('slightly_delay_delivery_charge', (float) $order->delivery_type_charge, 'admin', $order->id);
            }

            if ($proDiscountRow && $proDiscountRow->benefit_type === 'discount') {
                $proDiscount = (float) ($proDiscountRow->amount_saved ?? 0);
                if ($proDiscount > 0) {
                    $this->bookExpense('pro_discount_on_product', $proDiscount, 'admin', $order->id);
                }
            }

            $cashbackHistory = CashBackHistory::query()->where('order_id', $order->id)->first();
            if ($cashbackHistory && (float) $cashbackHistory->calculated_amount > 0 && $cashbackHistory->user_id) {
                $credited = $this->creditCustomerWallet(
                    (int) $cashbackHistory->user_id,
                    (float) $cashbackHistory->calculated_amount,
                    'CashBack',
                    (string) $order->id
                );
                if ($credited) {
                    $this->bookExpense('CashBack', (float) $cashbackHistory->calculated_amount, 'admin', $order->id, null, null, (int) $cashbackHistory->user_id);
                    CashBack::query()->whereKey($cashbackHistory->cash_back_id)->increment('total_used');
                }
            }

            if ($type === 'parcel') {
                $parcelPct = (float) BusinessSetting::getValue('parcel_commission_dm', 0);
                $commissionPercentage = $parcelPct;
                $proDeliveryReduction = ($proDiscountRow && $proDiscountRow->benefit_type === 'delivery_fee')
                    ? (float) ($proDiscountRow->delivery_fee_reduction_amount ?? 0)
                    : 0.0;

                $orderAmountBase = (float) $order->order_amount
                    - $dmTips
                    - (float) $order->additional_charge
                    - (float) $order->extra_packaging_amount
                    - (float) $order->total_tax_amount
                    + $proDeliveryReduction;

                $dmCommission = $parcelPct > 0 ? ($orderAmountBase / 100) * $parcelPct : 0.0;
                $commissionAmount = $orderAmountBase - $dmCommission;
                $subSelfDelivery = false;
            } else {
                $store = $order->store;
                $storeSub = $this->activeSubscription($store);
                $subSelfDelivery = $this->isStoreSelfDelivery($store, $storeSub);
                $rawStoreCommission = $store->comission !== null
                    ? (float) $store->comission
                    : (float) BusinessSetting::getValue('admin_commission', 0);

                $isSubscribed = $store->store_business_model === 'subscription' && $storeSub !== null;

                if ((float) $order->store_discount_amount > 0 && $order->discount_on_product_by === 'vendor') {
                    if ($order->happy_hour_id) {
                        $bundleShare = min((float) $order->bundle_discount_amount, (float) $order->store_discount_amount);
                        $windowShare = (float) $order->store_discount_amount - $bundleShare;
                        $storeDiscountVendor = $windowShare;
                        $happyHourDiscount = $windowShare;

                        if ($windowShare > 0) {
                            $this->bookExpense('happy_hour_discount', $windowShare, 'vendor', $order->id, $store->id);
                        }
                        if ($bundleShare > 0) {
                            $split = $this->bookDiscountExpense($order, $bundleShare, 'bundle_discount', $rawStoreCommission, $isSubscribed);
                            $storeDiscountVendor += $split['store'];
                            $adminBundleShare += $split['admin'];
                        }
                    } else {
                        $expenseType = (float) $order->bundle_discount_amount > 0 ? 'bundle_discount' : 'discount_on_product';
                        $split = $this->bookDiscountExpense($order, (float) $order->store_discount_amount, $expenseType, $rawStoreCommission, $isSubscribed);
                        $storeDiscountVendor = $split['store'];
                        $adminBundleShare += $split['admin'];
                    }
                } elseif ((float) $order->store_discount_amount > 0 && $order->discount_on_product_by === 'admin') {
                    $bundleShare = min((float) $order->bundle_discount_amount, (float) $order->store_discount_amount);
                    $adminShare = (float) $order->store_discount_amount - $bundleShare;
                    if ($adminShare > 0) {
                        $storeDiscountAdmin = $adminShare;
                        $this->bookExpense('discount_on_product', $adminShare, 'admin', $order->id);
                    }
                    if ($bundleShare > 0) {
                        $split = $this->bookDiscountExpense($order, $bundleShare, 'bundle_discount', $rawStoreCommission, $isSubscribed);
                        $storeDiscountVendor += $split['store'];
                        $adminBundleShare += $split['admin'];
                    }
                }

                if ((float) $order->bogo_discount_amount > 0) {
                    $storeDiscountVendor += (float) $order->bogo_discount_amount;
                    $this->bookExpense('bogo_discount', (float) $order->bogo_discount_amount, 'vendor', $order->id, $store->id);
                }

                if ((float) $order->flash_admin_discount_amount > 0) {
                    $flashAdminDiscount = (float) $order->flash_admin_discount_amount;
                    $this->bookExpense('flash_sale_discount', $flashAdminDiscount, 'admin', $order->id);
                }

                if ((float) $order->flash_store_discount_amount > 0) {
                    $flashStoreDiscount = (float) $order->flash_store_discount_amount;
                    $this->bookExpense('flash_sale_discount', $flashStoreDiscount, 'vendor', $order->id, $store->id);
                }

                if ($extraDiscount > 0) {
                    $this->bookExpense('extra_discount', $extraDiscount, 'vendor', $order->id, $store->id);
                }

                $orderAmountBase = (float) $order->order_amount
                    - (float) $order->additional_charge
                    - (float) $order->extra_packaging_amount
                    - (float) $order->delivery_charge
                    - (float) $order->total_tax_amount
                    - $dmTips
                    + $flashAdminDiscount
                    + (float) $order->coupon_discount_amount
                    + $storeDiscountAdmin
                    + $flashStoreDiscount
                    + $refBonusAmount
                    + $extraDiscount
                    + $proDiscount;

                if ($order->delivery_type === 'express') {
                    $orderAmountBase -= (float) $order->delivery_type_charge;
                } elseif ($order->delivery_type === 'slightly_delay') {
                    $orderAmountBase += (float) $order->delivery_type_charge;
                }

                $deliveryChargeComPct = (float) BusinessSetting::getValue('delivery_charge_comission', 0);
                $comissionOnDelivery = $deliveryChargeComPct * ((float) $order->original_delivery_charge / 100);

                if ($subSelfDelivery) {
                    $deliveryFeeCommission = 0.0;
                    if ($order->free_delivery_by === 'admin') {
                        $baseStoreSubsidy = $adminSubsidy > 0 ? $adminSubsidy : (float) ($order->original_delivery_charge ?? 0);
                    }
                } elseif ($order->free_delivery_by === 'admin') {
                    $deliveryFeeCommission = (float) $order->original_delivery_charge > 0 ? $comissionOnDelivery : 0.0;
                } else {
                    $deliveryFeeCommission = (float) $order->delivery_charge > 0 ? $comissionOnDelivery : 0.0;
                }

                $commissionableAmount = $orderAmountBase + $happyHourDiscount;

                if ($isSubscribed) {
                    $commissionOnStoreAmount = 0.0;
                    $subscriptionMode = true;
                    $commissionPercentage = 0.0;
                } else {
                    $commissionOnStoreAmount = $rawStoreCommission > 0 ? ($commissionableAmount / 100) * $rawStoreCommission : 0.0;
                    $subscriptionMode = false;
                    $commissionPercentage = $rawStoreCommission;
                }

                $commissionAmount = $commissionOnStoreAmount + $deliveryFeeCommission;
                $dmCommission = (float) $order->original_delivery_charge - $deliveryFeeCommission;

                $storeAmount = $baseStoreSubsidy
                    + $orderAmountBase
                    + (float) $order->total_tax_amount
                    + (float) $order->extra_packaging_amount
                    - $commissionOnStoreAmount
                    - $storeCouponSubsidy
                    - $flashStoreDiscount
                    - $extraDiscount;
            }

            $storedAdminCommission = $commissionAmount
                + (float) $order->additional_charge
                - $adminSubsidy
                - $adminCouponSubsidy
                - $refBonusAmount
                - $storeDiscountAdmin;

            $adminExpense = $adminSubsidy
                + $adminCouponSubsidy
                + $storeDiscountAdmin
                + $flashAdminDiscount
                + $adminBundleShare
                + $refBonusAmount
                + $proDiscount
                + ($order->delivery_type === 'slightly_delay' ? (float) $order->delivery_type_charge : 0.0);

            $storeExpense = $storeSubsidy + $storeCouponSubsidy + $flashStoreDiscount + $extraDiscount;

            $transaction = OrderTransaction::query()->create([
                'vendor_id' => $type === 'parcel' ? null : $order->store?->vendor_id,
                'store_id' => $type === 'parcel' ? null : $order->store_id,
                'delivery_man_id' => $order->delivery_man_id,
                'order_id' => $order->id,
                'order_amount' => round((float) $order->order_amount, $precision),
                'store_amount' => $type === 'parcel' ? 0.0 : round($storeAmount, $precision),
                'admin_commission' => round($storedAdminCommission, $precision),
                'delivery_charge' => round((float) $order->delivery_charge, $precision),
                'original_delivery_charge' => round($dmCommission, $precision),
                'delivery_type_charge' => round((float) $order->delivery_type_charge, $precision),
                'surge_amount' => round((float) $order->surge_amount, $precision),
                'tax' => round((float) $order->total_tax_amount, $precision),
                'received_by' => $receivedBy ?: 'admin',
                'zone_id' => $order->zone_id,
                'module_id' => $order->module_id,
                'parcel_catgory_id' => $order->parcel_category_id,
                'admin_expense' => round($adminExpense, 3),
                'store_expense' => round($storeExpense, 3),
                'status' => $status,
                'dm_tips' => round($dmTips, $precision),
                'delivery_fee_comission' => round($deliveryFeeCommission, $precision),
                'discount_amount_by_store' => round($storeCouponSubsidy + $storeDiscountVendor + $storeSubsidy + $extraDiscount, 3),
                'additional_charge' => round((float) $order->additional_charge, 3),
                'extra_packaging_amount' => round((float) $order->extra_packaging_amount, 3),
                'ref_bonus_amount' => round((float) $order->ref_bonus_amount, 3),
                'pro_discount' => (float) ($proDiscountRow?->benefit_type === 'discount' ? $proDiscountRow->amount_saved : 0),
                'pro_delivery_discount' => (float) ($proDiscountRow?->benefit_type === 'delivery_fee' ? $proDiscountRow->delivery_fee_reduction_amount : 0),
                'is_subscribed' => $subscriptionMode,
                'commission_percentage' => $commissionPercentage,
            ]);

            $adminWallet = $this->adminWallet();
            $adminWallet->total_commission_earning = round(
                (float) $adminWallet->total_commission_earning
                + $commissionAmount
                + (float) $order->additional_charge
                - $adminSubsidy
                - $adminCouponSubsidy
                - $storeDiscountAdmin
                - $flashAdminDiscount
                - $refBonusAmount
                - $proDiscount,
                $precision
            );

            if ($order->delivery_type === 'express' && (float) $order->delivery_type_charge > 0) {
                $adminWallet->total_commission_earning = round(
                    (float) $adminWallet->total_commission_earning + (float) $order->delivery_type_charge,
                    $precision
                );
            }

            $vendorWallet = null;
            if ($type !== 'parcel' && $order->store?->vendor_id) {
                $vendorWallet = $this->storeWallet((int) $order->store->vendor_id);
                if ($subSelfDelivery) {
                    $vendorWallet->total_earning = round((float) $vendorWallet->total_earning + (float) $order->delivery_charge + $dmTips, $precision);
                } else {
                    $adminWallet->delivery_charge = round((float) $adminWallet->delivery_charge + (float) $order->delivery_charge, 3);
                }
                $vendorWallet->total_earning = round((float) $vendorWallet->total_earning + $storeAmount, $precision);
            }

            $dmWallet = null;
            if ($order->delivery_man && ($type === 'parcel' || ! $subSelfDelivery)) {
                $dmWallet = $this->deliveryManWallet((int) $order->delivery_man_id);
                if ($order->delivery_man->earning) {
                    $dmWallet->total_earning = round((float) $dmWallet->total_earning + $dmCommission + $dmTips, $precision);
                } else {
                    $adminWallet->total_commission_earning = round((float) $adminWallet->total_commission_earning + $dmCommission + $dmTips, $precision);
                }
            } else {
                $adminWallet->total_commission_earning = round((float) $adminWallet->total_commission_earning + $dmCommission + $dmTips, $precision);
            }

            $unpaidMethod = OrderPayment::query()
                ->where('order_id', $order->id)
                ->where('payment_status', 'unpaid')
                ->value('payment_method') ?? 'digital_payment';

            $netDue = max(0.0, (float) $order->order_amount - (float) $order->partially_paid_amount);

            if ($receivedBy === 'admin') {
                $adminWallet->digital_received = round((float) $adminWallet->digital_received + $netDue, $precision);
            } elseif ($receivedBy === 'store' && $vendorWallet && ($order->payment_method === 'cash_on_delivery' || $unpaidMethod === 'cash_on_delivery')) {
                $vendorWallet->collected_cash = round((float) $vendorWallet->collected_cash + $netDue, $precision);
                AccountTransaction::query()->create([
                    'from_type' => 'store',
                    'from_id' => (int) $order->store->vendor_id,
                    'current_balance' => (float) $vendorWallet->collected_cash,
                    'amount' => round($netDue, $precision),
                    'method' => 'cash_on_delivery',
                    'ref' => (string) $order->id,
                    'type' => 'collected',
                    'created_by' => 'system',
                ]);
            } elseif ($receivedBy === false) {
                $adminWallet->manual_received = round((float) $adminWallet->manual_received + $netDue, $precision);
            } elseif ($receivedBy === 'deliveryman' && $order->delivery_man && $order->delivery_man->type === 'zone_wise') {
                $dmWallet ??= $this->deliveryManWallet((int) $order->delivery_man_id);
                $dmWallet->collected_cash = round((float) $dmWallet->collected_cash + $netDue, $precision);
                AccountTransaction::query()->create([
                    'from_type' => 'deliveryman',
                    'from_id' => (int) $order->delivery_man_id,
                    'current_balance' => (float) $dmWallet->collected_cash,
                    'amount' => round($netDue, $precision),
                    'method' => 'cash_on_delivery',
                    'ref' => (string) $order->id,
                    'type' => 'collected',
                    'created_by' => 'system',
                ]);
            }

            $adminWallet->save();
            $vendorWallet?->save();
            $dmWallet?->save();

            OrderPayment::query()
                ->where('order_id', $order->id)
                ->where('payment_status', 'unpaid')
                ->update([
                    'payment_status' => 'paid',
                    'payment_method' => $order->payment_method ?? $unpaidMethod,
                ]);

            if (! $order->is_guest && $order->user_id) {
                $this->creditLoyaltyPoints($order);
            }

            if ($receivedBy === 'store' && $order->store?->vendor) {
                $this->cashLimitService->enforce($order->store->vendor);
            }

            return $transaction;
        });
    }

    /**
     * Reverse a delivered order transaction on post-delivery refund approval.
     */
    public function refundOrderTransaction(Order $order): bool
    {
        $order->loadMissing(['store.vendor', 'transaction']);
        $tx = $order->transaction;
        if (! $tx || ! $order->store) {
            return false;
        }

        $precision = max(0, (int) BusinessSetting::getValue('digit_after_decimal_point', 2));
        $receivedBy = $tx->received_by;

        return DB::transaction(function () use ($order, $tx, $receivedBy, $precision): bool {
            $adminWallet = $this->adminWallet();
            $vendorWallet = $this->storeWallet((int) $order->store->vendor_id);

            $adminWallet->total_commission_earning = round(
                (float) $adminWallet->total_commission_earning - (float) $tx->admin_commission + (float) $tx->delivery_fee_comission,
                $precision
            );
            $vendorWallet->total_earning = round(
                (float) $vendorWallet->total_earning - (float) $tx->store_amount,
                $precision
            );

            $storeSub = $this->activeSubscription($order->store);
            $subSelfDelivery = $this->isStoreSelfDelivery($order->store, $storeSub);

            if (in_array($order->order_status, ['delivered', 'refund_requested'], true)) {
                $refundAmount = (float) $order->order_amount
                    - (float) $order->additional_charge
                    - (float) $order->extra_packaging_amount
                    - (float) $order->delivery_charge
                    - (float) $order->delivery_type_charge
                    - (float) $order->dm_tips;
                $txStatus = 'refunded_without_delivery_charge';
            } else {
                $refundAmount = (float) $order->order_amount
                    - (float) $order->additional_charge
                    - (float) $order->extra_packaging_amount;
                $txStatus = 'refunded_with_delivery_charge';

                if ($subSelfDelivery) {
                    $vendorWallet->total_earning = round(
                        (float) $vendorWallet->total_earning - (float) $tx->delivery_charge - (float) $tx->dm_tips,
                        $precision
                    );
                } else {
                    $adminWallet->delivery_charge = round(
                        (float) $adminWallet->delivery_charge - (float) $tx->delivery_charge,
                        3
                    );
                }
            }

            $hasCod = OrderPayment::query()
                ->where('order_id', $order->id)
                ->where('payment_method', 'cash_on_delivery')
                ->exists();

            if ($hasCod) {
                $refundAmount -= (float) $order->partially_paid_amount;
            }

            $refundAmount = round(max(0.0, $refundAmount), $precision);

            if ($receivedBy === 'admin') {
                if ($order->delivery_man_id && $order->payment_method !== 'cash_on_delivery') {
                    $adminWallet->digital_received = round((float) $adminWallet->digital_received - $refundAmount, $precision);
                } else {
                    $adminWallet->manual_received = round((float) $adminWallet->manual_received - $refundAmount, $precision);
                }
            } elseif ($receivedBy === 'store') {
                $vendorWallet->collected_cash = round((float) $vendorWallet->collected_cash - $refundAmount, $precision);
            }

            $tx->status = $txStatus;
            $tx->save();
            $adminWallet->save();
            $vendorWallet->save();

            if ($receivedBy === 'store' && $order->store?->vendor) {
                $this->cashLimitService->enforce($order->store->vendor);
            }

            return true;
        });
    }

    /**
     * Reverse digital/partial pre-delivery payments when an order is canceled before delivery.
     */
    public function refundBeforeDelivered(Order $order): bool
    {
        if ($order->payment_method === 'cash_on_delivery') {
            return false;
        }

        $precision = max(0, (int) BusinessSetting::getValue('digit_after_decimal_point', 2));
        $walletAddRefund = (int) BusinessSetting::getValue('wallet_add_refund', 0) === 1;

        return DB::transaction(function () use ($order, $precision, $walletAddRefund): bool {
            $adminWallet = $this->adminWallet();

            if ($order->payment_status === 'paid') {
                $amount = round((float) $order->order_amount, $precision);
                $adminWallet->digital_received = round((float) $adminWallet->digital_received - $amount, $precision);
                $adminWallet->save();

                if ($walletAddRefund && ! $order->is_guest && $order->user_id && $amount > 0) {
                    $this->creditCustomerWallet((int) $order->user_id, $amount, 'order_refund', (string) $order->id);
                }
            } elseif ($order->payment_status === 'partially_paid') {
                $amount = round((float) $order->partially_paid_amount, $precision);
                $adminWallet->digital_received = round((float) $adminWallet->digital_received - $amount, $precision);
                $adminWallet->save();

                if ($walletAddRefund && ! $order->is_guest && $order->user_id && $amount > 0) {
                    $this->creditCustomerWallet((int) $order->user_id, $amount, 'order_refund', (string) $order->id);
                }
            }

            return true;
        });
    }

    /**
     * Settle returned parcel order fees, DM return fee / penalty fee, and transaction row.
     */
    public function createParcelCancelTransaction(Order $order, string|bool $receivedBy = false): bool
    {
        $cancellation = ParcelCancellation::query()->where('order_id', $order->id)->first();
        if (! $cancellation) {
            return false;
        }

        $precision = max(0, (int) BusinessSetting::getValue('digit_after_decimal_point', 2));
        $dmTipsEnabled = (int) BusinessSetting::getValue('dm_tips_status', 1) === 1;
        $dmTips = $dmTipsEnabled ? (float) ($order->dm_tips ?? 0) : 0.0;
        $returnFee = (float) ($cancellation->return_fee ?? 0);
        $parcelPct = (float) BusinessSetting::getValue('parcel_commission_dm', 0);

        $proDiscountRow = OrderProDiscount::query()->where('order_id', $order->id)->first();
        $proDeliveryReduction = ($proDiscountRow && $proDiscountRow->benefit_type === 'delivery_fee')
            ? (float) ($proDiscountRow->delivery_fee_reduction_amount ?? 0)
            : 0.0;

        $orderAmountBase = (float) $order->order_amount - $dmTips - (float) $order->additional_charge - (float) $order->total_tax_amount + $proDeliveryReduction;
        $dmCommission = $parcelPct > 0 ? ($orderAmountBase / 100) * $parcelPct : 0.0;
        $commissionAmount = $orderAmountBase - $dmCommission;

        return DB::transaction(function () use (
            $order,
            $cancellation,
            $receivedBy,
            $precision,
            $dmTips,
            $returnFee,
            $parcelPct,
            $proDeliveryReduction,
            $dmCommission,
            $commissionAmount
        ): bool {
            $order->order_status = 'returned';
            $order->payment_status = 'paid';
            $order->save();

            $cancellation->return_fee_payment_status = 'paid';
            $cancellation->save();

            $adminWallet = $this->adminWallet();
            $adminWallet->total_commission_earning = round(
                (float) $adminWallet->total_commission_earning + $commissionAmount + (float) $order->additional_charge - $proDeliveryReduction,
                $precision
            );

            $order->loadMissing('delivery_man');
            $dmWallet = null;

            if ($order->delivery_man) {
                $dmWallet = $this->deliveryManWallet((int) $order->delivery_man_id);
                if ($order->delivery_man->earning) {
                    $dmWallet->total_earning = round((float) $dmWallet->total_earning + $dmCommission + $dmTips + $returnFee, $precision);
                    $dmWallet->collected_cash = round((float) $dmWallet->collected_cash + $returnFee, $precision);
                    if ($returnFee > 0 && $order->user_id) {
                        ParcelReturnFees::query()->create([
                            'transaction_id' => (string) Str::uuid(),
                            'delivery_man_id' => $order->delivery_man_id,
                            'user_id' => $order->user_id,
                            'order_id' => $order->id,
                            'amount' => $returnFee,
                        ]);
                    }
                } else {
                    $adminWallet->total_commission_earning = round((float) $adminWallet->total_commission_earning + $dmCommission + $dmTips + $returnFee, $precision);
                }
            } else {
                $adminWallet->total_commission_earning = round((float) $adminWallet->total_commission_earning + $dmCommission + $dmTips + $returnFee, $precision);
            }

            $netDue = max(0.0, (float) $order->order_amount - (float) $order->partially_paid_amount);
            if ($receivedBy === 'admin') {
                $adminWallet->digital_received = round((float) $adminWallet->digital_received + $netDue, $precision);
            } elseif ($receivedBy === false) {
                $adminWallet->manual_received = round((float) $adminWallet->manual_received + $netDue, $precision);
            } elseif ($receivedBy === 'deliveryman' && $dmWallet && $order->delivery_man?->type === 'zone_wise') {
                $dmWallet->collected_cash = round((float) $dmWallet->collected_cash + $netDue, $precision);
            }

            if ($cancellation->return_date && Carbon::parse($cancellation->return_date)->isPast() && $dmWallet && (float) $cancellation->dm_penalty_fee > 0) {
                $penalty = (float) $cancellation->dm_penalty_fee;
                $dmWallet->collected_cash = round((float) $dmWallet->collected_cash + $penalty, $precision);
                ParcelPenaltyFee::query()->create([
                    'transaction_id' => (string) Str::uuid(),
                    'delivery_man_id' => $order->delivery_man_id,
                    'order_id' => $order->id,
                    'amount' => $penalty,
                ]);
            }

            $adminWallet->save();
            $dmWallet?->save();

            OrderTransaction::query()->updateOrCreate(
                ['order_id' => $order->id],
                [
                    'vendor_id' => null,
                    'store_id' => null,
                    'delivery_man_id' => $order->delivery_man_id,
                    'order_amount' => round((float) $order->order_amount, $precision),
                    'store_amount' => 0.0,
                    'admin_commission' => round($commissionAmount + (float) $order->additional_charge, $precision),
                    'delivery_charge' => round((float) $order->delivery_charge, $precision),
                    'original_delivery_charge' => round($dmCommission, $precision),
                    'delivery_type_charge' => round((float) $order->delivery_type_charge, $precision),
                    'surge_amount' => round((float) $order->surge_amount, $precision),
                    'tax' => round((float) $order->total_tax_amount, $precision),
                    'received_by' => $receivedBy ?: 'admin',
                    'zone_id' => $order->zone_id,
                    'module_id' => $order->module_id,
                    'parcel_catgory_id' => $order->parcel_category_id,
                    'admin_expense' => round($proDeliveryReduction, 3),
                    'store_expense' => 0.0,
                    'status' => null,
                    'dm_tips' => round($dmTips, $precision),
                    'delivery_fee_comission' => 0.0,
                    'discount_amount_by_store' => 0.0,
                    'additional_charge' => round((float) $order->additional_charge, 3),
                    'extra_packaging_amount' => round((float) ($order->extra_packaging_amount ?? 0), 3),
                    'ref_bonus_amount' => round((float) ($order->ref_bonus_amount ?? 0), 3),
                    'pro_discount' => 0.0,
                    'pro_delivery_discount' => $proDeliveryReduction,
                    'is_subscribed' => false,
                    'commission_percentage' => $parcelPct,
                ]
            );

            OrderPayment::query()
                ->where('order_id', $order->id)
                ->where('payment_status', 'unpaid')
                ->update(['payment_status' => 'paid']);

            return true;
        });
    }

    public function creditCustomerWallet(int $userId, float $amount, string $type, string $reference): ?WalletTransaction
    {
        if ($amount <= 0) {
            return null;
        }

        return DB::transaction(function () use ($userId, $amount, $type, $reference): ?WalletTransaction {
            $user = User::query()->lockForUpdate()->find($userId);
            if (! $user) {
                return null;
            }

            $newBalance = round((float) ($user->wallet_balance ?? 0) + $amount, 3);
            $user->wallet_balance = $newBalance;
            $user->save();

            return WalletTransaction::query()->create([
                'user_id' => $user->id,
                'transaction_id' => (string) Str::uuid(),
                'credit' => round($amount, 3),
                'debit' => 0.0,
                'admin_bonus' => 0.0,
                'balance' => $newBalance,
                'transaction_type' => $type,
                'reference' => $reference,
            ]);
        });
    }

    private function creditLoyaltyPoints(Order $order): void
    {
        if ((int) BusinessSetting::getValue('loyalty_point_status', 0) !== 1) {
            return;
        }

        $rate = (float) BusinessSetting::getValue('loyalty_point_item_purchase_point', 0);
        if ($rate <= 0) {
            return;
        }

        $points = round(((float) $order->order_amount * $rate) / 100, 3);
        if ($points <= 0) {
            return;
        }

        $user = User::query()->lockForUpdate()->find($order->user_id);
        if (! $user) {
            return;
        }

        $newPoints = round((float) ($user->loyalty_point ?? 0) + $points, 3);
        $user->loyalty_point = $newPoints;
        $user->save();

        LoyaltyPointTransaction::query()->create([
            'user_id' => $user->id,
            'transaction_id' => (string) Str::uuid(),
            'credit' => $points,
            'debit' => 0.0,
            'balance' => $newPoints,
            'reference' => (string) $order->id,
            'transaction_type' => 'order_place',
        ]);
    }

    /**
     * @return array{store: float, admin: float}
     */
    private function bookDiscountExpense(Order $order, float $amount, string $type, float $commissionPct, bool $subscription): array
    {
        if ($subscription) {
            $this->bookExpense($type, $amount, 'vendor', $order->id, $order->store_id);

            return ['store' => $amount, 'admin' => 0.0];
        }

        $adminShare = $commissionPct > 0 ? ($amount / 100) * $commissionPct : 0.0;
        $storeShare = $amount - $adminShare;

        $this->bookExpense($type, $storeShare, 'vendor', $order->id, $order->store_id);
        $this->bookExpense($type, $adminShare, 'admin', $order->id);

        return ['store' => $storeShare, 'admin' => $adminShare];
    }

    private function bookExpense(
        string $type,
        float $amount,
        string $createdBy,
        ?int $orderId = null,
        ?int $storeId = null,
        ?int $deliveryManId = null,
        ?int $userId = null,
    ): void {
        if ($amount <= 0) {
            return;
        }

        Expense::query()->create([
            'type' => $type,
            'amount' => round($amount, 3),
            'order_id' => $orderId,
            'created_by' => $createdBy,
            'store_id' => $storeId,
            'delivery_man_id' => $deliveryManId,
            'user_id' => $userId,
        ]);
    }

    private function activeSubscription(?Store $store): ?StoreSubscription
    {
        if (! $store) {
            return null;
        }

        return StoreSubscription::query()
            ->where('store_id', $store->id)
            ->where('status', 1)
            ->latest('id')
            ->first();
    }

    private function isStoreSelfDelivery(?Store $store, ?StoreSubscription $sub): bool
    {
        if (! $store) {
            return false;
        }

        if ($store->store_business_model === 'subscription' && $sub) {
            return (bool) ($sub->self_delivery && $store->self_delivery_system);
        }

        return (bool) $store->self_delivery_system;
    }

    public function adminWallet(): AdminWallet
    {
        $adminId = (int) (Admin::query()->where('role_id', 1)->orderBy('id')->value('id') ?? 1);

        return AdminWallet::query()->firstOrCreate(
            ['admin_id' => $adminId],
            [
                'total_commission_earning' => 0.0,
                'digital_received' => 0.0,
                'manual_received' => 0.0,
                'delivery_charge' => 0.0,
            ]
        );
    }

    public function storeWallet(int $vendorId): StoreWallet
    {
        return StoreWallet::query()->firstOrCreate(
            ['vendor_id' => $vendorId],
            [
                'total_earning' => 0.0,
                'total_withdrawn' => 0.0,
                'pending_withdraw' => 0.0,
                'collected_cash' => 0.0,
            ]
        );
    }

    public function deliveryManWallet(int $deliveryManId): DeliveryManWallet
    {
        return DeliveryManWallet::query()->firstOrCreate(
            ['delivery_man_id' => $deliveryManId],
            [
                'collected_cash' => 0.0,
                'total_earning' => 0.0,
                'total_withdrawn' => 0.0,
                'pending_withdraw' => 0.0,
            ]
        );
    }
}
