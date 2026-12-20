<?php

namespace App\Services\Payment;

use App\Models\BusinessSetting;
use App\Models\ProCustomerSubscription;
use App\Models\ProCustomerSubscriptionPlan;
use App\Models\ProCustomerTransaction;
use App\Models\User;
use App\Models\WalletTransaction;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use RuntimeException;

class ProCustomerSubscriptionService
{
    public function isFeatureEnabled(): bool
    {
        return (int) BusinessSetting::getValue('pro_member_status', 0) === 1;
    }

    public function hasUsedFreeTrial(int $userId): bool
    {
        return ProCustomerTransaction::query()
            ->where('user_id', $userId)
            ->where('plan_type', 'free_trial')
            ->where('payment_status', 'success')
            ->exists();
    }

    public function applyPlan(
        User $user,
        ProCustomerSubscriptionPlan $plan,
        string $mode = 'start',
        string $paymentMethod = 'manual',
        ?ProCustomerSubscription $targetSubscription = null,
    ): ProCustomerSubscription {
        if (! $this->isFeatureEnabled()) {
            throw new RuntimeException('pro_customer_disabled');
        }

        $isFreeTrial = $plan->plan_type === 'free_trial';
        $duration = max(1, (int) $plan->duration);
        $price = $isFreeTrial ? 0.0 : (float) $plan->price;

        if ($isFreeTrial && $this->hasUsedFreeTrial($user->id)) {
            throw new RuntimeException('free_trial_already_used');
        }

        if ($mode === 'shift' && $targetSubscription && (int) $targetSubscription->plan_id === (int) $plan->id) {
            throw new RuntimeException('shift_requires_different_plan');
        }

        if (! $isFreeTrial && $paymentMethod === 'wallet' && (float) $user->wallet_balance < $price) {
            throw new RuntimeException('insufficient_wallet_balance');
        }

        return DB::transaction(function () use ($user, $plan, $mode, $paymentMethod, $targetSubscription, $isFreeTrial, $duration, $price) {
            $lockedUser = User::query()->lockForUpdate()->findOrFail($user->id);

            $subscription = $targetSubscription
                ?? ProCustomerSubscription::query()->where('user_id', $lockedUser->id)->latest('id')->first()
                ?? new ProCustomerSubscription(['user_id' => $lockedUser->id]);

            $now = Carbon::now();
            $extending = $mode === 'renew'
                && $subscription->exists
                && $subscription->status !== 'canceled'
                && $subscription->end_at
                && $subscription->end_at->copy()->startOfDay()->gte($now->copy()->startOfDay());

            if ($extending) {
                $startAt = $subscription->start_at ?? $now;
                $endAt = $subscription->end_at->copy()->addDays($duration);
            } else {
                $startAt = $now;
                $endAt = $now->copy()->addDays($duration);
            }

            $subscription->fill([
                'user_id' => $lockedUser->id,
                'plan_id' => $plan->id,
                'plan_name' => $plan->plan_name,
                'plan_type' => $plan->plan_type,
                'plan_price' => $price,
                'start_at' => $startAt,
                'end_at' => $endAt,
                'status' => 'active',
            ]);

            if (! $subscription->exists) {
                $subscription->auto_renew = false;
            }
            $subscription->save();

            $effectiveMethod = $isFreeTrial ? 'free_trial' : $paymentMethod;
            $txnReference = (string) Str::uuid();

            $transaction = ProCustomerTransaction::query()->create([
                'user_id' => $lockedUser->id,
                'subscription_id' => $subscription->id,
                'plan_id' => $plan->id,
                'transaction_reference' => $txnReference,
                'plan_name' => $plan->plan_name,
                'plan_type' => $plan->plan_type,
                'plan_price' => $price,
                'amount' => $price,
                'payment_method' => $effectiveMethod,
                'payment_status' => 'success',
                'start_at' => $startAt,
                'end_at' => $endAt,
                'order_count' => 0,
                'paid_at' => $now,
            ]);

            if (! $isFreeTrial && $effectiveMethod === 'wallet' && $price > 0) {
                $newBalance = round((float) $lockedUser->wallet_balance - $price, 3);

                WalletTransaction::query()->create([
                    'user_id' => $lockedUser->id,
                    'transaction_id' => $txnReference,
                    'credit' => 0.0,
                    'debit' => $price,
                    'admin_bonus' => 0.0,
                    'balance' => $newBalance,
                    'transaction_type' => 'pro_subscription',
                    'reference' => 'pro_subscription_' . $transaction->id,
                ]);

                $lockedUser->wallet_balance = $newBalance;
            }

            $lockedUser->pro_status = true;
            $lockedUser->save();

            return $subscription->fresh();
        });
    }

    public function cancel(ProCustomerSubscription $subscription): ProCustomerSubscription
    {
        return DB::transaction(function () use ($subscription) {
            $subscription->forceFill([
                'status' => 'canceled',
                'auto_renew' => false,
            ])->save();

            $hasAnotherActive = ProCustomerSubscription::query()
                ->where('user_id', $subscription->user_id)
                ->where('id', '!=', $subscription->id)
                ->where('status', 'active')
                ->where('end_at', '>=', now())
                ->exists();

            if (! $hasAnotherActive) {
                User::query()->whereKey($subscription->user_id)->update(['pro_status' => false]);
            }

            return $subscription->fresh();
        });
    }

    public function stats(): array
    {
        $now = now();
        $twoMonthsAgo = $now->copy()->subMonths(2)->startOfDay();
        $thirtyDaysAgo = $now->copy()->subDays(30)->startOfDay();

        $total = ProCustomerSubscription::query()->count();
        $active = ProCustomerSubscription::query()
            ->where('status', 'active')
            ->where('end_at', '>=', $now)
            ->count();
        $inactive = $total - $active;
        $new = ProCustomerSubscription::query()
            ->where('created_at', '>=', $twoMonthsAgo)
            ->where('status', 'active')
            ->where('end_at', '>=', $now)
            ->count();

        $totalEarned = (float) ProCustomerTransaction::query()
            ->where('payment_status', 'success')
            ->where('plan_type', 'paid')
            ->sum('amount');

        $earnedLast30 = (float) ProCustomerTransaction::query()
            ->where('payment_status', 'success')
            ->where('plan_type', 'paid')
            ->where('paid_at', '>=', $thirtyDaysAgo)
            ->sum('amount');

        return [
            'total' => $total,
            'active' => $active,
            'inactive' => $inactive,
            'new' => $new,
            'total_earned' => $totalEarned,
            'earned_last_30' => $earnedLast30,
        ];
    }
}
