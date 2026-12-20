<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Support\Facades\DB;

class Order extends Model
{
    use HasFactory;

    public const REPEAT_FINISHED_STATUSES = [
        'delivered',
        'canceled',
        'failed',
        'refunded',
        'refund_requested',
        'refund_request_canceled',
    ];

    public const REPEAT_DONE = [
        'delivered',
        'refund_requested',
        'refunded',
        'refund_request_canceled',
        'canceled',
        'failed',
    ];

    protected $table = 'orders';

    protected $fillable = [
        'user_id',
        'order_amount',
        'coupon_discount_amount',
        'coupon_discount_title',
        'payment_status',
        'order_status',
        'total_tax_amount',
        'payment_method',
        'transaction_reference',
        'delivery_address_id',
        'delivery_man_id',
        'coupon_code',
        'order_note',
        'order_type',
        'checked',
        'store_id',
        'delivery_charge',
        'delivery_type',
        'delivery_type_charge',
        'schedule_at',
        'callback',
        'otp',
        'pending',
        'accepted',
        'confirmed',
        'processing',
        'handover',
        'picked_up',
        'delivered',
        'canceled',
        'refund_requested',
        'refunded',
        'delivery_address',
        'scheduled',
        'store_discount_amount',
        'original_delivery_charge',
        'failed',
        'adjusment',
        'edited',
        'delivery_time',
        'zone_id',
        'module_id',
        'order_attachment',
        'parcel_category_id',
        'receiver_details',
        'charge_payer',
        'distance',
        'dm_tips',
        'free_delivery_by',
        'refund_request_canceled',
        'prescription_order',
        'tax_status',
        'dm_vehicle_id',
        'cancellation_reason',
        'canceled_by',
        'coupon_created_by',
        'discount_on_product_by',
        'processing_time',
        'unavailable_item_note',
        'cutlery',
        'delivery_instruction',
        'tax_percentage',
        'additional_charge',
        'order_proof',
        'partially_paid_amount',
        'is_guest',
        'is_hidden',
        'flash_admin_discount_amount',
        'flash_store_discount_amount',
        'cash_back_id',
        'extra_packaging_amount',
        'ref_bonus_amount',
        'tax_type',
        'bring_change_amount',
        'cancellation_note',
        'extra_discount_amount',
        'is_pos',
        'area_id',
        'zip_code_id',
        'delivery_duration',
        'eta_snapshot',
        'happy_hour_id',
        'bogo_discount_amount',
        'bundle_discount_amount',
        'weight_id',
        'dimension_id',
        'surge_amount',
        'is_self_delivery',
        'repeat_type',
        'parent_order_id',
        'display_id',
    ];

    protected function casts(): array
    {
        return [
            'user_id' => 'integer',
            'delivery_address_id' => 'integer',
            'delivery_man_id' => 'integer',
            'store_id' => 'integer',
            'zone_id' => 'integer',
            'module_id' => 'integer',
            'parcel_category_id' => 'integer',
            'dm_vehicle_id' => 'integer',
            'cash_back_id' => 'integer',
            'area_id' => 'integer',
            'zip_code_id' => 'integer',
            'happy_hour_id' => 'integer',
            'weight_id' => 'integer',
            'dimension_id' => 'integer',
            'parent_order_id' => 'integer',
            'order_amount' => 'float',
            'coupon_discount_amount' => 'float',
            'total_tax_amount' => 'float',
            'checked' => 'boolean',
            'delivery_charge' => 'float',
            'delivery_type_charge' => 'float',
            'schedule_at' => 'datetime',
            'pending' => 'datetime',
            'accepted' => 'datetime',
            'confirmed' => 'datetime',
            'processing' => 'datetime',
            'handover' => 'datetime',
            'picked_up' => 'datetime',
            'delivered' => 'datetime',
            'canceled' => 'datetime',
            'refund_requested' => 'datetime',
            'refunded' => 'datetime',
            'scheduled' => 'boolean',
            'store_discount_amount' => 'float',
            'original_delivery_charge' => 'float',
            'failed' => 'datetime',
            'adjusment' => 'float',
            'edited' => 'boolean',
            'distance' => 'float',
            'dm_tips' => 'float',
            'refund_request_canceled' => 'datetime',
            'prescription_order' => 'boolean',
            'cutlery' => 'boolean',
            'tax_percentage' => 'float',
            'additional_charge' => 'float',
            'partially_paid_amount' => 'float',
            'is_guest' => 'boolean',
            'is_hidden' => 'boolean',
            'flash_admin_discount_amount' => 'float',
            'flash_store_discount_amount' => 'float',
            'extra_packaging_amount' => 'float',
            'ref_bonus_amount' => 'float',
            'bring_change_amount' => 'integer',
            'extra_discount_amount' => 'float',
            'is_pos' => 'boolean',
            'delivery_duration' => 'integer',
            'eta_snapshot' => 'array',
            'bogo_discount_amount' => 'float',
            'bundle_discount_amount' => 'float',
            'surge_amount' => 'float',
            'is_self_delivery' => 'boolean',
        ];
    }

    public function store(): BelongsTo
    {
        return $this->belongsTo(Store::class, 'store_id');
    }

