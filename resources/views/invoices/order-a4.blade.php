<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <title>Invoice #{{ $order->display_id ?? $order->id }}</title>
    <style>
        body { font-family: DejaVu Sans, sans-serif; font-size: 12px; color: #1f2937; margin: 24px; }
        .header { display: table; width: 100%; border-bottom: 2px solid #0f766e; padding-bottom: 12px; margin-bottom: 16px; }
        .header-left, .header-right { display: table-cell; vertical-align: top; }
        .header-right { text-align: right; }
        h1 { font-size: 20px; margin: 0 0 4px; color: #0f766e; }
        .muted { color: #6b7280; font-size: 11px; }
        .grid { display: table; width: 100%; margin-bottom: 16px; }
        .col { display: table-cell; width: 50%; vertical-align: top; padding-right: 12px; }
        table.items { width: 100%; border-collapse: collapse; margin-top: 8px; }
        table.items th { background: #f3f4f6; text-align: left; padding: 8px; border-bottom: 1px solid #d1d5db; font-size: 11px; text-transform: uppercase; }
        table.items td { padding: 8px; border-bottom: 1px solid #e5e7eb; vertical-align: top; }
        .num { text-align: right; }
        .totals { width: 280px; margin-left: auto; margin-top: 16px; border-collapse: collapse; }
        .totals td { padding: 5px 8px; }
        .totals tr.grand td { border-top: 2px solid #111827; font-weight: bold; font-size: 14px; padding-top: 8px; }
        .footer { margin-top: 28px; text-align: center; font-size: 11px; color: #6b7280; border-top: 1px solid #e5e7eb; padding-top: 10px; }
    </style>
</head>
<body>
@php
    $address = is_string($order->delivery_address) ? json_decode($order->delivery_address, true) : (is_array($order->delivery_address) ? $order->delivery_address : []);
    $currency = $currencySymbol ?? 'S$';
    $itemsTotal = 0.0;
    $addonsTotal = 0.0;
@endphp

<div class="header">
    <div class="header-left">
        <h1>{{ $businessName ?? 'Dawood Provision' }}</h1>
        <div class="muted">{{ $businessAddress ?? 'Singapore' }}</div>
        @if(!empty($businessPhone))<div class="muted">Tel: {{ $businessPhone }}</div>@endif
        @if(!empty($businessEmail))<div class="muted">Email: {{ $businessEmail }}</div>@endif
    </div>
    <div class="header-right">
        <div style="font-size: 16px; font-weight: bold;">TAX INVOICE</div>
        <div>Order: <strong>#{{ $order->display_id ?? $order->id }}</strong></div>
        <div class="muted">Date: {{ optional($order->created_at)->format('d M Y, H:i') }}</div>
        <div class="muted">Status: {{ strtoupper(str_replace('_', ' ', (string) $order->order_status)) }}</div>
        <div class="muted">Payment: {{ strtoupper(str_replace('_', ' ', (string) $order->payment_method)) }} ({{ strtoupper((string) $order->payment_status) }})</div>
    </div>
</div>

<div class="grid">
    <div class="col">
        <strong>Bill / Deliver To:</strong><br>
        {{ $address['contact_person_name'] ?? trim(($order->customer?->f_name ?? '') . ' ' . ($order->customer?->l_name ?? '')) ?: 'Walk-in Customer' }}<br>
        @if(!empty($address['contact_person_number']) || $order->customer?->phone)
            <span class="muted">Phone: {{ $address['contact_person_number'] ?? $order->customer?->phone }}</span><br>
        @endif
        @if(!empty($address['address']))
            <span class="muted">{{ $address['address'] }}</span>
        @endif
    </div>
    <div class="col">
        @if($order->store)
            <strong>Store / Merchant:</strong><br>
            {{ $order->store->name }}<br>
            @if($order->store->phone)<span class="muted">Phone: {{ $order->store->phone }}</span><br>@endif
            @if($order->store->address)<span class="muted">{{ $order->store->address }}</span>@endif
        @endif
    </div>
</div>

<table class="items">
    <thead>
        <tr>
            <th>#</th>
            <th>Item</th>
            <th class="num">Qty</th>
            <th class="num">Unit Price</th>
            <th class="num">Discount</th>
            <th class="num">Line Total</th>
        </tr>
    </thead>
    <tbody>
        @foreach($order->details as $idx => $detail)
            @php
                $meta = json_decode((string) $detail->item_details, true);
                $itemName = $meta['name'] ?? $detail->item?->name ?? ('Item #' . $detail->item_id);
                $lineBase = $detail->is_free_item ? 0.0 : ((float) $detail->price * (int) $detail->quantity);
                $lineDiscount = $detail->is_free_item ? 0.0 : ((float) $detail->discount_on_item * (int) $detail->quantity);
                $lineAddon = (float) $detail->total_add_on_price;
                $itemsTotal += $lineBase;
                $addonsTotal += $lineAddon;
                $lineNet = max(0, $lineBase + $lineAddon - $lineDiscount);
            @endphp
            <tr>
                <td>{{ $idx + 1 }}</td>
                <td>
                    {{ $itemName }}
                    @if($detail->variant)<div class="muted">Variant: {{ $detail->variant }}</div>@endif
                    @if($detail->is_free_item)<div class="muted">FREE (BOGO)</div>@endif
                </td>
                <td class="num">{{ $detail->quantity }}</td>
                <td class="num">{{ $currency }}{{ number_format((float) $detail->price, 2) }}</td>
                <td class="num">{{ $currency }}{{ number_format($lineDiscount, 2) }}</td>
                <td class="num">{{ $currency }}{{ number_format($lineNet, 2) }}</td>
            </tr>
        @endforeach
    </tbody>
</table>

<table class="totals">
    <tr>
        <td>Items Subtotal</td>
        <td class="num">{{ $currency }}{{ number_format($itemsTotal, 2) }}</td>
    </tr>
    @if($addonsTotal > 0)
        <tr>
            <td>Add-ons</td>
            <td class="num">{{ $currency }}{{ number_format($addonsTotal, 2) }}</td>
        </tr>
    @endif
    @if((float) $order->store_discount_amount > 0)
        <tr>
            <td>Store Discount</td>
            <td class="num">-{{ $currency }}{{ number_format((float) $order->store_discount_amount, 2) }}</td>
        </tr>
    @endif
    @if((float) $order->coupon_discount_amount > 0)
        <tr>
            <td>Coupon Discount</td>
            <td class="num">-{{ $currency }}{{ number_format((float) $order->coupon_discount_amount, 2) }}</td>
        </tr>
    @endif
    @if((float) $order->extra_discount_amount > 0)
        <tr>
            <td>Extra Discount</td>
            <td class="num">-{{ $currency }}{{ number_format((float) $order->extra_discount_amount, 2) }}</td>
        </tr>
    @endif
    <tr>
        <td>Tax ({{ $order->tax_status === 'included' ? 'Included' : 'Excluded' }})</td>
        <td class="num">{{ $currency }}{{ number_format((float) $order->total_tax_amount, 2) }}</td>
    </tr>
    @if((float) $order->delivery_charge > 0)
        <tr>
            <td>Delivery Fee</td>
            <td class="num">{{ $currency }}{{ number_format((float) $order->delivery_charge, 2) }}</td>
        </tr>
    @endif
    @if((float) $order->delivery_type_charge > 0)
        <tr>
            <td>Delivery Option ({{ ucfirst(str_replace('_', ' ', (string) $order->delivery_type)) }})</td>
            <td class="num">{{ $order->delivery_type === 'slightly_delay' ? '-' : '' }}{{ $currency }}{{ number_format((float) $order->delivery_type_charge, 2) }}</td>
        </tr>
    @endif
    @if((float) $order->additional_charge > 0)
        <tr>
            <td>Platform Fee</td>
            <td class="num">{{ $currency }}{{ number_format((float) $order->additional_charge, 2) }}</td>
        </tr>
    @endif
    @if((float) $order->extra_packaging_amount > 0)
        <tr>
            <td>Packaging</td>
            <td class="num">{{ $currency }}{{ number_format((float) $order->extra_packaging_amount, 2) }}</td>
        </tr>
    @endif
    @if((float) $order->dm_tips > 0)
        <tr>
            <td>Deliveryman Tips</td>
            <td class="num">{{ $currency }}{{ number_format((float) $order->dm_tips, 2) }}</td>
        </tr>
    @endif
    <tr class="grand">
        <td>Total</td>
        <td class="num">{{ $currency }}{{ number_format((float) $order->order_amount, 2) }}</td>
    </tr>
</table>

<div class="footer">
    Thank you for shopping with {{ $businessName ?? 'Dawood Provision' }}.
</div>
</body>
</html>
