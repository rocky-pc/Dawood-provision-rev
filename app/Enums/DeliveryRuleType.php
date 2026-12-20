<?php

namespace App\Enums;

enum DeliveryRuleType: string
{
    case DISTANCE_WISE = 'distance_wise';
    case AREA_WISE = 'area_wise';
    case ZIP_CODE_WISE = 'zip_code_wise';
    case FIXED_AMOUNT = 'fixed_amount';
}
