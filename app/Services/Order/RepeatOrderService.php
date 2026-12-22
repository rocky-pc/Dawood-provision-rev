<?php

namespace App\Services\Order;

use App\Models\BusinessSetting;
use App\Models\Order;
use Carbon\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

class RepeatOrderService
{
    private const COMPLETED = ['delivered', 'refund_requested', 'refunded', 'refund_request_canceled'];

    private const CANCELED = ['canceled', 'failed'];

    public const ADMIN_CANCELABLE = ['pending', 'confirmed', 'accepted', 'processing', 'handover', 'picked_up'];

    private const LOCK_FINISHED = ['delivered', 'canceled', 'failed', 'refunded'];

    public function __construct(private readonly AdminOrderStatusService $statusService)
    {
    }

    public function findRepeat(int|string $id): ?Order
    {
        $order = Order::query()->find($id);

        return $order && $order->repeat_type ? $order : null;
    }

    public function rootId(Order $order): int
    {
        return (int) ($order->parent_order_id ?? $order->id);
    }

    public function series(int $rootId, array $with = []): Collection
    {
        return Order::withoutGlobalScopes()
            ->where('parent_order_id', $rootId)
            ->with($with)
            ->orderBy('schedule_at')
            ->orderBy('id')
            ->get();
    }

    public function group(Order $order): string
    {
        return match (true) {
            in_array($order->order_status, self::COMPLETED, true) => 'completed',
            in_array($order->order_status, self::CANCELED, true) => 'canceled',
            $order->order_status === 'pending' => 'upcoming',
            default => 'ongoing',
        };
    }

    public function summary(Collection $series): array
    {
        $precision = max(0, (int) BusinessSetting::getValue('digit_after_decimal_point', 2));
        $groups = $series->groupBy(fn (Order $order) => $this->group($order));
        $open = $series->reject(fn (Order $order) => in_array($this->group($order), ['completed', 'canceled'], true));

        return [
            'status' => match (true) {
                $open->isEmpty() => $groups->has('completed') ? 'completed' : 'canceled',
                $groups->has('ongoing') || $groups->has('completed') || $groups->has('canceled') => 'ongoing',
                default => 'pending',
            },
            'total_orders' => $series->count(),
            'completed' => $groups->get('completed', collect())->count(),
            'canceled' => $groups->get('canceled', collect())->count(),
            'first_date' => $series->first()?->schedule_at?->toDateTimeString(),
            'last_date' => $series->last()?->schedule_at?->toDateTimeString(),
            'total_amount' => round(
                (float) $series->reject(fn (Order $order) => in_array($order->order_status, self::CANCELED, true))->sum('order_amount'),
                $precision
            ),
        ];
    }

    public function viewData(Order $order): array
    {
        $rootId = $this->rootId($order);
        $series = $this->series($rootId, ['delivery_man:id,f_name,l_name,phone', 'details.item']);

        $parent = Order::withoutGlobalScopes()
            ->with(['customer:id,f_name,l_name,phone,email', 'store:id,name,phone', 'details.item'])
            ->find($rootId);

        $root = $series->first() ?? $parent;
        $parentStatus = $parent?->order_status ?? 'pending';
        $summary = $this->summary($series);

        $locked = [];
        $cancelLocked = [];
        $rescheduleBounds = [];
        $openBefore = [];

        foreach ($series as $delivery) {
            $locked[$delivery->id] = ($parentStatus === 'pending' || $openBefore !== []) && $delivery->delivered === null;

            if (! in_array($this->group($delivery), ['completed', 'canceled'], true) && $delivery->delivered === null) {
                $openBefore[] = $delivery->id;
            }

            $openEarlier = $series->contains(fn (Order $other) => $other->schedule_at < $delivery->schedule_at
                && ! in_array($other->order_status, self::LOCK_FINISHED, true)
                && $other->delivered === null);

            $cancelLocked[$delivery->id] = Order::repeatLockApplies(
                (string) $delivery->order_status,
                'canceled',
                $parentStatus === 'pending',
                $openEarlier
            );

            if ($delivery->order_status === 'pending' && $delivery->schedule_at) {
                [$previous, $next] = $this->rescheduleWindow($series, $delivery);
                $earliest = now()->addMinute()->startOfMinute();
                $after = $previous?->copy()->addMinute()->startOfMinute();
                $min = $after && $after->gt($earliest) ? $after : $earliest;
                $max = $next?->copy()->subMinute()->startOfMinute();

                if (! $max || $min->lte($max)) {
                    $rescheduleBounds[$delivery->id] = [
                        'min' => $min->format('Y-m-d\TH:i'),
                        'max' => $max?->format('Y-m-d\TH:i'),
                    ];
                }
            }
        }

        return [
            'root' => $parent ?? $root,
            'rootId' => $rootId,
            'parentStatus' => $parentStatus,
            'summary' => $summary,
            'series' => $series->values(),
            'locked' => $locked,
            'cancelLocked' => $cancelLocked,
            'rescheduleBounds' => $rescheduleBounds,
        ];
    }

