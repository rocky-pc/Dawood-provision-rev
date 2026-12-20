<?php

namespace Database\Seeders;

use App\Models\EmailTemplate;
use Illuminate\Database\Seeder;

class EmailTemplateSeeder extends Seeder
{
    public function run(): void
    {
        $copyright = '© ' . date('Y') . ' Dawood Provision Pte Ltd. All rights reserved.';
        $footer = 'Questions? Contact Dawood Provision Singapore at 137 Potong Pasir Avenue 3, #01-146, Singapore 350137.';

        $templates = [
            // Admin templates
            [
                'type' => 'admin',
                'email_type' => 'forget_password',
                'email_template' => '5',
                'title' => 'Admin Password Reset Request',
                'body' => '<p>A password reset has been requested for <strong>{userName}</strong>.</p>',
                'button_name' => 'Reset Password',
            ],
            [
                'type' => 'admin',
                'email_type' => 'store_registration',
                'email_template' => '1',
                'title' => 'New Store Registration Request',
                'body' => '<p>A new store <strong>{storeName}</strong> has submitted a registration request for review.</p>',
                'button_name' => 'Review Request',
            ],
            [
                'type' => 'admin',
                'email_type' => 'dm_registration',
                'email_template' => '1',
                'title' => 'New Deliveryman Registration Request',
                'body' => '<p>A new deliveryman <strong>{deliveryManName}</strong> has registered for approval.</p>',
                'button_name' => 'Review Request',
            ],
            [
                'type' => 'admin',
                'email_type' => 'withdraw_request',
                'email_template' => '6',
                'title' => 'New Withdraw Request',
                'body' => '<p>Store <strong>{storeName}</strong> submitted a new withdrawal request.</p>',
                'button_name' => 'Review Request',
            ],
            [
                'type' => 'admin',
                'email_type' => 'refund_request',
                'email_template' => '2',
                'title' => 'New Order Refund Request',
                'body' => '<p>Customer <strong>{userName}</strong> requested a refund for order <strong>#{orderId}</strong>.</p>',
                'button_name' => 'Review Refund',
            ],

            // Store / Vendor templates
            [
                'type' => 'store',
                'email_type' => 'registration',
                'email_template' => '5',
                'title' => 'Store Registration Received',
                'body' => '<p>Thank you for registering with Dawood Provision. Your store application is under review.</p>',
                'button_name' => '',
            ],
            [
                'type' => 'store',
                'email_type' => 'approve',
                'email_template' => '5',
                'title' => 'Store Registration Approved',
                'body' => '<p>Congratulations! Your store <strong>{storeName}</strong> has been approved by Dawood Provision Admin.</p>',
                'button_name' => 'Open Vendor Panel',
            ],
            [
                'type' => 'store',
                'email_type' => 'deny',
                'email_template' => '5',
                'title' => 'Store Registration Declined',
                'body' => '<p>Your store registration request could not be approved at this time. Please contact support for details.</p>',
                'button_name' => '',
            ],
            [
                'type' => 'store',
                'email_type' => 'withdraw_approve',
                'email_template' => '6',
                'title' => 'Withdrawal Request Approved',
                'body' => '<p>Your withdrawal request has been approved and processed to your designated bank account.</p>',
                'button_name' => 'View Payout',
            ],
            [
                'type' => 'store',
                'email_type' => 'withdraw_deny',
                'email_template' => '6',
                'title' => 'Withdrawal Request Rejected',
                'body' => '<p>Your withdrawal request was rejected. Please review the transaction note in your vendor panel.</p>',
                'button_name' => 'See Details',
            ],

            // Customer templates
            [
                'type' => 'user',
                'email_type' => 'registration',
                'email_template' => '5',
                'title' => 'Welcome to Dawood Provision',
                'body' => '<p>Hi <strong>{userName}</strong>, your Dawood Provision Singapore account is now active.</p>',
                'button_name' => 'Shop Now',
            ],
            [
                'type' => 'user',
                'email_type' => 'registration_otp',
                'email_template' => '4',
                'title' => 'Verify Your Registration OTP',
                'body' => '<p>Use this one-time verification code to complete your Dawood Provision signup.</p>',
                'button_name' => '',
            ],
            [
                'type' => 'user',
                'email_type' => 'login_otp',
                'email_template' => '4',
                'title' => 'Your Login Verification OTP',
                'body' => '<p>Use this one-time verification code to sign in to your Dawood Provision account.</p>',
                'button_name' => '',
            ],
            [
                'type' => 'user',
                'email_type' => 'new_order',
                'email_template' => '3',
                'title' => 'Order Confirmation - Dawood Provision',
                'body' => '<p>Hi <strong>{userName}</strong>, thank you for your order <strong>#{orderId}</strong>.</p>',
                'button_name' => 'Track Order',
            ],
            [
                'type' => 'user',
                'email_type' => 'order_verification',
                'email_template' => '4',
                'title' => 'Delivery Verification OTP',
                'body' => '<p>Share your delivery OTP with the courier upon arrival to complete your order.</p>',
                'button_name' => '',
            ],
            [
                'type' => 'user',
                'email_type' => 'refund_order',
                'email_template' => '9',
                'title' => 'Refund Processed',
                'body' => '<p>Hi <strong>{userName}</strong>, your refund for order <strong>#{orderId}</strong> has been processed.</p>',
                'button_name' => '',
            ],
            [
                'type' => 'user',
                'email_type' => 'refund_request_deny',
                'email_template' => '8',
                'title' => 'Refund Request Declined',
                'body' => '<p>Your refund request for order <strong>#{orderId}</strong> was declined. Please contact support for details.</p>',
                'button_name' => '',
            ],
            [
                'type' => 'user',
                'email_type' => 'add_fund',
                'email_template' => '6',
                'title' => 'Wallet Credit Added',
                'body' => '<p>Dear <strong>{userName}</strong>, funds have been credited to your Dawood Provision wallet.</p>',
                'button_name' => 'View Wallet',
            ],
            [
                'type' => 'user',
                'email_type' => 'forget_password',
                'email_template' => '4',
                'title' => 'Reset Your Password',
                'body' => '<p>Use the verification OTP to reset your Dawood Provision account password.</p>',
                'button_name' => '',
            ],
        ];

        foreach ($templates as $tpl) {
            EmailTemplate::query()->updateOrCreate(
                [
                    'type' => $tpl['type'],
                    'email_type' => $tpl['email_type'],
                ],
                [
                    'title' => $tpl['title'],
                    'body' => $tpl['body'],
                    'button_name' => $tpl['button_name'],
                    'button_url' => '',
                    'footer_text' => $footer,
                    'copyright_text' => $copyright,
                    'email_template' => $tpl['email_template'],
                    'privacy' => true,
                    'refund' => true,
                    'cancelation' => true,
                    'contact' => true,
                    'facebook' => true,
                    'instagram' => true,
                    'twitter' => false,
                    'linkedin' => false,
                    'pinterest' => false,
                    'status' => true,
                ]
            );
        }
    }
}
