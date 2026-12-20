<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class ProCustomerFaq extends Model
{
    use HasFactory;

    protected $table = 'pro_customer_faqs';

    protected $fillable = [
        'question',
        'answer',
        'priority',
        'status',
    ];

    protected function casts(): array
    {
        return [
            'priority' => 'integer',
            'status' => 'boolean',
        ];
    }
}
