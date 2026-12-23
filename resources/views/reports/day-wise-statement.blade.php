<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <title>Transaction Statement #{{ $transaction->order_id }}</title>
    <style>
        body { font-family: DejaVu Sans, sans-serif; font-size: 12px; color: #1f2937; margin: 24px; }
        .header { display: table; width: 100%; border-bottom: 2px solid #0f766e; padding-bottom: 12px; margin-bottom: 16px; }
        .header-left, .header-right { display: table-cell; vertical-align: top; }
        .header-right { text-align: right; }
        h1 { font-size: 18px; margin: 0 0 4px; color: #0f766e; }
        .muted { color: #6b7280; font-size: 11px; }
        .grid { display: table; width: 100%; margin-bottom: 16px; }
        .col { display: table-cell; width: 50%; vertical-align: top; padding-right: 12px; }
        table.items { width: 100%; border-collapse: collapse; margin-top: 10px; }
        table.items th { background: #0f766e; color: #ffffff; text-align: left; padding: 8px; font-size: 11px; text-transform: uppercase; }
        table.items td { padding: 8px; border-bottom: 1px solid #e5e7eb; }
        .num { text-align: right; }
        .footer { margin-top: 28px; text-align: center; font-size: 11px; color: #6b7280; border-top: 1px solid #e5e7eb; padding-top: 10px; }
    </style>
</head>
<body>
@php
    $currency = $currencySymbol ?? 'S$';
    $order = $transaction->order;
    $address = is_string($order?->delivery_address)
        ? json_decode($order->delivery_address, true)
        : (is_array($order?->delivery_address) ? $order->delivery_address : []);
    $customerName = trim(($order?->customer?->f_name ?? '') . ' ' . ($order?->customer?->l_name ?? ''))
        ?: ($address['contact_person_name'] ?? 'Walk-in Customer');
    $netAdminIncome = round((float) $transaction->admin_commission, 2);
    $netStoreIncome = round((float) $transaction->store_amount - ($order?->order_type === 'parcel' ? 0.0 : (float) $transaction->tax), 2);
@endphp

<div class="header">
    <div class="header-left">
        <h1>{{ $businessName ?? 'Dawood Provision' }}</h1>
        <div class="muted">Order Transaction Statement</div>
        @if(!empty($businessAddress))<div class="muted">{{ $businessAddress }}</div>@endif
    </div>
    <div class="header-right">
        <div style="font-size: 15px; font-weight: bold;">STATEMENT #{{ $transaction->order_id }}</div>
        <div class="muted">Transaction ID: {{ $transaction->id }}</div>
        <div class="muted">Generated: {{ now()->format('d M Y, H:i') }}</div>
        <div class="muted">Status: {{ $transaction->status ? ucfirst(str_replace('_', ' ', $transaction->status)) : 'Completed' }}</div>
    </div>
</div>

<div class="grid">
    <div class="col">
        <strong>Order &amp; Merchant Details</strong><br>
        <div class="muted">Order Date: {{ optional($order?->created_at ?? $transaction->created_at)->format('d M Y, H:i') }}</div>
        <div class="muted">Store: {{ $transaction->store?->name ?? $order?->store?->name ?? 'N/A (Parcel / Platform)' }}</div>
        <div class="muted">Customer: {{ $customerName }}</div>
        <div class="muted">Zone: {{ $transaction->zone?->name ?? 'N/A' }} | Module: {{ $transaction->module?->module_name ?? 'N/A' }}</div>
    </div>
    <div class="col" style="text-align: right;">
        <strong>Settlement &amp; Logistics</strong><br>
        <div class="muted">Received By: {{ ucfirst((string) $transaction->received_by) }}</div>
        <div class="muted">Payment Method: {{ ucwords(str_replace('_', ' ', (string) ($order?->payment_method ?? 'digital_payment'))) }}</div>
        <div class="muted">Deliveryman: {{ $transaction->delivery_man?->full_name ?: 'Unassigned' }}</div>
    </div>
</div>

<table class="items">
    <thead>
        <tr>
            <th>#</th>
            <th>Line Item / Breakdown</th>
            <th class="num">Amount ({{ $currency }})</th>
        </tr>
    </thead>
    <tbody>
        <tr><td>1</td><td>Order Total Amount</td><td class="num">{{ $currency }}{{ number_format((float) $transaction->order_amount, 2) }}</td></tr>
        <tr><td>2</td><td>Tax / GST</td><td class="num">{{ $currency }}{{ number_format((float) $transaction->tax, 2) }}</td></tr>
        <tr><td>3</td><td>Delivery Charge</td><td class="num">{{ $currency }}{{ number_format((float) $transaction->delivery_charge, 2) }}</td></tr>
        <tr><td>4</td><td>Deliveryman Commission</td><td class="num">{{ $currency }}{{ number_format((float) $transaction->original_delivery_charge, 2) }}</td></tr>
        <tr><td>5</td><td>Delivery Fee Commission (Admin)</td><td class="num">{{ $currency }}{{ number_format((float) $transaction->delivery_fee_comission, 2) }}</td></tr>
        <tr><td>6</td><td>Deliveryman Tips</td><td class="num">{{ $currency }}{{ number_format((float) $transaction->dm_tips, 2) }}</td></tr>
        <tr><td>7</td><td>Platform / Additional Charge</td><td class="num">{{ $currency }}{{ number_format((float) $transaction->additional_charge, 2) }}</td></tr>
        <tr><td>8</td><td>Extra Packaging Amount</td><td class="num">{{ $currency }}{{ number_format((float) $transaction->extra_packaging_amount, 2) }}</td></tr>
        <tr><td>9</td><td>Admin Expense / Subsidies</td><td class="num">{{ $currency }}{{ number_format((float) $transaction->admin_expense, 2) }}</td></tr>
        <tr><td>10</td><td>Store Expense / Discounts</td><td class="num">{{ $currency }}{{ number_format((float) $transaction->store_expense, 2) }}</td></tr>
        <tr><td>11</td><td>Admin Commission (Net)</td><td class="num"><strong>{{ $currency }}{{ number_format($netAdminIncome, 2) }}</strong></td></tr>
        <tr><td>12</td><td>Store Receivable Amount</td><td class="num"><strong>{{ $currency }}{{ number_format((float) $transaction->store_amount, 2) }}</strong></td></tr>
        <tr><td>13</td><td>Store Net Income (Excl. Tax)</td><td class="num"><strong>{{ $currency }}{{ number_format($netStoreIncome, 2) }}</strong></td></tr>
    </tbody>
</table>

<div class="footer">
    {{ $businessName ?? 'Dawood Provision' }} &bull; {{ $businessEmail ?? 'support@dawoodprovision.com' }} &bull; {{ $businessPhone ?? '' }}
</div>
</body>
</html>
