<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class WithdrawRequest extends Model
{
    use HasFactory;

    protected $table = 'withdraw_requests';

    protected $fillable = [
        'vendor_id',
        'admin_id',
        'transaction_note',
        'amount',
        'approved',
        'delivery_man_id',
        'withdrawal_method_id',
        'withdrawal_method_fields',
        'type',
        'sender_note',
        'user_note',
    ];

    protected function casts(): array
    {
        return [
            'vendor_id' => 'integer',
            'admin_id' => 'integer',
            'delivery_man_id' => 'integer',
            'withdrawal_method_id' => 'integer',
            'amount' => 'float',
            'approved' => 'boolean',
        ];
    }

    public function vendor(): BelongsTo
    {
        return $this->belongsTo(Vendor::class, 'vendor_id');
    }

    public function admin(): BelongsTo
    {
        return $this->belongsTo(Admin::class, 'admin_id');
    }

    public function store(): BelongsTo
    {
        return $this->belongsTo(Store::class, 'vendor_id', 'vendor_id');
    }

    public function deliveryman(): BelongsTo
    {
        return $this->belongsTo(DeliveryMan::class, 'delivery_man_id');
    }

    public function method(): BelongsTo
    {
        return $this->belongsTo(WithdrawalMethod::class, 'withdrawal_method_id');
    }

    public function disbursementMethod(): BelongsTo
    {
        return $this->belongsTo(DisbursementWithdrawalMethod::class, 'withdrawal_method_id');
    }
}
