<?php

namespace App\Enums;

enum OrderStatus: string
{
    case PENDING = 'pending';
    case CONFIRMED = 'confirmed';
    case ACCEPTED = 'accepted';
    case PROCESSING = 'processing';
    case HANDOVER = 'handover';
    case PICKED_UP = 'picked_up';
    case DELIVERED = 'delivered';
    case CANCELED = 'canceled';
    case FAILED = 'failed';
    case REFUND_REQUESTED = 'refund_requested';
    case REFUNDED = 'refunded';
    case REFUND_REQUEST_CANCELED = 'refund_request_canceled';
    case RETURNED = 'returned';

    public function isTerminal(): bool
    {
        return in_array($this, [self::REFUNDED, self::RETURNED], true);
    }

    public function isFinished(): bool
    {
        return in_array($this, [
            self::DELIVERED,
            self::CANCELED,
            self::FAILED,
            self::REFUNDED,
            self::REFUND_REQUESTED,
            self::REFUND_REQUEST_CANCELED,
            self::RETURNED,
        ], true);
    }
}
