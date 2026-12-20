<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class DisbursementDetails extends Model
{
    use HasFactory;

    protected $table = 'disbursement_details';

    protected $fillable = [
        'disbursement_id',
        'store_id',
        'delivery_man_id',
        'disbursement_amount',
        'payment_method',
        'status',
        'vendor_id',
    ];

    protected function casts(): array
    {
        return [
            'disbursement_id' => 'integer',
            'store_id' => 'integer',
            'delivery_man_id' => 'integer',
            'vendor_id' => 'integer',
            'disbursement_amount' => 'float',
            'payment_method' => 'integer',
        ];
    }

    public function disbursement(): BelongsTo
    {
        return $this->belongsTo(Disbursement::class, 'disbursement_id');
    }

    public function store(): BelongsTo
    {
        return $this->belongsTo(Store::class, 'store_id');
    }

    public function vendor(): BelongsTo
    {
        return $this->belongsTo(Vendor::class, 'vendor_id');
    }

    public function deliveryMan(): BelongsTo
    {
        return $this->belongsTo(DeliveryMan::class, 'delivery_man_id');
    }
}
