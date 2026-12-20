<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\DataSetting;
use App\Models\Module;
use App\Models\ProCustomerBenefitSetting;
use App\Models\ProCustomerFaq;
use App\Models\ProCustomerSubscription;
use App\Models\ProCustomerSubscriptionPlan;
use App\Models\ProCustomerTransaction;
use App\Models\User;
use App\Services\Payment\ProCustomerSubscriptionService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;
use RuntimeException;

class ProCustomerController extends Controller
{
    public function __construct(private readonly ProCustomerSubscriptionService $subscriptionService)
    {
    }

    public function plans(): Response
    {
        return Inertia::render('ProCustomer/Plans', [
            'plans' => ProCustomerSubscriptionPlan::query()->orderByDesc('id')->get(),
            'featureEnabled' => $this->subscriptionService->isFeatureEnabled(),
        ]);
    }

    public function planStore(Request $request): RedirectResponse|JsonResponse
    {
        $data = $request->validate([
            'plan_name' => ['required', 'string', 'max:191'],
            'plan_type' => ['required', 'in:free_trial,paid'],
            'price' => ['required', 'numeric', 'min:0'],
            'duration' => ['required', 'integer', 'min:1'],
            'status' => ['nullable', 'boolean'],
        ]);

        $plan = ProCustomerSubscriptionPlan::query()->create([
            'plan_name' => $data['plan_name'],
            'plan_type' => $data['plan_type'],
            'price' => $data['plan_type'] === 'free_trial' ? 0.0 : (float) $data['price'],
            'duration' => (int) $data['duration'],
            'status' => array_key_exists('status', $data) ? (bool) $data['status'] : true,
        ]);

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'message' => 'ProCustomer plan created.',
                'plan' => $plan,
            ], 201);
        }

        return back()->with('success', 'ProCustomer plan created.');
    }

    public function planUpdate(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $plan = ProCustomerSubscriptionPlan::query()->findOrFail($id);

        $data = $request->validate([
            'plan_name' => ['required', 'string', 'max:191'],
            'plan_type' => ['required', 'in:free_trial,paid'],
            'price' => ['required', 'numeric', 'min:0'],
            'duration' => ['required', 'integer', 'min:1'],
            'status' => ['nullable', 'boolean'],
        ]);

        $plan->update([
            'plan_name' => $data['plan_name'],
            'plan_type' => $data['plan_type'],
            'price' => $data['plan_type'] === 'free_trial' ? 0.0 : (float) $data['price'],
            'duration' => (int) $data['duration'],
            'status' => array_key_exists('status', $data) ? (bool) $data['status'] : $plan->status,
        ]);

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'message' => 'ProCustomer plan updated.',
                'plan' => $plan->fresh(),
            ]);
        }

        return back()->with('success', 'ProCustomer plan updated.');
    }

    public function planStatus(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $plan = ProCustomerSubscriptionPlan::query()->findOrFail($id);
        $data = $request->validate([
            'status' => ['nullable', 'boolean'],
        ]);

        $plan->status = array_key_exists('status', $data) ? (bool) $data['status'] : ! $plan->status;
        $plan->save();

        if ($this->wantsRawJson($request)) {
            return response()->json(['ok' => true, 'status' => (bool) $plan->status]);
        }

        return back()->with('success', 'ProCustomer plan status updated.');
    }

    public function planDestroy(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $plan = ProCustomerSubscriptionPlan::query()->findOrFail($id);
        $plan->delete();

        if ($this->wantsRawJson($request)) {
            return response()->json(['message' => 'ProCustomer plan deleted.']);
        }

        return back()->with('success', 'ProCustomer plan deleted.');
    }

    public function subscribers(Request $request): Response
    {
        $search = trim((string) $request->query('search', ''));
        $tab = $request->query('tab', 'all');
        $planId = $request->query('plan_id');
        $status = $request->query('subscription_status');

        $subscriptions = ProCustomerSubscription::query()
            ->when($tab === 'active', fn ($q) => $q->where('status', 'active'))
            ->when($tab === 'expired', fn ($q) => $q->whereIn('status', ['expired', 'canceled']))
            ->when($status, fn ($q) => $q->where('status', $status))
            ->when($planId, fn ($q) => $q->where('plan_id', (int) $planId))
            ->when($search !== '', function ($q) use ($search) {
                $userIds = User::query()
                    ->where('f_name', 'like', "%{$search}%")
                    ->orWhere('l_name', 'like', "%{$search}%")
                    ->orWhere('phone', 'like', "%{$search}%")
                    ->orWhere('email', 'like', "%{$search}%")
                    ->pluck('id');

                $q->where(function ($sub) use ($search, $userIds) {
                    $sub->where('plan_name', 'like', "%{$search}%")
                        ->orWhereIn('user_id', $userIds);
                });
            })
            ->orderByDesc('id')
            ->paginate(20)
            ->withQueryString();

        $userIds = $subscriptions->getCollection()->pluck('user_id')->unique()->filter()->all();
        $planIds = $subscriptions->getCollection()->pluck('plan_id')->unique()->filter()->all();
        $users = User::query()->whereIn('id', $userIds)->get(['id', 'f_name', 'l_name', 'phone', 'email', 'wallet_balance'])->keyBy('id');
        $plansMap = ProCustomerSubscriptionPlan::query()->whereIn('id', $planIds)->get()->keyBy('id');

        $subscriptions->through(function (ProCustomerSubscription $sub) use ($users, $plansMap) {
            $sub->setAttribute('user', $users->get($sub->user_id));
            $sub->setAttribute('plan', $plansMap->get($sub->plan_id));

            return $sub;
        });

        return Inertia::render('ProCustomer/Subscribers', [
            'stats' => $this->subscriptionService->stats(),
            'subscriptions' => $subscriptions,
            'plans' => ProCustomerSubscriptionPlan::query()->orderBy('id')->get(),
            'customers' => User::query()->where('status', 1)->orderByDesc('id')->limit(100)->get(['id', 'f_name', 'l_name', 'phone', 'wallet_balance']),
            'filters' => [
                'search' => $search,
                'tab' => $tab,
                'plan_id' => $planId,
                'subscription_status' => $status,
            ],
        ]);
    }

    public function subscriberAction(Request $request): RedirectResponse|JsonResponse
    {
        $data = $request->validate([
            'action' => ['required', 'in:start,renew,shift,cancel'],
            'user_id' => ['required_if:action,start', 'nullable', 'integer', 'exists:users,id'],
            'subscription_id' => ['required_if:action,renew,shift,cancel', 'nullable', 'integer', 'exists:pro_customer_subscriptions,id'],
            'plan_id' => ['required_if:action,start,renew,shift', 'nullable', 'integer', 'exists:pro_customer_subscription_plans,id'],
            'payment_method' => ['nullable', 'in:wallet,manual,free_trial'],
        ]);

        $action = $data['action'];

        if ($action === 'cancel') {
            $subscription = ProCustomerSubscription::query()->findOrFail((int) $data['subscription_id']);
            $updated = $this->subscriptionService->cancel($subscription);

            if ($this->wantsRawJson($request)) {
                return response()->json([
                    'ok' => true,
                    'message' => 'ProCustomer subscription canceled.',
                    'subscription' => $updated,
                ]);
            }

            return back()->with('success', 'ProCustomer subscription canceled.');
        }

        $plan = ProCustomerSubscriptionPlan::query()->findOrFail((int) $data['plan_id']);
        $targetSubscription = ! empty($data['subscription_id'])
            ? ProCustomerSubscription::query()->findOrFail((int) $data['subscription_id'])
            : null;
        $user = $targetSubscription
            ? User::query()->findOrFail($targetSubscription->user_id)
            : User::query()->findOrFail((int) $data['user_id']);

        $paymentMethod = $plan->plan_type === 'free_trial'
            ? 'free_trial'
            : ($data['payment_method'] ?? 'manual');

        try {
            $subscription = $this->subscriptionService->applyPlan(
                user: $user,
                plan: $plan,
                mode: $action,
                paymentMethod: $paymentMethod,
                targetSubscription: $targetSubscription,
            );
        } catch (RuntimeException $e) {
            $message = match ($e->getMessage()) {
                'pro_customer_disabled' => 'ProCustomer membership is currently disabled.',
                'free_trial_already_used' => 'Customer has already used a free trial.',
                'insufficient_wallet_balance' => 'Customer wallet balance is insufficient for this plan.',
                'shift_requires_different_plan' => 'Shift requires a different plan.',
                default => $e->getMessage(),
            };

            if ($this->wantsRawJson($request)) {
                return response()->json(['message' => $message, 'code' => $e->getMessage()], 422);
            }

            return back()->with('error', $message);
        }

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'ok' => true,
                'message' => "ProCustomer subscription {$action} completed.",
                'subscription' => $subscription,
            ]);
        }

        return back()->with('success', "ProCustomer subscription {$action} completed.");
    }

    public function benefits(): Response
    {
        $flags = DataSetting::query()
            ->where('type', 'pro_customer_benefits')
            ->pluck('value', 'key')
            ->toArray();

        $settings = ProCustomerBenefitSetting::query()->get();
        $modules = Module::query()->where('status', 1)->orderBy('id')->get(['id', 'module_name', 'module_type']);

        return Inertia::render('ProCustomer/Benefits', [
            'flags' => $flags,
            'benefitSettings' => $settings,
            'modules' => $modules,
        ]);
    }

    public function benefitsUpdate(Request $request): RedirectResponse|JsonResponse
    {
        $data = $request->validate([
            'discount_status' => ['nullable', 'boolean'],
            'delivery_fee_status' => ['nullable', 'boolean'],
            'coupon_status' => ['nullable', 'boolean'],
            'discount_setup_mode' => ['nullable', 'in:central,individual'],
            'benefits' => ['nullable', 'array'],
            'benefits.*.benefit_type' => ['required_with:benefits', 'in:discount,delivery_fee,coupon'],
            'benefits.*.module_type' => ['nullable', 'string', 'max:50'],
            'benefits.*.settings' => ['required_with:benefits', 'array'],
        ]);

        foreach (['discount_status', 'delivery_fee_status', 'coupon_status'] as $flag) {
            if (array_key_exists($flag, $data)) {
                DataSetting::setValue($flag, (bool) $data[$flag] ? '1' : '0', 'pro_customer_benefits');
            }
        }

        if (array_key_exists('discount_setup_mode', $data) && $data['discount_setup_mode']) {
            DataSetting::setValue('discount_setup_mode', $data['discount_setup_mode'], 'pro_customer_benefits');
        }

        foreach ($data['benefits'] ?? [] as $row) {
            ProCustomerBenefitSetting::query()->updateOrCreate(
                [
                    'benefit_type' => $row['benefit_type'],
                    'module_type' => $row['module_type'] ?? null,
                ],
                [
                    'settings' => $row['settings'],
                ]
            );
        }

        if ($this->wantsRawJson($request)) {
            return response()->json(['message' => 'ProCustomer benefits updated.']);
        }

        return back()->with('success', 'ProCustomer benefits updated.');
    }

    public function transactions(Request $request): Response
    {
        $search = trim((string) $request->query('search', ''));
        $planId = $request->query('plan_id');
        $planType = $request->query('plan_type');
        $paymentStatus = $request->query('payment_status');
        $from = $request->query('from');
        $to = $request->query('to');

        $transactions = ProCustomerTransaction::query()
            ->when($planId, fn ($q) => $q->where('plan_id', (int) $planId))
            ->when($planType, fn ($q) => $q->where('plan_type', $planType))
            ->when($paymentStatus, fn ($q) => $q->where('payment_status', $paymentStatus))
            ->when($from, fn ($q) => $q->whereDate('created_at', '>=', $from))
            ->when($to, fn ($q) => $q->whereDate('created_at', '<=', $to))
            ->when($search !== '', function ($q) use ($search) {
                $userIds = User::query()
                    ->where('f_name', 'like', "%{$search}%")
                    ->orWhere('l_name', 'like', "%{$search}%")
                    ->orWhere('phone', 'like', "%{$search}%")
                    ->pluck('id');

                $q->where(function ($sub) use ($search, $userIds) {
                    $sub->where('transaction_reference', 'like', "%{$search}%")
                        ->orWhere('plan_name', 'like', "%{$search}%")
                        ->orWhereIn('user_id', $userIds);
                });
            })
            ->orderByDesc('id')
            ->paginate(20)
            ->withQueryString();

        $userIds = $transactions->getCollection()->pluck('user_id')->unique()->filter()->all();
        $users = User::query()->whereIn('id', $userIds)->get(['id', 'f_name', 'l_name', 'phone', 'email'])->keyBy('id');
        $transactions->through(function (ProCustomerTransaction $txn) use ($users) {
            $txn->setAttribute('user', $users->get($txn->user_id));

            return $txn;
        });

        return Inertia::render('ProCustomer/Transactions', [
            'transactions' => $transactions,
            'plans' => ProCustomerSubscriptionPlan::query()->orderBy('id')->get(['id', 'plan_name']),
            'filters' => [
                'search' => $search,
                'plan_id' => $planId,
                'plan_type' => $planType,
                'payment_status' => $paymentStatus,
                'from' => $from,
                'to' => $to,
            ],
        ]);
    }

    public function additionalSetup(Request $request): Response
    {
        $search = trim((string) $request->query('search', ''));

        $faqs = ProCustomerFaq::query()
            ->when($search !== '', fn ($q) => $q->where('question', 'like', "%{$search}%"))
            ->orderBy('priority')
            ->orderByDesc('id')
            ->get();

        $terms = [
            'title' => DataSetting::getValue('pro_customer_terms_title', 'pro_customer_terms', ''),
            'description' => DataSetting::getValue('pro_customer_terms_description', 'pro_customer_terms', ''),
        ];

        return Inertia::render('ProCustomer/AdditionalSetup', [
            'faqs' => $faqs,
            'terms' => $terms,
            'filters' => ['search' => $search],
        ]);
    }

    public function faqStore(Request $request): RedirectResponse|JsonResponse
    {
        $data = $request->validate([
            'question' => ['required', 'string', 'max:150'],
            'answer' => ['required', 'string'],
            'priority' => ['nullable', 'integer', 'min:0'],
            'status' => ['nullable', 'boolean'],
        ]);

        $faq = ProCustomerFaq::query()->create([
            'question' => $data['question'],
            'answer' => $data['answer'],
            'priority' => (int) ($data['priority'] ?? 0),
            'status' => array_key_exists('status', $data) ? (bool) $data['status'] : true,
        ]);

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'message' => 'ProCustomer FAQ created.',
                'faq' => $faq,
            ], 201);
        }

        return back()->with('success', 'ProCustomer FAQ created.');
    }

    public function faqDestroy(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $faq = ProCustomerFaq::query()->findOrFail($id);
        $faq->delete();

        if ($this->wantsRawJson($request)) {
            return response()->json(['message' => 'ProCustomer FAQ deleted.']);
        }

        return back()->with('success', 'ProCustomer FAQ deleted.');
    }

    public function termsUpdate(Request $request): RedirectResponse|JsonResponse
    {
        $data = $request->validate([
            'title' => ['required', 'string', 'max:191'],
            'description' => ['required', 'string'],
        ]);

        DataSetting::setValue('pro_customer_terms_title', $data['title'], 'pro_customer_terms');
        DataSetting::setValue('pro_customer_terms_description', $data['description'], 'pro_customer_terms');

        if ($this->wantsRawJson($request)) {
            return response()->json(['message' => 'ProCustomer terms updated.']);
        }

        return back()->with('success', 'ProCustomer terms updated.');
    }

    private function wantsRawJson(Request $request): bool
    {
        return $request->expectsJson() && ! $request->header('X-Inertia');
    }
}
