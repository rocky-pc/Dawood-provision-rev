<?php

namespace App\Services\Item;

use App\Models\FlashSaleItem;
use App\Models\Item;
use Illuminate\Support\Facades\DB;

class VariationService
{
    /**
     * Compute the Cartesian product of attribute option arrays.
     *
     * @param  array<int, array<int, string>>  $arrays
     * @return array<int, array<int, string>>
     */
    public function combinations(array $arrays): array
    {
        $result = [[]];

        foreach ($arrays as $property => $propertyValues) {
            $tmp = [];
            foreach ($result as $resultItem) {
                foreach ($propertyValues as $propertyValue) {
                    $trimmed = trim((string) $propertyValue);
                    if ($trimmed === '') {
                        continue;
                    }
                    $tmp[] = array_merge($resultItem, [$property => $trimmed]);
                }
            }

            if ($tmp !== []) {
                $result = $tmp;
            }
        }

        return $result;
    }

    /**
     * Build the dash-joined variant key used across variations JSON.
     */
    public function combinationKey(array $combination): string
    {
        $parts = [];
        foreach ($combination as $part) {
            $parts[] = str_replace(' ', '', trim((string) $part));
        }

        return implode('-', array_filter($parts, static fn (string $v): bool => $v !== ''));
    }

    /**
     * Build the Cartesian variation preview matrix from submitted choice options.
     *
     * @return array{combinations: array, rows: array, length: int}
     */
    public function combinationGrid(array $input): array
    {
        $options = [];

        foreach ((array) ($input['choice_no'] ?? []) as $no) {
            $raw = $input['choice_options_' . $no] ?? [];
            $values = is_array($raw)
                ? explode(',', implode(',', array_map('strval', $raw)))
                : explode(',', (string) $raw);
            $cleaned = array_values(array_filter(array_map('trim', $values), static fn (string $v): bool => $v !== ''));
            if ($cleaned !== []) {
                $options[] = $cleaned;
            }
        }

        if ($options === []) {
            return ['combinations' => [], 'rows' => [], 'length' => 0];
        }

        $combinations = $this->combinations($options);
        $rows = [];

        foreach ($combinations as $combination) {
            $key = $this->combinationKey($combination);
            if ($key === '') {
                continue;
            }
            $fieldKey = str_replace('.', '_', $key);

            $rows[] = [
                'name' => $key,
                'type' => $key,
                'price' => (float) ($input['price_' . $fieldKey] ?? $input['price_' . $key] ?? ($input['price'] ?? 0)),
                'stock' => (int) ($input['stock_' . $fieldKey] ?? $input['stock_' . $key] ?? 1),
            ];
        }

        return [
            'combinations' => $combinations,
            'rows' => $rows,
            'length' => count($rows),
        ];
    }

    /**
     * Parse generic module attribute choices and Cartesian price/stock variations.
     *
     * @return array{choice_options: array, variations: array, error: string|null}
     */
    public function choiceVariations(array $input): array
    {
        $choiceOptions = [];
        $options = [];

        foreach ((array) ($input['choice_no'] ?? []) as $key => $no) {
            $rawValues = (array) ($input['choice_options_' . $no] ?? []);
            $first = $rawValues[0] ?? null;

            if ($first === null || trim((string) $first) === '') {
                return [
                    'choice_options' => [],
                    'variations' => [],
                    'error' => 'Attribute choice option value cannot be empty.',
                ];
            }

            $normalizedList = explode(',', implode('|', preg_replace('/\s+/', ' ', array_map('strval', $rawValues))));
            $normalizedList = array_values(array_filter(array_map('trim', $normalizedList), static fn (string $v): bool => $v !== ''));

            if ($normalizedList === []) {
                return [
                    'choice_options' => [],
                    'variations' => [],
                    'error' => 'Attribute choice option value cannot be empty.',
                ];
            }

            $choiceOptions[] = [
                'name' => 'choice_' . $no,
                'title' => $input['choice'][$key] ?? ('Option ' . $no),
                'options' => $normalizedList,
            ];

            $options[] = $normalizedList;
        }

        if ($options === []) {
            return ['choice_options' => [], 'variations' => [], 'error' => null];
        }

        $combinations = $this->combinations($options);
        $variations = [];
        $basePrice = (float) ($input['price'] ?? 0);

        foreach ($combinations as $combination) {
            $key = $this->combinationKey($combination);
            if ($key === '') {
                continue;
            }
            $field = str_replace('.', '_', $key);

            $variations[] = [
                'type' => $key,
                'price' => abs((float) ($input['price_' . $field] ?? $input['price_' . $key] ?? $basePrice)),
                'stock' => abs((int) ($input['stock_' . $field] ?? $input['stock_' . $key] ?? 0)),
            ];
        }

        return ['choice_options' => $choiceOptions, 'variations' => $variations, 'error' => null];
    }