    public function customer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }

    public function delivery_man(): BelongsTo
    {
        return $this->belongsTo(DeliveryMan::class, 'delivery_man_id');
    }

    public function zone(): BelongsTo
    {
        return $this->belongsTo(Zone::class, 'zone_id');
    }

    public function module(): BelongsTo
    {
        return $this->belongsTo(Module::class, 'module_id');
    }

    public function area(): BelongsTo
    {
        return $this->belongsTo(Area::class, 'area_id');
    }

    public function zipCode(): BelongsTo
    {
        return $this->belongsTo(ZipCode::class, 'zip_code_id');
    }

    public function details(): HasMany
    {
        return $this->hasMany(OrderDetail::class, 'order_id');
    }

    public function transaction(): HasOne
    {
        return $this->hasOne(OrderTransaction::class, 'order_id');
    }

    public function refunds(): HasMany
    {
        return $this->hasMany(Refund::class, 'order_id');
    }

    public function refund(): HasOne
    {
        return $this->hasOne(Refund::class, 'order_id');
    }

    public function editLogs(): HasMany
    {
        return $this->hasMany(OrderEditLog::class, 'order_id')->latest();
    }

    public function offlinePayment(): HasOne
    {
        return $this->hasOne(OfflinePayments::class, 'order_id');
    }

    public function orderPayments(): HasMany
    {
        return $this->hasMany(OrderPayment::class, 'order_id');
    }

    public function parentOrder(): BelongsTo
    {
        return $this->belongsTo(self::class, 'parent_order_id');
    }

    public function childOrders(): HasMany
    {
        return $this->hasMany(self::class, 'parent_order_id');
    }

    public function coupon(): BelongsTo
    {
        return $this->belongsTo(Coupon::class, 'coupon_code', 'code');
    }

    public function deliveryHistory(): HasMany
    {
        return $this->hasMany(DeliveryHistory::class, 'order_id');
    }

    public function reviews(): HasMany
    {
        return $this->hasMany(Review::class, 'order_id');
    }

    public static function seriesCurrentSql(): string
    {
        $finished = "'" . implode("','", self::REPEAT_FINISHED_STATUSES) . "'";
        $driver = DB::connection()->getDriverName();

        $scheduleExpr = in_array($driver, ['mysql', 'mariadb'], true)
            ? "if(series.order_status in ({$finished}), 0, unix_timestamp(series.schedule_at))"
            : "CASE WHEN series.order_status in ({$finished}) THEN 0 ELSE CAST(strftime('%s', series.schedule_at) AS INTEGER) END";

        return "(orders.repeat_type is null or orders.id = (select series.id from orders series where series.parent_order_id = orders.parent_order_id
                order by series.order_status in ({$finished}), series.order_status in ('canceled', 'failed'), {$scheduleExpr}, series.schedule_at desc limit 1))";
    }

    public function scopeCurrentSeries(Builder $query): Builder
    {
        return $query->whereRaw(self::seriesCurrentSql());
    }

    public function scopeSeriesCurrent(Builder $query): Builder
    {
        return $this->scopeCurrentSeries($query);
    }

    public function scopeWithoutRepeatContainer(Builder $query): Builder
    {
        return $query->where(fn (Builder $orders) => $orders
            ->whereNull('orders.repeat_type')
            ->orWhereNotNull('orders.parent_order_id'));
    }

    public function repeatParentPending(): bool
    {
        return (bool) ($this->parent_order_id
            && static::withoutGlobalScopes()->whereKey($this->parent_order_id)->value('order_status') === 'pending');
    }

    private function hasOpenEarlierSibling(): bool
    {
        if (! $this->parent_order_id || ! $this->schedule_at) {
            return false;
        }

        return static::withoutGlobalScopes()
            ->where('parent_order_id', $this->parent_order_id)
            ->where('schedule_at', '<', $this->schedule_at)
            ->whereNotIn('order_status', ['delivered', 'canceled', 'failed', 'refunded'])
            ->whereNull('delivered')
            ->exists();
    }

    public function hasOpenEarlierRepeat(): bool
    {
        if (! $this->parent_order_id) {
            return false;
        }

        if ($this->repeatParentPending()) {
            return true;
        }

        return $this->hasOpenEarlierSibling();
    }

    public static function repeatLockApplies(string $current, ?string $target, bool $parentPending, bool $openEarlier): bool
    {
        if ($target === 'canceled' && $current === 'pending') {
            return $parentPending;
        }

        return $parentPending || $openEarlier;
    }

    public function repeatLockBlocks(?string $nextStatus): bool
    {
        if (! $this->parent_order_id) {
            return false;
        }

        return static::repeatLockApplies(
            (string) $this->order_status,
            $nextStatus,
            $this->repeatParentPending(),
            $this->hasOpenEarlierSibling()
        );
    }

    public function scopeForModule(Builder $query, mixed $moduleId): Builder
    {
        return $query->where('module_id', (int) $moduleId);
    }

    public function scopeForZone(Builder $query, mixed $zoneId): Builder
    {
        return $query->where('zone_id', (int) $zoneId);
    }

    public function scopePending(Builder $query): Builder
    {
        return $query->where('order_status', 'pending');
    }

    public function scopeOngoing(Builder $query): Builder
    {
        return $query->whereIn('order_status', ['accepted', 'confirmed', 'processing', 'handover', 'picked_up']);
    }

    public function scopeDelivered(Builder $query): Builder
    {
        return $query->where('order_status', 'delivered');
    }

    public function scopeCanceled(Builder $query): Builder
    {
        return $query->where('order_status', 'canceled');
    }

    public function scopePos(Builder $query): Builder
    {
        return $query->where('order_type', 'pos');
    }

    public function scopeNotpos(Builder $query): Builder
    {
        return $query->where('order_type', '<>', 'pos');
    }
}
