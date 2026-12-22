<?php

namespace Modules\AI\Services;

use App\Models\AddOn;
use App\Models\Allergy;
use App\Models\Attribute;
use App\Models\Brand;
use App\Models\BusinessSetting;
use App\Models\Category;
use App\Models\CommonCondition;
use App\Models\GenericName;
use App\Models\Nutrition;
use App\Models\Unit;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;

class ProductAutoFillService
{
    public function titleAutoFill(string $name, ?string $langCode = null, ?string $moduleType = null): string
    {
        $prompt = "Generate a concise, appealing e-commerce product title (max 80 chars, plain text) for '{$name}'"
            . ($moduleType ? " in module '{$moduleType}'" : '')
            . ($langCode ? " in language '{$langCode}'" : '')
            . '. Return only the title text.';

        $aiResult = $this->callOpenAi($prompt);
        if ($aiResult !== null) {
            return Str::limit(trim(strip_tags($aiResult), "\"' \n\r\t"), 120, '');
        }

        $clean = Str::title(trim($name));
        $suffix = match ($moduleType) {
            'pharmacy' => ' - Pharmacist Verified Pack',
            'food' => ' - Freshly Prepared Special',
            'ecommerce' => ' - Official Retail Edition',
            default => ' - Fresh Singapore Pack',
        };

        return Str::limit($clean . $suffix, 120, '');
    }

    public function descriptionAutoFill(string $name, ?string $langCode = null, ?string $moduleType = null, bool $short = false): string
    {
        $prompt = ($short
            ? "Write a concise 1-sentence product summary (under 200 chars) for '{$name}'"
            : "Write a clean HTML product description (<p>, <ul>, <li>) for '{$name}'")
            . ($moduleType ? " ({$moduleType})" : '')
            . ($langCode ? " in language '{$langCode}'" : '')
            . '.';

        $aiResult = $this->callOpenAi($prompt);
        if ($aiResult !== null) {
            $clean = trim($aiResult);

            return $short ? mb_substr(strip_tags($clean), 0, 300) : $clean;
        }

        $cleanName = e(trim($name));
        if ($short) {
            return mb_substr("Quality {$cleanName} curated for Dawood Provision Singapore with fast doorstep delivery.", 0, 300);
        }

        return "<p><strong>{$cleanName}</strong> is sourced and quality-checked for Dawood Provision Singapore customers.</p>"
            . '<ul><li>Freshly packed and sealed for optimal shelf life</li>'
            . '<li>Available for islandwide Singapore delivery</li></ul>';
    }