    /**
     * @return array{0: ?Carbon, 1: ?Carbon}
     */
    public function rescheduleWindow(Collection $series, Order $child): array
    {
        $live = $series->reject(fn (Order $o) => $o->id !== $child->id && in_array($o->order_status, self::CANCELED, true))->values();
        $position = $live->search(fn (Order $o) => $o->id === $child->id);

        if ($position === false) {
            return [null, null];
        }

        $previous = $position > 0 ? $live->get($position - 1) : null;
        $next = $live->get($position + 1);

        return [
            $previous?->schedule_at ? Carbon::parse($previous->schedule_at) : null,
            $next?->schedule_at ? Carbon::parse($next->schedule_at) : null,
        ];
    }

    /**
     * @return array{ok: bool, status: int, message: string, order?: Order}
     */
    public function reschedule(Order $child, Carbon $at, string $by = 'admin'): array
    {
        if (! $child->parent_order_id) {
            return ['ok' => false, 'status' => 422, 'message' => 'Select an individual scheduled delivery in the series to reschedule.'];
        }

        return DB::transaction(function () use ($child, $at): array {
            $parent = Order::withoutGlobalScopes()->lockForUpdate()->find($child->parent_order_id);
            $order = Order::withoutGlobalScopes()->lockForUpdate()->find($child->id);

            if (! $parent || ! $order) {
                return ['ok' => false, 'status' => 404, 'message' => 'Repeat order not found.'];
            }

            if ($parent->order_status === 'pending') {
                return ['ok' => false, 'status' => 422, 'message' => 'Confirm the repeat order series before rescheduling deliveries.'];
            }

            if ($order->order_status !== 'pending') {
                return ['ok' => false, 'status' => 422, 'message' => 'Only an upcoming pending delivery can be rescheduled.'];
            }

            if ($order->delivery_man_id) {
                return ['ok' => false, 'status' => 422, 'message' => 'Cannot reschedule once a deliveryman is assigned.'];
            }

            if ($at->lte(now())) {
                return ['ok' => false, 'status' => 422, 'message' => 'Rescheduled time must be in the future.'];
            }

            [$previous, $next] = $this->rescheduleWindow($this->series($parent->id), $order);
            if (($previous && $at->lte($previous)) || ($next && $at->gte($next))) {
                return ['ok' => false, 'status' => 422, 'message' => 'Pick a time strictly between the previous and next scheduled deliveries.'];
            }

            $order->schedule_at = $at->toDateTimeString();
            $order->save();

            if (! $previous) {
                $parent->schedule_at = $at->toDateTimeString();
                $parent->save();
            }

            return [
                'ok' => true,
                'status' => 200,
                'message' => 'Repeat delivery rescheduled.',
                'order' => $order->fresh(),
            ];
        });
    }

    /**
     * Cancel either a single repeat child (respecting repeatLockBlocks) or the entire series container.
     *
     * @return array{ok: bool, status: int, message: string, canceled_count?: int}
     */
    public function cancel(Order $order, ?string $reason = null, string $canceledBy = 'admin'): array
    {
        if ($order->parent_order_id !== null) {
            if ($order->repeatLockBlocks('canceled')) {
                return ['ok' => false, 'status' => 422, 'message' => 'Repeat order lock prevents canceling this delivery before earlier ones complete.'];
            }

            return $this->statusService->change($order, [
                'order_status' => 'canceled',
                'reason' => $reason,
                'canceled_by' => $canceledBy,
            ]);
        }

        $series = $this->series($order->id);
        if ($series->contains(fn (Order $child) => $this->group($child) === 'ongoing')) {
            return ['ok' => false, 'status' => 422, 'message' => 'Cannot cancel a repeat series while a delivery is ongoing.'];
        }

        $targets = $series->filter(fn (Order $child) => in_array($child->order_status, self::ADMIN_CANCELABLE, true));
        if ($targets->isEmpty() && $order->order_status === 'canceled') {
            return ['ok' => false, 'status' => 422, 'message' => 'Repeat series is already canceled.'];
        }

        return DB::transaction(function () use ($order, $targets, $reason, $canceledBy): array {
            $count = 0;
            foreach ($targets as $child) {
                $res = $this->statusService->change($child, [
                    'order_status' => 'canceled',
                    'reason' => $reason,
                    'canceled_by' => $canceledBy,
                ]);
                if ($res['ok']) {
                    $count++;
                }
            }

            $order->order_status = 'canceled';
            $order->canceled = now();
            $order->canceled_by = $canceledBy;
            $order->cancellation_reason = $reason;
            $order->save();

            return [
                'ok' => true,
                'status' => 200,
                'message' => 'Repeat order series canceled.',
                'canceled_count' => $count,
            ];
        });
    }
}
