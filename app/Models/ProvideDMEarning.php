<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class ProvideDMEarning extends Model
{
    use HasFactory;

    protected $table = 'provide_d_m_earnings';

    protected $fillable = [
        'delivery_man_id',
        'amount',
        'method',
        'ref',
    ];

    protected function casts(): array
    {
        return [
            'amount' => 'float',
        ];
    }
}