    public function generalSetupAutoFill(string $name, string $description, ?int $storeId = null, ?string $moduleType = null, ?int $moduleId = null): array
    {
        $categories = Category::query()
            ->where('status', 1)
            ->where('position', 0)
            ->when($moduleId, fn ($q) => $q->where('module_id', $moduleId))
            ->orderBy('id')
            ->get(['id', 'name', 'module_id']);

        $matchedCategory = $this->bestMatchByKeywords($name . ' ' . $description, $categories, 'name') ?? $categories->first();

        $subCategories = $matchedCategory
            ? Category::query()->where('parent_id', $matchedCategory->id)->where('status', 1)->get(['id', 'name'])
            : collect();
        $matchedSub = $this->bestMatchByKeywords($name . ' ' . $description, $subCategories, 'name') ?? $subCategories->first();

        $unit = Unit::query()->orderBy('id')->first(['id', 'unit']);
        $keywords = $this->extractKeywords($name . ' ' . $description);

        $prompt = "Return valid JSON with keys: category_name, sub_category_name, product_type (veg|nonveg), search_tags (array of strings) for product '{$name}'. Description: " . strip_tags($description);
        $aiRaw = $this->callOpenAi($prompt);
        $decoded = $aiRaw ? $this->decodeJson($aiRaw) : null;

        $categoryId = $matchedCategory?->id;
        $categoryName = $matchedCategory?->name;
        if (! empty($decoded['category_name'])) {
            $foundCat = $categories->first(fn ($c) => strcasecmp($c->name, (string) $decoded['category_name']) === 0);
            if ($foundCat) {
                $categoryId = $foundCat->id;
                $categoryName = $foundCat->name;
            }
        }

        $payload = [
            'category_id' => $categoryId,
            'category_name' => $categoryName ?? 'General',
            'sub_category_id' => $matchedSub?->id,
            'sub_category_name' => $matchedSub?->name,
            'unit_id' => $unit?->id,
            'unit_name' => $unit?->unit,
            'product_type' => $decoded['product_type'] ?? (str_contains(strtolower($name), 'chicken') || str_contains(strtolower($name), 'fish') ? 'nonveg' : 'veg'),
            'search_tags' => $decoded['search_tags'] ?? $keywords,
            'addon' => null,
            'addonsNames' => null,
            'nutrition' => null,
            'allergy' => null,
        ];

        if (in_array($moduleType, ['food', 'grocery'], true)) {
            $addons = AddOn::query()->when($storeId, fn ($q) => $q->where('store_id', $storeId))->limit(3)->get(['id', 'name']);
            $nutritions = Nutrition::query()->limit(3)->pluck('nutrition')->all();
            $allergies = Allergy::query()->limit(2)->pluck('allergy')->all();
            $payload['addon'] = $addons->pluck('id')->all();
            $payload['addonsNames'] = $addons->pluck('name')->all();
            $payload['nutrition'] = $nutritions;
            $payload['allergy'] = $allergies;
        } elseif ($moduleType === 'pharmacy') {
            $generic = GenericName::query()->first(['id', 'generic_name']);
            $condition = CommonCondition::query()->where('status', 1)->first(['id', 'name']);
            $payload['generic_name'] = $generic?->generic_name;
            $payload['common_condition_id'] = $condition?->id;
            $payload['strength'] = preg_match('/(\d+\s*(?:mg|ml|g|mcg))/i', $name, $m) ? $m[1] : '500mg';
        } elseif (in_array($moduleType, ['ecommerce', 'shop'], true)) {
            $brand = Brand::query()->where('status', 1)->first(['id', 'name']);
            $payload['brand_id'] = $brand?->id;
            $payload['brand_name'] = $brand?->name;
        }

        return $payload;
    }

    public function priceOthersAutoFill(string $name, ?string $description = null): array
    {
        $prompt = "Return valid JSON with numeric keys unit_price, minimum_order_quantity, discount_amount, current_stock for '{$name}'.";
        $aiRaw = $this->callOpenAi($prompt);
        $decoded = $aiRaw ? $this->decodeJson($aiRaw) : null;

        if ($decoded && isset($decoded['unit_price'])) {
            return [
                'unit_price' => max(0.5, (float) $decoded['unit_price']),
                'minimum_order_quantity' => max(1, (int) ($decoded['minimum_order_quantity'] ?? 5)),
                'discount_amount' => max(0, (float) ($decoded['discount_amount'] ?? 0)),
                'current_stock' => max(1, (int) ($decoded['current_stock'] ?? 50)),
            ];
        }

        $seed = abs(crc32(strtolower($name)));
        $price = round(4.50 + ($seed % 2500) / 100, 2);

        return [
            'unit_price' => $price,
            'minimum_order_quantity' => 5,
            'discount_amount' => 5,
            'current_stock' => 50,
        ];
    }

