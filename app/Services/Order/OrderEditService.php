<?php

namespace App\Services\Order;

use App\Models\BusinessSetting;
use App\Models\Item;
use App\Models\Order;
use App\Models\OrderDetail;
use App\Models\OrderEditLog;
use App\Models\PharmacyItemDetails;
use App\Services\Item\VariationService;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Modules\TaxModule\Models\SystemTaxSetup;
use Modules\TaxModule\Models\Tax;

class OrderEditService
{
    public function __construct(private readonly VariationService $variationService)
    {
    }

    /**
     * Edit an order's line items, validate stock & Rx attachment, recalculate totals/taxes,
     * and persist an OrderEditLog audit entry.
     *
     * @param  array<int, array<string, mixed>>  $itemsPayload
     * @param  array{edited_by?: string, has_attachment?: bool, note?: string, scale_groups?: bool}  $options
     * @return array{ok: bool, status: int, message: string, order?: Order, edit_log?: OrderEditLog}
     */
    public function editOrder(Order $order, array $itemsPayload, string $editedBy = 'admin', array $options = []): array
    {
        if (in_array($order->order_status, ['delivered', 'canceled', 'refunded', 'failed'], true)) {
            return ['ok' => false, 'status' => 422, 'message' => 'Cannot edit a completed or canceled order.'];
        }

        if ($itemsPayload === []) {
            return ['ok' => false, 'status' => 422, 'message' => 'Order must contain at least one item.'];
        }

        if (! in_array($editedBy, ['customer', 'admin', 'vendor', 'delivery_man'], true)) {
            $editedBy = 'admin';
        }

        $order->loadMissing(['details.item', 'module', 'store']);
        $moduleType = $order->module?->module_type ?? 'grocery';
        $tracksStock = (bool) config("module.{$moduleType}.stock", false);
        $precision = max(0, (int) BusinessSetting::getValue('digit_after_decimal_point', 2));

        // Build reserved stock map by "item_id|variant" from existing order details
        $reservedQty = [];
        foreach ($order->details as $existingDetail) {
            $key = $this->stockKey((int) $existingDetail->item_id, $this->extractVariantType($existingDetail->variation));
            $reservedQty[$key] = ($reservedQty[$key] ?? 0) + (int) $existingDetail->quantity;
        }

        // Normalize and optionally scale BOGO / Bundle groups proportionally
        $normalized = [];
        $oldAmount = (float) $order->order_amount;
        $hasAttachment = ! empty($order->order_attachment) || ! empty($options['has_attachment']);

        foreach ($itemsPayload as $row) {
            $itemId = (int) ($row['item_id'] ?? 0);
            $qty = (int) ($row['quantity'] ?? 0);
            if ($itemId <= 0 || $qty <= 0) {
                return ['ok' => false, 'status' => 422, 'message' => 'Each edited line must have a valid item and positive quantity.'];
            }

            $item = Item::query()->find($itemId);
            if (! $item) {
                return ['ok' => false, 'status' => 404, 'message' => "Item #{$itemId} not found."];
            }

            if ($order->store_id && $item->store_id && (int) $item->store_id !== (int) $order->store_id) {
                return ['ok' => false, 'status' => 422, 'message' => 'All items must belong to the same store.'];
            }

            $rxRequired = PharmacyItemDetails::query()
                ->where('item_id', $item->id)
                ->where('is_prescription_required', true)
                ->exists();

            if ($rxRequired && ! $hasAttachment) {
                return ['ok' => false, 'status' => 422, 'message' => 'Prescription attachment is required for prescription medicine items.'];
            }

            $variantType = isset($row['variant']) && $row['variant'] !== '' ? (string) $row['variant'] : null;
            $variationJson = $variantType !== null
                ? json_encode([['type' => $variantType, 'price' => (float) ($row['price'] ?? $item->price)]])
                : ($row['variation'] ?? '[]');

            $isFree = ! empty($row['is_free_item']);
            $unitPrice = $isFree ? 0.0 : (float) ($row['price'] ?? $this->resolveVariantPrice($item, $variantType));
            $discountPerItem = $isFree ? 0.0 : (float) ($row['discount_on_item'] ?? 0);
            $addonPrice = (float) ($row['total_add_on_price'] ?? 0);

            $normalized[] = [
                'item' => $item,
                'item_id' => $item->id,
                'variant' => $variantType,
                'variation' => is_string($variationJson) ? $variationJson : json_encode($variationJson),
                'add_ons' => is_string($row['add_ons'] ?? null) ? $row['add_ons'] : json_encode($row['add_ons'] ?? []),
                'quantity' => $qty,
                'price' => $unitPrice,
                'discount_on_item' => $discountPerItem,
                'discount_type' => (string) ($row['discount_type'] ?? 'amount'),
                'total_add_on_price' => $addonPrice,
                'bogo_offer_id' => $row['bogo_offer_id'] ?? null,
                'bogo_group_id' => $row['bogo_group_id'] ?? null,
                'is_free_item' => $isFree,
                'bogo_free_value' => $row['bogo_free_value'] ?? null,
                'bundle_id' => $row['bundle_id'] ?? null,
                'bundle_group_id' => $row['bundle_group_id'] ?? null,
                'bundle_name' => $row['bundle_name'] ?? null,
            ];
        }

        // Check total stock requirements across normalized lines
        if ($tracksStock) {
            $requestedQty = [];
            foreach ($normalized as $line) {
                $key = $this->stockKey($line['item_id'], $line['variant']);
                $requestedQty[$key] = ($requestedQty[$key] ?? 0) + $line['quantity'];
            }

            foreach ($requestedQty as $key => $needed) {
                [$itemIdStr, $variantType] = explode('|', $key, 2);
                $item = Item::query()->find((int) $itemIdStr);
                if (! $item) {
                    continue;
                }
                $available = $this->availableStock($item, $variantType !== '' ? $variantType : null);
                $already = $reservedQty[$key] ?? 0;
                if ($needed > ($available + $already)) {
                    return ['ok' => false, 'status' => 422, 'message' => "Insufficient stock for {$item->name}."];
                }
            }
        }

        return DB::transaction(function () use (
            $order,
            $normalized,
            $reservedQty,
            $tracksStock,
            $precision,
            $editedBy,
            $oldAmount,
            $options
        ): array {
            // 1. Adjust stock deltas
            if ($tracksStock) {
                $newQtyMap = [];
                foreach ($normalized as $line) {
                    $key = $this->stockKey($line['item_id'], $line['variant']);
                    $newQtyMap[$key] = ($newQtyMap[$key] ?? 0) + $line['quantity'];
                }

                $allKeys = array_unique(array_merge(array_keys($reservedQty), array_keys($newQtyMap)));
                foreach ($allKeys as $key) {
                    $delta = ($newQtyMap[$key] ?? 0) - ($reservedQty[$key] ?? 0);
                    if ($delta === 0) {
                        continue;
                    }
                    [$itemIdStr, $variantType] = explode('|', $key, 2);
                    $item = Item::query()->find((int) $itemIdStr);
                    if ($item) {
                        $this->variationService->adjustStock($item, $delta, $variantType !== '' ? $variantType : null);
                    }
                }
            }

            // 2. Replace OrderDetails & recalculate totals
            OrderDetail::query()->where('order_id', $order->id)->delete();

            $taxSetup = SystemTaxSetup::query()
                ->where('tax_payer', 'vendor')
                ->where('is_active', true)
                ->first();

            $systemTaxRate = 0.0;
            $taxIncluded = (bool) ($taxSetup?->is_included ?? false);

            if ($taxSetup && ! $taxIncluded && $taxSetup->tax_ids) {
                $taxIds = json_decode((string) $taxSetup->tax_ids, true);
                if (is_array($taxIds) && $taxIds !== []) {
                    $systemTaxRate = (float) Tax::query()->whereIn('id', $taxIds)->where('is_active', true)->sum('tax_rate');
                }
            }

            $itemsSubtotal = 0.0;
            $totalAddons = 0.0;
            $totalItemDiscounts = 0.0;
            $totalTax = 0.0;
            $itemSummaryParts = [];

            foreach ($normalized as $line) {
                /** @var Item $item */
                $item = $line['item'];
                $lineGross = $line['is_free_item'] ? 0.0 : ($line['price'] * $line['quantity']);
                $lineDiscount = $line['is_free_item'] ? 0.0 : ($line['discount_on_item'] * $line['quantity']);
                $lineTaxable = max(0.0, $lineGross + $line['total_add_on_price'] - $lineDiscount);

                $lineTax = 0.0;
                if (! $taxIncluded && ! $line['is_free_item']) {
                    $rate = $systemTaxRate > 0 ? $systemTaxRate : (float) ($item->tax ?? 0);
                    if ($rate > 0) {
                        $lineTax = round(($lineTaxable * $rate) / 100, $precision);
                    }
                }

                $itemsSubtotal += $lineGross;
                $totalAddons += $line['total_add_on_price'];
                $totalItemDiscounts += $lineDiscount;
                $totalTax += $lineTax;

                OrderDetail::query()->create([
                    'order_id' => $order->id,
                    'item_id' => $item->id,
                    'price' => round($line['price'], 2),
                    'item_details' => json_encode([
                        'id' => $item->id,
                        'name' => $item->name,
                        'price' => $line['price'],
                    ]),
                    'variation' => $line['variation'],
                    'add_ons' => $line['add_ons'],
                    'discount_on_item' => round($line['discount_on_item'], 2),
                    'discount_type' => $line['discount_type'],
                    'quantity' => $line['quantity'],
                    'tax_amount' => round($lineTax, 2),
                    'variant' => $line['variant'],
                    'total_add_on_price' => round($line['total_add_on_price'], 2),
                    'category_id' => $item->category_id,
                    'tax_status' => $taxIncluded ? 'included' : 'excluded',
                    'bogo_offer_id' => $line['bogo_offer_id'],
                    'bogo_group_id' => $line['bogo_group_id'],
                    'is_free_item' => $line['is_free_item'],
                    'bogo_free_value' => $line['bogo_free_value'],
                    'bundle_id' => $line['bundle_id'],
                    'bundle_group_id' => $line['bundle_group_id'],
                    'bundle_name' => $line['bundle_name'],
                ]);

                $itemSummaryParts[] = "{$item->name} x{$line['quantity']}";
            }

            $netItemsTotal = max(0.0, $itemsSubtotal + $totalAddons - $totalItemDiscounts);
            $newOrderAmount = max(
                0.0,
                round(
                    $netItemsTotal
                    - (float) $order->coupon_discount_amount
                    - (float) $order->extra_discount_amount
                    - (float) $order->ref_bonus_amount
                    + $totalTax
                    + (float) $order->delivery_charge
                    + (float) $order->additional_charge
                    + (float) $order->extra_packaging_amount
                    + (float) $order->dm_tips,
                    $precision
                )
            );

            $order->total_tax_amount = round($totalTax, $precision);
            $order->order_amount = $newOrderAmount;
            $order->edited = true;
            $order->save();

            $noteSuffix = ! empty($options['note']) ? ' (' . trim((string) $options['note']) . ')' : '';
            $logMessage = Str::limit(
                sprintf(
                    'Edited by %s: total %.2f -> %.2f; items: %s%s',
                    $editedBy,
                    $oldAmount,
                    $newOrderAmount,
                    implode(', ', $itemSummaryParts),
                    $noteSuffix
                ),
                255,
                '...'
            );

            $editLog = OrderEditLog::query()->create([
                'order_id' => $order->id,
                'edited_by' => $editedBy,
                'log' => $logMessage,
            ]);

            return [
                'ok' => true,
                'status' => 200,
                'message' => 'Order updated successfully.',
                'order' => $order->fresh(['details.item', 'editLogs']),
                'edit_log' => $editLog,
            ];
        });
    }

    private function stockKey(int $itemId, ?string $variantType): string
    {
        return $itemId . '|' . ($variantType ?? '');
    }

    private function extractVariantType(?string $variationJson): ?string
    {
        if (! $variationJson) {
            return null;
        }
        $decoded = json_decode($variationJson, true);
        if (is_array($decoded) && ! empty($decoded[0]['type'])) {
            return (string) $decoded[0]['type'];
        }

        return null;
    }

    private function availableStock(Item $item, ?string $variantType): int
    {
        if ($variantType !== null && $variantType !== '') {
            $variations = json_decode((string) $item->variations, true) ?: [];
            foreach ($variations as $row) {
                if (($row['type'] ?? null) === $variantType) {
                    return (int) ($row['stock'] ?? 0);
                }
            }
        }

        return (int) ($item->stock ?? 0);
    }

    private function resolveVariantPrice(Item $item, ?string $variantType): float
    {
        if ($variantType !== null && $variantType !== '') {
            $variations = json_decode((string) $item->variations, true) ?: [];
            foreach ($variations as $row) {
                if (($row['type'] ?? null) === $variantType && isset($row['price'])) {
                    return (float) $row['price'];
                }
            }
        }

        return (float) ($item->price ?? 0);
    }
}