    /**
     * Validate and normalize food module option groups into food_variations JSON structure.
     *
     * @return array{variations: array, error: string|null}
     */
    public function foodVariations(array $options): array
    {
        $variations = [];

        foreach (array_values($options) as $option) {
            $name = trim((string) ($option['name'] ?? ''));
            $type = (string) ($option['type'] ?? 'single');
            $min = (int) ($option['min'] ?? 0);
            $max = (int) ($option['max'] ?? 0);

            if ($name === '') {
                return ['variations' => [], 'error' => 'Variation group name is required.'];
            }

            if ($min > 0 && $min > $max) {
                return ['variations' => [], 'error' => 'Minimum value cannot be greater than maximum value.'];
            }

            if (empty($option['values']) || ! is_array($option['values'])) {
                return ['variations' => [], 'error' => 'Please add options for ' . $name];
            }

            if ($max > count($option['values'])) {
                return ['variations' => [], 'error' => 'Please add more options or change the max value for ' . $name];
            }

            $values = [];
            foreach (array_values($option['values']) as $value) {
                $row = [];
                if (isset($value['label'])) {
                    $row['label'] = (string) $value['label'];
                }
                $row['optionPrice'] = (float) ($value['optionPrice'] ?? 0);
                $values[] = $row;
            }

            $variations[] = [
                'name' => $name,
                'type' => $type,
                'min' => $min,
                'max' => $max,
                'required' => $option['required'] ?? 'off',
                'values' => $values,
            ];
        }

        return ['variations' => $variations, 'error' => null];
    }

    /**
     * Update an item's base stock and variation matrix stocks from panel stock-update payload.
     */
    public function updateItemStock(Item $item, int $stock, array $input = []): Item
    {
        return DB::transaction(function () use ($item, $stock, $input): Item {
            $variations = [];

            if (! empty($input['variations']) && is_array($input['variations'])) {
                foreach ($input['variations'] as $row) {
                    if (! isset($row['type'])) {
                        continue;
                    }
                    $variations[] = [
                        'type' => (string) $row['type'],
                        'price' => abs((float) ($row['price'] ?? 0)),
                        'stock' => max(0, (int) ($row['stock'] ?? 0)),
                    ];
                }
            } elseif (! empty($input['type']) && is_array($input['type'])) {
                foreach ($input['type'] as $key => $str) {
                    $sanitized = str_replace('.', '_', (string) $str);
                    $price = $input['price_' . $key . '_' . $sanitized]
                        ?? $input['price_' . $sanitized]
                        ?? 0;
                    $varStock = $input['stock_' . $key . '_' . $sanitized]
                        ?? $input['stock_' . $sanitized]
                        ?? 0;

                    $variations[] = [
                        'type' => (string) $str,
                        'price' => abs((float) $price),
                        'stock' => max(0, (int) $varStock),
                    ];
                }
            } else {
                $existing = json_decode((string) $item->variations, true);
                if (is_array($existing)) {
                    $variations = $existing;
                }
            }

            $item->stock = max(0, $stock);
            $item->variations = json_encode($variations);
            $item->save();

            return $item->fresh();
        });
    }

    /**
     * Deduct (positive quantity) or restore (negative quantity) stock on variant and base item.
     */
    public function adjustStock(Item $item, int $quantity, ?string $variantType = null): Item
    {
        return DB::transaction(function () use ($item, $quantity, $variantType): Item {
            if ($variantType !== null && $variantType !== '') {
                $variations = json_decode((string) $item->variations, true) ?: [];
                foreach ($variations as $idx => $variation) {
                    if (($variation['type'] ?? null) === $variantType) {
                        $variations[$idx]['stock'] = max(0, (int) ($variation['stock'] ?? 0) - $quantity);
                    }
                }
                $item->variations = json_encode($variations);
            }

            $item->stock = max(0, (int) ($item->stock ?? 0) - $quantity);
            $item->save();

            $flashSaleItem = FlashSaleItem::query()
                ->where('item_id', $item->id)
                ->where('status', 1)
                ->first();

            if ($flashSaleItem) {
                $flashSaleItem->sold = max(0, (int) $flashSaleItem->sold + $quantity);
                $flashSaleItem->available_stock = max(0, (int) $flashSaleItem->stock - (int) $flashSaleItem->sold);
                $flashSaleItem->save();
            }

            return $item->fresh();
        });
    }
}