    public function seoSectionAutoFill(string $name, ?string $description = null): array
    {
        $prompt = "Return valid JSON with keys meta_title and meta_description for product '{$name}'.";
        $aiRaw = $this->callOpenAi($prompt);
        $decoded = $aiRaw ? $this->decodeJson($aiRaw) : null;

        $metaTitle = $decoded['meta_title'] ?? Str::limit("Buy {$name} Online | Dawood Provision Singapore", 60, '');
        $plainDesc = trim(strip_tags((string) $description));
        $metaDescription = $decoded['meta_description'] ?? Str::limit(
            $plainDesc !== '' ? $plainDesc : "Order {$name} from Dawood Provision Singapore with reliable delivery and great prices.",
            155,
            ''
        );

        return [
            'meta_title' => $metaTitle,
            'meta_description' => $metaDescription,
            'meta_index' => 'index',
            'meta_no_follow' => 0,
            'meta_no_image_index' => 0,
            'meta_no_archive' => 0,
            'meta_no_snippet' => 0,
            'meta_max_snippet' => 0,
            'meta_max_snippet_value' => -1,
            'meta_max_video_preview' => 0,
            'meta_max_video_preview_value' => -1,
            'meta_max_image_preview' => 'large',
            'meta_max_image_preview_value' => -1,
        ];
    }

    public function variationSetupAutoFill(string $name, string $description): array
    {
        $prompt = "Return valid JSON with keys attributes (array of strings), choice_options (array of {title, options}), variations (array of {type, price, stock}) for '{$name}'.";
        $aiRaw = $this->callOpenAi($prompt);
        $decoded = $aiRaw ? $this->decodeJson($aiRaw) : null;

        if ($decoded && isset($decoded['variations']) && is_array($decoded['variations'])) {
            return $decoded;
        }

        $attribute = Attribute::query()->first(['id', 'name']);
        $attrName = $attribute?->name ?? 'Pack Size';

        return [
            'attribute_ids' => $attribute ? [$attribute->id] : [],
            'attributes' => [$attrName],
            'choice_options' => [
                [
                    'title' => $attrName,
                    'options' => ['Standard', 'Family Pack'],
                ],
            ],
            'variations' => [
                ['type' => 'Standard', 'price' => 6.90, 'stock' => 40],
                ['type' => 'FamilyPack', 'price' => 12.50, 'stock' => 25],
            ],
        ];
    }

    public function otherVariationSetupAutoFill(string $name, string $description, ?string $moduleType = null): array
    {
        if ($moduleType === 'food') {
            $prompt = "Return valid JSON with key food_variations: array of {name, type: 'single'|'multi', min, max, required: 'on'|'off', values: [{label, optionPrice}]} for '{$name}'.";
            $aiRaw = $this->callOpenAi($prompt);
            $decoded = $aiRaw ? $this->decodeJson($aiRaw) : null;

            if ($decoded && isset($decoded['food_variations']) && is_array($decoded['food_variations'])) {
                return $decoded['food_variations'];
            }

            return [
                [
                    'name' => 'Portion Size',
                    'type' => 'single',
                    'min' => 1,
                    'max' => 1,
                    'required' => 'on',
                    'values' => [
                        ['label' => 'Regular', 'optionPrice' => 0],
                        ['label' => 'Large', 'optionPrice' => 2.50],
                    ],
                ],
                [
                    'name' => 'Spice Level',
                    'type' => 'single',
                    'min' => 0,
                    'max' => 1,
                    'required' => 'off',
                    'values' => [
                        ['label' => 'Mild', 'optionPrice' => 0],
                        ['label' => 'Spicy', 'optionPrice' => 0.50],
                    ],
                ],
            ];
        }

        return $this->variationSetupAutoFill($name, $description);
    }

    public function imageAnalysisAutoFill(string $imageDataUrl, ?string $originalName = null): string
    {
        $prompt = 'Identify the product in this image and return a concise product title (max 80 characters, plain text only).';
        $aiResult = $this->callOpenAi($prompt, $imageDataUrl);
        if ($aiResult !== null) {
            return Str::limit(trim(strip_tags($aiResult), "\"' \n\r\t"), 120, '');
        }

        $base = pathinfo((string) ($originalName ?: 'catalog-product'), PATHINFO_FILENAME);
        $readable = Str::title(str_replace(['-', '_'], ' ', preg_replace('/[^a-zA-Z0-9_-]+/', ' ', $base)));

        return trim($readable) !== '' && ! in_array(strtolower(trim($readable)), ['image', 'img', 'photo', 'upload', 'test'], true)
            ? $readable
            : 'Dawood Provision Fresh Grocery Item';
    }

