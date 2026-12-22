<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <title>Receipt #{{ $order->display_id ?? $order->id }}</title>
    <style>
        @page { margin: 8px; }
        body { font-family: DejaVu Sans, sans-serif; font-size: 9px; color: #111827; margin: 0; }
        .center { text-align: center; }
        .line { border-top: 1px dashed #6b7280; margin: 6px 0; }
        table { width: 100%; border-collapse: collapse; }
        th, td { padding: 2px 0; vertical-align: top; }
        .num { text-align: right; }
        .bold { font-weight: bold; }
        .total-row td { font-size: 11px; font-weight: bold; padding-top: 4px; }
    </style>
</head>
<body>
@php
    $currency = $currencySymbol ?? 'S$';
@endphp
<div class="center">
    <div class="bold" style="font-size: 12px;">{{ $businessName ?? 'Dawood Provision' }}</div>
    <div>{{ $businessAddress ?? 'Singapore' }}</div>
    @if(!empty($businessPhone))<div>{{ $businessPhone }}</div>@endif
</div>
<div class="line"></div>
<div>
    <div><span class="bold">Order:</span> #{{ $order->display_id ?? $order->id }}</div>
    <div><span class="bold">Date:</span> {{ optional($order->created_at)->format('d/m/Y H:i') }}</div>
    @if($order->store)<div><span class="bold">Store:</span> {{ $order->store->name }}</div>@endif
    <div><span class="bold">Customer:</span> {{ trim(($order->customer?->f_name ?? '') . ' ' . ($order->customer?->l_name ?? '')) ?: 'Walk-in' }}</div>
    <div><span class="bold">Pay:</span> {{ strtoupper(str_replace('_', ' ', (string) $order->payment_method)) }} ({{ strtoupper((string) $order->payment_status) }})</div>
</div>
<div class="line"></div>
<table>
    <thead>
        <tr>
            <th>Item</th>
            <th class="num">Qty</th>
            <th class="num">Amt</th>
        </tr>
    </thead>
    <tbody>
        @foreach($order->details as $detail)
            @php
                $meta = json_decode((string) $detail->item_details, true);
                $name = $meta['name'] ?? $detail->item?->name ?? ('Item #' . $detail->item_id);
                $amt = $detail->is_free_item ? 0.0 : ((float) $detail->price * (int) $detail->quantity + (float) $detail->total_add_on_price - (float) $detail->discount_on_item * (int) $detail->quantity);
            @endphp
            <tr>
                <td>{{ $name }}@if($detail->variant) ({{ $detail->variant }})@endif</td>
                <td class="num">{{ $detail->quantity }}</td>
                <td class="num">{{ $currency }}{{ number_format(max(0, $amt), 2) }}</td>
            </tr>
        @endforeach
    </tbody>
</table>
<div class="line"></div>
<table>
    <tr>
        <td>Tax</td>
        <td class="num">{{ $currency }}{{ number_format((float) $order->total_tax_amount, 2) }}</td>
    </tr>
    @if((float) $order->delivery_charge > 0)
        <tr>
            <td>Delivery</td>
            <td class="num">{{ $currency }}{{ number_format((float) $order->delivery_charge, 2) }}</td>
        </tr>
    @endif
    @if((float) $order->additional_charge > 0)
        <tr>
            <td>Platform Fee</td>
            <td class="num">{{ $currency }}{{ number_format((float) $order->additional_charge, 2) }}</td>
        </tr>
    @endif
    <tr class="total-row">
        <td>TOTAL</td>
        <td class="num">{{ $currency }}{{ number_format((float) $order->order_amount, 2) }}</td>
    </tr>
</table>
<div class="line"></div>
<div class="center">Thank you for your order!</div>
</body>
</html>
