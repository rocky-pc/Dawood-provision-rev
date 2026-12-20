<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class ParcelCancellationReason extends Model
{
    use HasFactory;

    protected $table = 'parcel_cancellation_reasons';

    protected $fillable = [
        'reason',
        'user_type',
        'cancellation_type',
        'status',
    ];

    protected function casts(): array
    {
        return [
            'status' => 'integer',
        ];
    }
}
