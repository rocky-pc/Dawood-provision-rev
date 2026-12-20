<?php

namespace App\Services\Payment;

use App\Models\BusinessSetting;
use App\Models\Expense;
use App\Models\User;
use App\Models\WalletBonus;
use App\Models\WalletTransaction;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class CustomerWalletService
{
    public function isWalletEnabled(): bool
    {
        return (int) BusinessSetting::getValue('wallet_status', 0) === 1;
    }

    /**
     * Credit customer wallet by admin, applying the highest eligible active bonus (percentage capped
     * at maximum_bonus_amount vs flat amount where amount >= minimum_add_amount), and logging both
     * WalletTransaction rows (add_fund_by_admin + add_fund bonus if > 0) and Expense (add_fund_bonus).
     */
    public function addFund(User $user, float $amount, string $reference = ''): WalletTransaction|false
    {
        if (! $this->isWalletEnabled() || $amount <= 0) {
            return false;
        }

        $bonus = $this->findWalletBonus($amount);

        return DB::transaction(function () use ($user, $amount, $reference, $bonus) {
            $lockedUser = User::query()->lockForUpdate()->findOrFail($user->id);
            $currentBalance = (float) ($lockedUser->wallet_balance ?? 0);
            $balanceAfterMain = round($currentBalance + $amount, 3);

            $mainTransaction = WalletTransaction::query()->create([
                'user_id' => $lockedUser->id,
                'transaction_id' => (string) Str::uuid(),
                'credit' => $amount,
                'debit' => 0.0,
                'admin_bonus' => 0.0,
                'balance' => $balanceAfterMain,
                'transaction_type' => 'add_fund_by_admin',
                'reference' => $reference !== '' ? $reference : null,
            ]);

            $finalBalance = $balanceAfterMain;

            if ($bonus > 0) {
                $finalBalance = round($balanceAfterMain + $bonus, 3);

                WalletTransaction::query()->create([
                    'user_id' => $lockedUser->id,
                    'transaction_id' => (string) Str::uuid(),
                    'credit' => 0.0,
                    'debit' => 0.0,
                    'admin_bonus' => $bonus,
                    'balance' => $finalBalance,
                    'transaction_type' => 'add_fund',
                    'reference' => $reference !== '' ? $reference : 'add_fund_bonus',
                ]);

                Expense::query()->create([
                    'type' => 'add_fund_bonus',
                    'amount' => $bonus,
                    'description' => 'Customer wallet add fund bonus',
                    'created_by' => 'admin',
                    'user_id' => $lockedUser->id,
                ]);
            }

            $lockedUser->wallet_balance = $finalBalance;
            $lockedUser->save();

            $user->wallet_balance = $finalBalance;

            return $mainTransaction;
        });
    }

    public function findWalletBonus(float $addAmount): float
    {
        $today = now()->toDateString();

        $eligible = WalletBonus::query()
            ->where('status', true)
            ->where('minimum_add_amount', '<=', $addAmount)
            ->where(function ($q) use ($today) {
                $q->whereNull('start_date')->orWhereDate('start_date', '<=', $today);
            })
            ->where(function ($q) use ($today) {
                $q->whereNull('end_date')->orWhereDate('end_date', '>=', $today);
            })
            ->get();

        $bestPercent = 0.0;
        $bestFlat = 0.0;

        foreach ($eligible as $bonus) {
            if ($bonus->bonus_type === 'percentage') {
                $computed = ($addAmount * (float) $bonus->bonus_amount) / 100;
                if ((float) $bonus->maximum_bonus_amount > 0) {
                    $computed = min($computed, (float) $bonus->maximum_bonus_amount);
                }
                if ($computed > $bestPercent) {
                    $bestPercent = $computed;
                }
            } elseif ($bonus->bonus_type === 'amount') {
                $flat = (float) $bonus->bonus_amount;
                if ($flat > $bestFlat) {
                    $bestFlat = $flat;
                }
            }
        }

        return round((float) max($bestPercent, $bestFlat), 3);
    }
}