    /**
     * @param  array<int, string>  $keywords
     * @return array<int, string>
     */
    public function generateTitleSuggestions(array $keywords): array
    {
        $cleanKeywords = array_values(array_filter(array_map('trim', $keywords), static fn (string $k): bool => $k !== ''));
        $joined = implode(', ', $cleanKeywords);

        $prompt = "Return a JSON object with key 'titles' containing 4 concise product titles based on keywords: {$joined}.";
        $aiRaw = $this->callOpenAi($prompt);
        $decoded = $aiRaw ? $this->decodeJson($aiRaw) : null;

        if ($decoded && ! empty($decoded['titles']) && is_array($decoded['titles'])) {
            return array_values(array_slice(array_map('strval', $decoded['titles']), 0, 6));
        }

        $primary = Str::title(implode(' ', array_slice($cleanKeywords, 0, 3)) ?: 'Signature Product');

        return [
            "{$primary} - Premium Selection",
            "Fresh {$primary} Value Pack",
            "Dawood Provision {$primary}",
            "Organic {$primary} Singapore Choice",
        ];
    }

    private function callOpenAi(string $prompt, ?string $imageUrl = null): ?string
    {
        $apiKey = $this->resolveApiKey();
        if ($apiKey === null || $apiKey === '') {
            return null;
        }

        $content = [['type' => 'text', 'text' => $prompt]];
        if ($imageUrl !== null && $imageUrl !== '') {
            $content[] = ['type' => 'image_url', 'image_url' => ['url' => $imageUrl]];
        }

        try {
            $response = Http::withToken($apiKey)
                ->timeout(30)
                ->post('https://api.openai.com/v1/chat/completions', [
                    'model' => 'gpt-4o',
                    'messages' => [
                        [
                            'role' => 'user',
                            'content' => $content,
                        ],
                    ],
                    'temperature' => 0.3,
                ]);

            if (! $response->successful()) {
                return null;
            }

            $text = $response->json('choices.0.message.content');

            return is_string($text) && trim($text) !== '' ? trim($text) : null;
        } catch (\Throwable) {
            return null;
        }
    }

    private function resolveApiKey(): ?string
    {
        $fromConfig = config('openai.api_key');
        if (is_string($fromConfig) && trim($fromConfig) !== '') {
            return trim($fromConfig);
        }

        $raw = BusinessSetting::query()->where('key', 'openai_config')->value('value');
        if ($raw) {
            $decoded = json_decode((string) $raw, true);
            if (is_array($decoded) && (int) ($decoded['status'] ?? 0) === 1 && ! empty($decoded['api_key'])) {
                return trim((string) $decoded['api_key']);
            }
        }

        return null;
    }

    private function decodeJson(string $raw): ?array
    {
        $start = strpos($raw, '{');
        $end = strrpos($raw, '}');
        $slice = ($start !== false && $end !== false && $end >= $start)
            ? substr($raw, $start, $end - $start + 1)
            : $raw;

        $decoded = json_decode($slice, true);

        return is_array($decoded) ? $decoded : null;
    }

    private function bestMatchByKeywords(string $haystack, $items, string $column)
    {
        $lower = strtolower($haystack);
        foreach ($items as $item) {
            $needle = strtolower((string) $item->{$column});
            if ($needle !== '' && str_contains($lower, $needle)) {
                return $item;
            }
        }

        return null;
    }

    /**
     * @return array<int, string>
     */
    private function extractKeywords(string $text): array
    {
        $words = preg_split('/[^a-zA-Z0-9]+/', strtolower(strip_tags($text))) ?: [];
        $filtered = array_values(array_unique(array_filter($words, static fn (string $w): bool => strlen($w) >= 3)));

        return array_slice($filtered, 0, 5);
    }
}
