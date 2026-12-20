<?php

namespace Modules\AI\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class CustomerPreferenceSummary extends Model
{
    use HasFactory;

    protected $table = 'customer_preference_summaries';

    protected $fillable = [
        'user_id',
        'module_id',
        'top_items',
        'top_categories',
        'top_stores',
        'ai_keywords',
        'keyword_item_ids',
        'keyword_category_ids',
        'keyword_store_ids',
        'update_count',
        'last_rebuilt_at',
    ];

    protected function casts(): array
    {
        return [
            'top_items' => 'array',
            'top_categories' => 'array',
            'top_stores' => 'array',
            'ai_keywords' => 'array',
            'keyword_item_ids' => 'array',
            'keyword_category_ids' => 'array',
            'keyword_store_ids' => 'array',
            'update_count' => 'integer',
            'last_rebuilt_at' => 'datetime',
        ];
    }
}
