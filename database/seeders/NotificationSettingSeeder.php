<?php

namespace Database\Seeders;

use App\Models\NotificationSetting;
use Illuminate\Database\Seeder;

class NotificationSettingSeeder extends Seeder
{
    public function run(): void
    {
        $rows = [
            // Admin gates
            ['type' => 'admin', 'key' => 'forget_password', 'title' => 'Forgot Password', 'sub_title' => 'Send notification on admin forget password', 'mail_status' => 'active', 'sms_status' => 'active', 'push_notification_status' => 'disable'],
            ['type' => 'admin', 'key' => 'store_self_registration', 'title' => 'Store Self Registration', 'sub_title' => 'Send notification on new store registration', 'mail_status' => 'active', 'sms_status' => 'disable', 'push_notification_status' => 'disable'],
            ['type' => 'admin', 'key' => 'deliveryman_self_registration', 'title' => 'Deliveryman Self Registration', 'sub_title' => 'Send notification on new deliveryman registration', 'mail_status' => 'active', 'sms_status' => 'disable', 'push_notification_status' => 'disable'],
            ['type' => 'admin', 'key' => 'withdraw_request', 'title' => 'Withdraw Request', 'sub_title' => 'Send notification on new withdraw request', 'mail_status' => 'active', 'sms_status' => 'disable', 'push_notification_status' => 'disable'],
            ['type' => 'admin', 'key' => 'order_refund_request', 'title' => 'Order Refund Request', 'sub_title' => 'Send notification on order refund request', 'mail_status' => 'active', 'sms_status' => 'disable', 'push_notification_status' => 'disable'],
            ['type' => 'admin', 'key' => 'campaign_join_request', 'title' => 'Campaign Join Request', 'sub_title' => 'Send notification on store campaign join request', 'mail_status' => 'active', 'sms_status' => 'disable', 'push_notification_status' => 'disable'],
            ['type' => 'admin', 'key' => 'advertisement_add', 'title' => 'Advertisement Add', 'sub_title' => 'Send notification on new advertisement submission', 'mail_status' => 'active', 'sms_status' => 'disable', 'push_notification_status' => 'disable'],

            // Vendor / Store gates
            ['type' => 'store', 'key' => 'store_registration', 'title' => 'Store Registration', 'sub_title' => 'Send notification when store registration is submitted', 'mail_status' => 'active', 'sms_status' => 'disable', 'push_notification_status' => 'disable'],
            ['type' => 'store', 'key' => 'store_registration_approval', 'title' => 'Store Registration Approval', 'sub_title' => 'Send notification when store registration is approved', 'mail_status' => 'active', 'sms_status' => 'disable', 'push_notification_status' => 'disable'],
            ['type' => 'store', 'key' => 'store_registration_deny', 'title' => 'Store Registration Deny', 'sub_title' => 'Send notification when store registration is denied', 'mail_status' => 'active', 'sms_status' => 'disable', 'push_notification_status' => 'disable'],
            ['type' => 'store', 'key' => 'store_account_block', 'title' => 'Store Account Block', 'sub_title' => 'Send notification when store account is suspended', 'mail_status' => 'active', 'sms_status' => 'disable', 'push_notification_status' => 'active'],
            ['type' => 'store', 'key' => 'store_account_unblock', 'title' => 'Store Account Unblock', 'sub_title' => 'Send notification when store account is reactivated', 'mail_status' => 'active', 'sms_status' => 'disable', 'push_notification_status' => 'active'],
            ['type' => 'store', 'key' => 'store_withdraw_approve', 'title' => 'Store Withdraw Approve', 'sub_title' => 'Send notification when store withdrawal is approved', 'mail_status' => 'active', 'sms_status' => 'disable', 'push_notification_status' => 'active'],
            ['type' => 'store', 'key' => 'store_withdraw_rejaction', 'title' => 'Store Withdraw Rejection', 'sub_title' => 'Send notification when store withdrawal is rejected', 'mail_status' => 'active', 'sms_status' => 'disable', 'push_notification_status' => 'active'],
            ['type' => 'store', 'key' => 'store_order_notification', 'title' => 'Store Order Notification', 'sub_title' => 'Send notification to store on order updates', 'mail_status' => 'disable', 'sms_status' => 'disable', 'push_notification_status' => 'active'],
            ['type' => 'store', 'key' => 'store_product_approve', 'title' => 'Store Product Approve', 'sub_title' => 'Send notification when a store product is approved', 'mail_status' => 'active', 'sms_status' => 'disable', 'push_notification_status' => 'active'],
            ['type' => 'store', 'key' => 'store_product_reject', 'title' => 'Store Product Reject', 'sub_title' => 'Send notification when a store product is rejected', 'mail_status' => 'active', 'sms_status' => 'disable', 'push_notification_status' => 'active'],
            ['type' => 'store', 'key' => 'store_subscription_success', 'title' => 'Store Subscription Success', 'sub_title' => 'Send notification on store subscription activation', 'mail_status' => 'active', 'sms_status' => 'disable', 'push_notification_status' => 'active'],

            // Customer gates
            ['type' => 'customer', 'key' => 'customer_registration', 'title' => 'Customer Registration', 'sub_title' => 'Send notification on customer registration', 'mail_status' => 'active', 'sms_status' => 'disable', 'push_notification_status' => 'disable'],
            ['type' => 'customer', 'key' => 'customer_order_notification', 'title' => 'Customer Order Notification', 'sub_title' => 'Send notification to customer on order status changes', 'mail_status' => 'active', 'sms_status' => 'disable', 'push_notification_status' => 'active'],
            ['type' => 'customer', 'key' => 'customer_delivery_verification', 'title' => 'Customer Delivery Verification', 'sub_title' => 'Send delivery verification OTP to customer', 'mail_status' => 'active', 'sms_status' => 'disable', 'push_notification_status' => 'active'],
            ['type' => 'customer', 'key' => 'customer_refund_request_approval', 'title' => 'Customer Refund Request Approval', 'sub_title' => 'Send notification on refund request approval', 'mail_status' => 'active', 'sms_status' => 'disable', 'push_notification_status' => 'active'],
            ['type' => 'customer', 'key' => 'customer_refund_request_rejaction', 'title' => 'Customer Refund Request Rejection', 'sub_title' => 'Send notification on refund request rejection', 'mail_status' => 'active', 'sms_status' => 'disable', 'push_notification_status' => 'active'],
            ['type' => 'customer', 'key' => 'customer_add_fund_to_wallet', 'title' => 'Customer Add Fund to Wallet', 'sub_title' => 'Send notification when funds are added to customer wallet', 'mail_status' => 'active', 'sms_status' => 'disable', 'push_notification_status' => 'active'],
            ['type' => 'customer', 'key' => 'customer_offline_payment_approve', 'title' => 'Customer Offline Payment Approve', 'sub_title' => 'Send notification when offline payment is approved', 'mail_status' => 'active', 'sms_status' => 'disable', 'push_notification_status' => 'active'],
            ['type' => 'customer', 'key' => 'customer_offline_payment_deny', 'title' => 'Customer Offline Payment Deny', 'sub_title' => 'Send notification when offline payment is denied', 'mail_status' => 'active', 'sms_status' => 'disable', 'push_notification_status' => 'active'],
            ['type' => 'customer', 'key' => 'customer_account_block', 'title' => 'Customer Account Block', 'sub_title' => 'Send notification when customer account is blocked', 'mail_status' => 'active', 'sms_status' => 'disable', 'push_notification_status' => 'active'],
            ['type' => 'customer', 'key' => 'customer_account_unblock', 'title' => 'Customer Account Unblock', 'sub_title' => 'Send notification when customer account is unblocked', 'mail_status' => 'active', 'sms_status' => 'disable', 'push_notification_status' => 'active'],
            ['type' => 'customer', 'key' => 'customer_loyalty_point_earning', 'title' => 'Customer Loyalty Point Earning', 'sub_title' => 'Send notification when customer earns loyalty points', 'mail_status' => 'disable', 'sms_status' => 'disable', 'push_notification_status' => 'active'],
            ['type' => 'customer', 'key' => 'customer_cashback', 'title' => 'Customer Cashback', 'sub_title' => 'Send notification when customer receives cashback', 'mail_status' => 'disable', 'sms_status' => 'disable', 'push_notification_status' => 'active'],

            // Panel-managed deliveryman gates (disabled push/app-only where applicable)
            ['type' => 'deliveryman', 'key' => 'deliveryman_order_assign_unassign', 'title' => 'Deliveryman Order Assign or Unassign', 'sub_title' => 'Record assignment gate for panel-managed couriers', 'mail_status' => 'disable', 'sms_status' => 'disable', 'push_notification_status' => 'active'],
            ['type' => 'deliveryman', 'key' => 'deliveryman_collect_cash', 'title' => 'Deliveryman Collect Cash', 'sub_title' => 'Send notification on COD cash collection settlement', 'mail_status' => 'active', 'sms_status' => 'disable', 'push_notification_status' => 'disable'],
        ];

        foreach ($rows as $row) {
            NotificationSetting::query()->updateOrCreate(
                [
                    'type' => $row['type'],
                    'key' => $row['key'],
                    'module_type' => 'all',
                ],
                [
                    'title' => $row['title'],
                    'sub_title' => $row['sub_title'],
                    'mail_status' => $row['mail_status'],
                    'sms_status' => $row['sms_status'],
                    'push_notification_status' => $row['push_notification_status'],
                ]
            );
        }
    }
}
