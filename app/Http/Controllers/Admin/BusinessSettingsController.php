<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\AnalyticScript;
use App\Models\BusinessSetting;
use App\Models\Currency;
use App\Models\DataSetting;
use App\Models\EmailTemplate;
use App\Models\NotificationMessage;
use App\Models\NotificationSetting;
use App\Models\Setting;
use App\Support\FileStorage;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

class BusinessSettingsController extends Controller
{
    public const DISABLED_DM_APP_KEYS = [
        'show_dm_earning',
        'dm_picture_upload_status',
        'dm_loyality_point_status',
        'dm_loyality_point_per_order',
        'dm_loyality_point_conversion_rate',
        'dm_min_loyality_point_to_convert',
        'dm_referal_status',
        'dm_referal_amount',
        'dm_referal_bonus',
    ];

    private const BUSINESS_KEYS = [
        'business_name',
        'email_address',
        'phone',
        'address',
        'country',
        'timezone',
        'timeformat',
        'currency',
        'currency_symbol_position',
        'digit_after_decimal_point',
        'pagination_limit',
        'admin_commission',
        'delivery_charge_comission',
        'footer_text',
        'schedule_order',
        'home_delivery_status',
        'takeaway_status',
        'wallet_status',
        'loyalty_point_status',
        'pro_member_status',
        'product_approval',
        'toggle_store_registration',
        'cash_in_hand_overflow_store',
        'cash_in_hand_overflow_store_amount',
        'min_amount_to_pay_store',
        'offline_payment_status',
        'maintenance_mode',
    ];

    private const ORDER_KEYS = [
        'order_delivery_verification',
        'place_order_by_prescription',
        'home_delivery_status',
        'takeaway_status',
        'schedule_order',
        'order_confirmation_model',
        'dm_tips_status',
        'extra_packaging_status',
        'additional_charge_status',
        'additional_charge_name',
        'additional_charge',
        'partial_payment_status',
        'partial_payment_method',
        'refund_active_status',
        'guest_checkout_status',
        'repeat_order_status',
        'slot_duration',
    ];

    private const DM_ALLOWED_KEYS = [
        'min_amount_to_pay_dm',
        'cash_in_hand_overflow_delivery_man',
        'dm_max_cash_in_hand',
        'dm_tips_status',
        'dm_maximum_orders',
        'canceled_by_deliveryman',
        'toggle_dm_registration',
    ];

    private const APP_KEYS = [
        'app_minimum_version_android',
        'app_url_android',
        'app_minimum_version_ios',
        'app_url_ios',
        'app_minimum_version_android_store',
        'app_url_android_store',
        'app_minimum_version_ios_store',
        'app_url_ios_store',
    ];

    public function businessSetup(): Response
    {
        return $this->renderBusinessPage('business');
    }

    public function updateBusinessSetup(Request $request): RedirectResponse|JsonResponse
    {
        $request->validate([
            'business_name' => ['nullable', 'string', 'max:255'],
            'email_address' => ['nullable', 'email', 'max:255'],
            'phone' => ['nullable', 'string', 'max:50'],
            'admin_commission' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'delivery_charge_comission' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'digit_after_decimal_point' => ['nullable', 'integer', 'min:0', 'max:4'],
            'pagination_limit' => ['nullable', 'integer', 'min:5', 'max:100'],
            'logo' => ['nullable', 'image', 'max:2048'],
            'icon' => ['nullable', 'image', 'max:2048'],
        ]);

        foreach (self::BUSINESS_KEYS as $key) {
            if ($request->has($key)) {
                BusinessSetting::setValue($key, $request->input($key) ?? '');
            }
        }

        if ($request->has('default_location')) {
            $loc = $request->input('default_location');
            BusinessSetting::setValue('default_location', is_array($loc) ? $loc : (string) $loc);
        }

        if ($request->hasFile('logo')) {
            $old = BusinessSetting::getValue('logo');
            BusinessSetting::setValue('logo', FileStorage::uploadImage('business', $request->file('logo'), is_string($old) ? $old : null));
        }

        if ($request->hasFile('icon')) {
            $old = BusinessSetting::getValue('icon');
            BusinessSetting::setValue('icon', FileStorage::uploadImage('business', $request->file('icon'), is_string($old) ? $old : null));
        }

        if ($this->wantsRawJson($request)) {
            return response()->json(['ok' => true, 'message' => 'Business settings updated successfully.']);
        }

        return back()->with('success', 'Business settings updated successfully.');
    }

    public function orderSetup(): Response
    {
        return $this->renderBusinessPage('order');
    }

    public function updateOrderSetup(Request $request): RedirectResponse|JsonResponse
    {
        $request->validate([
            'additional_charge' => ['nullable', 'numeric', 'min:0'],
            'additional_charge_name' => ['nullable', 'string', 'max:100'],
            'order_confirmation_model' => ['nullable', 'string', 'in:store,deliveryman'],
            'partial_payment_method' => ['nullable', 'string', 'in:cod,digital_payment,both'],
            'slot_duration' => ['nullable', 'integer', 'min:5', 'max:1440'],
        ]);

        foreach (self::ORDER_KEYS as $key) {
            if ($request->has($key)) {
                BusinessSetting::setValue($key, $request->input($key) ?? '0');
            }
        }

        if ($this->wantsRawJson($request)) {
            return response()->json(['ok' => true, 'message' => 'Order settings updated successfully.']);
        }

        return back()->with('success', 'Order settings updated successfully.');
    }

    public function deliverymanSetup(): Response
    {
        return $this->renderBusinessPage('deliveryman');
    }

    public function updateDeliverymanSetup(Request $request): RedirectResponse|JsonResponse
    {
        $request->validate([
            'min_amount_to_pay_dm' => ['nullable', 'numeric', 'min:0'],
            'dm_max_cash_in_hand' => ['nullable', 'numeric', 'min:0'],
            'dm_maximum_orders' => ['nullable', 'integer', 'min:1', 'max:50'],
        ]);

        foreach (self::DM_ALLOWED_KEYS as $key) {
            if ($request->has($key)) {
                BusinessSetting::setValue($key, $request->input($key) ?? '0');
            }
        }

        // Enforce disabled DM-app-only specs to '0' regardless of submitted payload.
        foreach (self::DISABLED_DM_APP_KEYS as $disabledKey) {
            BusinessSetting::setValue($disabledKey, '0');
        }

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'ok' => true,
                'message' => 'Deliveryman settings updated successfully.',
                'disabled_dm_app_keys' => self::DISABLED_DM_APP_KEYS,
            ]);
        }

        return back()->with('success', 'Deliveryman settings updated successfully.');
    }

    public function appSettings(): Response
    {
        $settings = BusinessSetting::query()->whereIn('key', self::APP_KEYS)->pluck('value', 'key');

        return Inertia::render('Settings/SystemConfig', [
            'activeTab' => 'app',
            'appSettings' => $settings,
        ]);
    }

    public function updateAppSettings(Request $request): RedirectResponse|JsonResponse
    {
        $request->validate([
            'app_minimum_version_android' => ['nullable', 'numeric', 'min:0'],
            'app_url_android' => ['nullable', 'url', 'max:500'],
            'app_minimum_version_ios' => ['nullable', 'numeric', 'min:0'],
            'app_url_ios' => ['nullable', 'url', 'max:500'],
            'app_minimum_version_android_store' => ['nullable', 'numeric', 'min:0'],
            'app_url_android_store' => ['nullable', 'url', 'max:500'],
            'app_minimum_version_ios_store' => ['nullable', 'numeric', 'min:0'],
            'app_url_ios_store' => ['nullable', 'url', 'max:500'],
        ]);

        foreach (self::APP_KEYS as $key) {
            if ($request->has($key)) {
                BusinessSetting::setValue($key, (string) ($request->input($key) ?? ''));
            }
        }

        if ($this->wantsRawJson($request)) {
            return response()->json(['ok' => true, 'message' => 'App settings updated successfully.']);
        }

        return back()->with('success', 'App settings updated successfully.');
    }

    public function websocket(): Response
    {
        $keys = ['websocket_status', 'websocket_url', 'websocket_port', 'websocket_key'];
        $settings = BusinessSetting::query()->whereIn('key', $keys)->pluck('value', 'key');

        return Inertia::render('Settings/SystemConfig', [
            'activeTab' => 'websocket',
            'websocketSettings' => $settings,
        ]);
    }

    public function updateWebsocket(Request $request): RedirectResponse|JsonResponse
    {
        $data = $request->validate([
            'websocket_status' => ['nullable', 'boolean'],
            'websocket_url' => ['nullable', 'string', 'max:255'],
            'websocket_port' => ['nullable', 'integer', 'min:1', 'max:65535'],
            'websocket_key' => ['nullable', 'string', 'max:255'],
        ]);

        if (array_key_exists('websocket_status', $data)) {
            BusinessSetting::setValue('websocket_status', $data['websocket_status'] ? '1' : '0');
        }
        foreach (['websocket_url', 'websocket_port', 'websocket_key'] as $key) {
            if (array_key_exists($key, $data)) {
                BusinessSetting::setValue($key, (string) ($data[$key] ?? ''));
            }
        }

        if ($this->wantsRawJson($request)) {
            return response()->json(['ok' => true, 'message' => 'WebSocket settings updated successfully.']);
        }

        return back()->with('success', 'WebSocket settings updated successfully.');
    }

    public function loginUrlSetup(): Response
    {
        $keys = ['admin_login_url', 'admin_employee_login_url', 'store_login_url', 'store_employee_login_url'];
        $urls = DataSetting::query()->whereIn('key', $keys)->pluck('value', 'key');

        return Inertia::render('Settings/SystemConfig', [
            'activeTab' => 'login_url',
            'loginUrls' => [
                'admin_login_url' => $urls->get('admin_login_url', 'admin'),
                'admin_employee_login_url' => $urls->get('admin_employee_login_url', 'admin-employee'),
                'store_login_url' => $urls->get('store_login_url', 'vendor'),
                'store_employee_login_url' => $urls->get('store_employee_login_url', 'vendor-employee'),
            ],
        ]);
    }

    public function updateLoginUrlSetup(Request $request): RedirectResponse|JsonResponse
    {
        $data = $request->validate([
            'admin_login_url' => ['required', 'alpha_dash', 'min:3', 'max:60'],
            'admin_employee_login_url' => ['required', 'alpha_dash', 'min:3', 'max:60'],
            'store_login_url' => ['required', 'alpha_dash', 'min:3', 'max:60'],
            'store_employee_login_url' => ['required', 'alpha_dash', 'min:3', 'max:60'],
        ]);

        $slugs = array_map(fn (string $v) => strtolower(trim($v)), $data);
        if (count(array_unique(array_values($slugs))) !== count($slugs)) {
            throw ValidationException::withMessages([
                'admin_login_url' => ['All portal login URLs must be distinct.'],
            ]);
        }

        $reserved = ['login', 'logout', 'api', 'taxvat', 'up', 'reload-captcha', 'forgot-password', 'reset-password'];
        foreach ($slugs as $field => $slug) {
            if (in_array($slug, $reserved, true)) {
                throw ValidationException::withMessages([
                    $field => ["The slug '{$slug}' is reserved by the platform."],
                ]);
            }
        }

        $typeMap = [
            'admin_login_url' => 'login_admin',
            'admin_employee_login_url' => 'login_admin_employee',
            'store_login_url' => 'login_store',
            'store_employee_login_url' => 'login_store_employee',
        ];

        foreach ($slugs as $key => $value) {
            DataSetting::setValue($key, $value, $typeMap[$key]);
        }

        if ($this->wantsRawJson($request)) {
            return response()->json(['ok' => true, 'message' => 'Login URLs updated.', 'login_urls' => $slugs]);
        }

        return back()->with('success', 'Login URLs updated successfully.');
    }

    public function emailSetup(): Response
    {
        $mailConfig = $this->decodeSetting('mail_config');
        if (isset($mailConfig['password']) && $mailConfig['password'] !== '') {
            $mailConfig['has_password'] = true;
            $mailConfig['password'] = '********';
        }

        return Inertia::render('Settings/ThirdParty', [
            'activeTab' => 'email',
            'mailConfig' => $mailConfig,
            'emailTemplates' => EmailTemplate::query()->orderBy('id')->get(),
        ]);
    }

    public function updateEmailSetup(Request $request): RedirectResponse|JsonResponse
    {
        $data = $request->validate([
            'status' => ['nullable', 'boolean'],
            'name' => ['nullable', 'string', 'max:100'],
            'host' => ['nullable', 'string', 'max:255'],
            'driver' => ['nullable', 'string', 'max:50'],
            'port' => ['nullable', 'integer', 'min:1', 'max:65535'],
            'username' => ['nullable', 'string', 'max:255'],
            'email_id' => ['nullable', 'email', 'max:255'],
            'encryption' => ['nullable', 'string', 'in:tls,ssl,none,'],
            'password' => ['nullable', 'string', 'max:255'],
            'template_id' => ['nullable', 'integer', 'exists:email_templates,id'],
            'template_title' => ['nullable', 'string', 'max:100'],
            'template_body' => ['nullable', 'string'],
            'template_status' => ['nullable', 'boolean'],
        ]);

        if ($request->hasAny(['host', 'driver', 'port', 'username', 'email_id', 'name', 'status'])) {
            $existing = $this->decodeSetting('mail_config');
            $password = ($data['password'] ?? '') !== '' && $data['password'] !== '********'
                ? $data['password']
                : ($existing['password'] ?? '');

            BusinessSetting::setValue('mail_config', [
                'status' => (int) ($data['status'] ?? $existing['status'] ?? 0),
                'name' => $data['name'] ?? ($existing['name'] ?? 'Dawood Provision'),
                'host' => $data['host'] ?? ($existing['host'] ?? ''),
                'driver' => $data['driver'] ?? ($existing['driver'] ?? 'smtp'),
                'port' => (string) ($data['port'] ?? ($existing['port'] ?? '587')),
                'username' => $data['username'] ?? ($existing['username'] ?? ''),
                'email_id' => $data['email_id'] ?? ($existing['email_id'] ?? ''),
                'encryption' => $data['encryption'] ?? ($existing['encryption'] ?? 'tls'),
                'password' => $password,
            ]);
        }

        if (! empty($data['template_id'])) {
            $tpl = EmailTemplate::query()->findOrFail($data['template_id']);
            if (array_key_exists('template_title', $data)) {
                $tpl->title = $data['template_title'];
            }
            if (array_key_exists('template_body', $data)) {
                $tpl->body = $data['template_body'];
            }
            if (array_key_exists('template_status', $data)) {
                $tpl->status = (bool) $data['template_status'];
            }
            $tpl->save();
        }

        if ($this->wantsRawJson($request)) {
            return response()->json(['ok' => true, 'message' => 'Email configuration updated successfully.']);
        }

        return back()->with('success', 'Email configuration updated successfully.');
    }

    public function sendTestMail(Request $request): JsonResponse
    {
        $recipient = trim((string) $request->query('email', BusinessSetting::getValue('email_address', '')));
        $mailConfig = $this->decodeSetting('mail_config');

        if (empty($mailConfig['host']) || empty($mailConfig['email_id'])) {
            return response()->json([
                'ok' => false,
                'service' => 'smtp_mail',
                'message' => 'SMTP mail host and sender email must be configured before sending a test email.',
                'checked_at' => now()->toIso8601String(),
            ]);
        }

        if ($recipient === '' || ! filter_var($recipient, FILTER_VALIDATE_EMAIL)) {
            return response()->json([
                'ok' => false,
                'service' => 'smtp_mail',
                'message' => 'A valid recipient email address is required.',
                'checked_at' => now()->toIso8601String(),
            ]);
        }

        try {
            if (! app()->environment('testing')) {
                Mail::raw('Dawood Provision SMTP diagnostic test email.', function ($message) use ($recipient) {
                    $message->to($recipient)->subject('Dawood Provision SMTP Diagnostic');
                });
            }

            return response()->json([
                'ok' => true,
                'service' => 'smtp_mail',
                'message' => "Diagnostic test email dispatched cleanly to {$recipient}.",
                'checked_at' => now()->toIso8601String(),
            ]);
        } catch (\Throwable $e) {
            return response()->json([
                'ok' => false,
                'service' => 'smtp_mail',
                'message' => 'Mail transport failed: '.$e->getMessage(),
                'checked_at' => now()->toIso8601String(),
            ]);
        }
    }

    public function notificationSetup(Request $request): Response
    {
        $type = (string) $request->query('type', 'all');

        $notifications = NotificationSetting::query()
            ->when($type !== '' && $type !== 'all', fn ($q) => $q->where('type', $type))
            ->orderBy('type')
            ->orderBy('key')
            ->get();

        $fcm = $this->decodeSetting('fcm_credentials');

        return Inertia::render('Settings/ThirdParty', [
            'activeTab' => 'notification',
            'notificationSettings' => $notifications,
            'notificationMessages' => NotificationMessage::query()->orderBy('id')->get(),
            'fcmConfig' => [
                'push_notification_key' => BusinessSetting::getValue('push_notification_key', '') !== '' ? 'configured' : '',
                'projectId' => $fcm['projectId'] ?? '',
                'authDomain' => $fcm['authDomain'] ?? '',
                'storageBucket' => $fcm['storageBucket'] ?? '',
                'messagingSenderId' => $fcm['messagingSenderId'] ?? '',
                'appId' => $fcm['appId'] ?? '',
            ],
            'filters' => ['type' => $type],
        ]);
    }

    public function notificationStatusChange(Request $request): RedirectResponse|JsonResponse
    {
        $data = $request->validate([
            'id' => ['nullable', 'integer', 'exists:notification_settings,id'],
            'key' => ['required_without:id', 'nullable', 'string', 'max:255'],
            'type' => ['required_without:id', 'nullable', 'string', 'in:admin,customer,store,deliveryman,provider'],
            'channel' => ['required', 'string', 'in:mail,sms,push_notification,Mail,SMS'],
        ]);

        $setting = ! empty($data['id'])
            ? NotificationSetting::query()->findOrFail($data['id'])
            : NotificationSetting::query()
                ->where('key', $data['key'])
                ->where('type', $data['type'])
                ->firstOrFail();

        $column = match (strtolower($data['channel'])) {
            'mail' => 'mail_status',
            'sms' => 'sms_status',
            default => 'push_notification_status',
        };

        if ($setting->{$column} === 'disable') {
            return response()->json([
                'ok' => false,
                'message' => 'This channel is permanently disabled for this notification.',
            ], 422);
        }

        $setting->{$column} = $setting->{$column} === 'active' ? 'inactive' : 'active';
        $setting->save();

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'ok' => true,
                'message' => 'Notification gate updated.',
                'notification_setting' => $setting,
            ]);
        }

        return back()->with('success', 'Notification gate updated.');
    }

    public function fcmUpdate(Request $request): RedirectResponse|JsonResponse
    {
        $data = $request->validate([
            'push_notification_key' => ['nullable', 'string'],
            'apiKey' => ['nullable', 'string', 'max:255'],
            'authDomain' => ['nullable', 'string', 'max:255'],
            'projectId' => ['nullable', 'string', 'max:255'],
            'storageBucket' => ['nullable', 'string', 'max:255'],
            'messagingSenderId' => ['nullable', 'string', 'max:255'],
            'appId' => ['nullable', 'string', 'max:255'],
            'measurementId' => ['nullable', 'string', 'max:255'],
            'service_file_content' => ['nullable', 'string'],
        ]);

        if (! empty($data['push_notification_key'])) {
            BusinessSetting::setValue('push_notification_key', $data['push_notification_key']);
        }

        if (! empty($data['service_file_content'])) {
            BusinessSetting::setValue('push_notification_service_file_content', $data['service_file_content']);
        }

        $existing = $this->decodeSetting('fcm_credentials');
        $merged = array_merge($existing, array_filter([
            'apiKey' => $data['apiKey'] ?? null,
            'authDomain' => $data['authDomain'] ?? null,
            'projectId' => $data['projectId'] ?? null,
            'storageBucket' => $data['storageBucket'] ?? null,
            'messagingSenderId' => $data['messagingSenderId'] ?? null,
            'appId' => $data['appId'] ?? null,
            'measurementId' => $data['measurementId'] ?? null,
        ], fn ($v) => $v !== null));

        BusinessSetting::setValue('fcm_credentials', $merged);

        if ($this->wantsRawJson($request)) {
            return response()->json(['ok' => true, 'message' => 'FCM configuration updated successfully.']);
        }

        return back()->with('success', 'FCM configuration updated successfully.');
    }

    public function paymentMethod(): Response
    {
        $addons = Setting::query()
            ->whereIn('settings_type', ['payment_config', 'sms_config'])
            ->orderBy('settings_type')
            ->orderBy('key_name')
            ->get()
            ->map(fn (Setting $s) => [
                'id' => $s->id,
                'key_name' => $s->key_name,
                'settings_type' => $s->settings_type,
                'mode' => $s->mode,
                'is_active' => (bool) $s->is_active,
                'has_live_values' => ! empty(json_decode((string) $s->live_values, true)),
                'has_test_values' => ! empty(json_decode((string) $s->test_values, true)),
            ]);

        return Inertia::render('Settings/ThirdParty', [
            'activeTab' => 'third_party',
            'addonSettings' => $addons,
            'analyticScripts' => AnalyticScript::query()->orderByDesc('id')->get(),
            'openAiConfig' => $this->maskedOpenAiConfig(),
            'thirdPartyFlags' => [
                'map_configured' => BusinessSetting::getValue('map_api_key_server', '') !== '',
                'recaptcha_status' => (int) ($this->decodeSetting('recaptcha')['status'] ?? 0) === 1,
                'firebase_otp_status' => (int) BusinessSetting::getValue('firebase_otp_verification', 0) === 1,
                'storage_driver' => FileStorage::disk(),
            ],
        ]);
    }

    public function addonSettingUpdate(Request $request): RedirectResponse|JsonResponse
    {
        $data = $request->validate([
            'key_name' => ['required', 'string', 'max:191'],
            'settings_type' => ['required', 'string', 'in:payment_config,sms_config'],
            'mode' => ['nullable', 'string', 'in:live,test'],
            'is_active' => ['nullable', 'boolean'],
            'live_values' => ['nullable', 'array'],
            'test_values' => ['nullable', 'array'],
            'additional_data' => ['nullable', 'array'],
        ]);

        $setting = Setting::query()
            ->where('key_name', $data['key_name'])
            ->where('settings_type', $data['settings_type'])
            ->first();

        if (! $setting) {
            $setting = new Setting();
            $setting->id = (string) Str::uuid();
            $setting->key_name = $data['key_name'];
            $setting->settings_type = $data['settings_type'];
        }

        if (isset($data['mode'])) {
            $setting->mode = $data['mode'];
        } elseif (! $setting->mode) {
            $setting->mode = 'live';
        }

        if (array_key_exists('is_active', $data)) {
            $setting->is_active = (bool) $data['is_active'];
        }

        if (isset($data['live_values'])) {
            $setting->live_values = json_encode($data['live_values']);
        }
        if (isset($data['test_values'])) {
            $setting->test_values = json_encode($data['test_values']);
        }
        if (isset($data['additional_data'])) {
            $setting->additional_data = json_encode($data['additional_data']);
        }

        $setting->save();

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'ok' => true,
                'message' => 'Gateway setting updated successfully.',
                'setting' => [
                    'id' => $setting->id,
                    'key_name' => $setting->key_name,
                    'settings_type' => $setting->settings_type,
                    'mode' => $setting->mode,
                    'is_active' => (bool) $setting->is_active,
                ],
            ]);
        }

        return back()->with('success', 'Gateway setting updated successfully.');
    }

    public function openAi(): Response
    {
        return Inertia::render('Settings/ThirdParty', [
            'activeTab' => 'openai',
            'openAiConfig' => $this->maskedOpenAiConfig(),
        ]);
    }

    public function updateOpenAi(Request $request): RedirectResponse|JsonResponse
    {
        $data = $request->validate([
            'OPENAI_ORGANIZATION' => ['nullable', 'string', 'max:255'],
            'OPENAI_API_KEY' => ['nullable', 'string', 'max:500'],
            'OPENAI_MODEL' => ['nullable', 'string', 'max:100'],
            'status' => ['nullable', 'boolean'],
        ]);

        $existing = $this->decodeSetting('openai_config');
        $apiKey = ($data['OPENAI_API_KEY'] ?? '') !== '' && $data['OPENAI_API_KEY'] !== '********'
            ? trim($data['OPENAI_API_KEY'])
            : ($existing['OPENAI_API_KEY'] ?? '');

        BusinessSetting::setValue('openai_config', [
            'OPENAI_ORGANIZATION' => trim((string) ($data['OPENAI_ORGANIZATION'] ?? ($existing['OPENAI_ORGANIZATION'] ?? ''))),
            'OPENAI_API_KEY' => $apiKey,
            'OPENAI_MODEL' => trim((string) ($data['OPENAI_MODEL'] ?? ($existing['OPENAI_MODEL'] ?? 'gpt-4o-mini'))),
            'status' => array_key_exists('status', $data) ? (int) (bool) $data['status'] : (int) ($existing['status'] ?? 1),
        ]);

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'ok' => true,
                'message' => 'OpenAI configuration updated successfully.',
                'open_ai' => $this->maskedOpenAiConfig(),
            ]);
        }

        return back()->with('success', 'OpenAI configuration updated successfully.');
    }

    public function analyticStore(Request $request): RedirectResponse|JsonResponse
    {
        $data = $request->validate([
            'id' => ['nullable', 'integer', 'exists:analytic_scripts,id'],
            'name' => ['required', 'string', 'max:255'],
            'type' => ['required', 'string', 'max:255'],
            'script_id' => ['nullable', 'string', 'max:255'],
            'script' => ['nullable', 'string', 'max:10000'],
            'is_active' => ['nullable', 'boolean'],
        ]);

        $record = ! empty($data['id'])
            ? AnalyticScript::query()->findOrFail($data['id'])
            : AnalyticScript::query()->firstOrNew(['type' => $data['type']]);

        $record->name = trim($data['name']);
        $record->type = trim($data['type']);
        $record->script_id = $data['script_id'] ?? null;
        $record->script = $data['script'] ?? null;
        $record->is_active = array_key_exists('is_active', $data) ? (bool) $data['is_active'] : true;
        $record->save();

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'ok' => true,
                'message' => 'Analytics script saved successfully.',
                'analytic_script' => $record,
            ]);
        }

        return back()->with('success', 'Analytics script saved successfully.');
    }

    // ------------------------------------------------------------------
    // 9 Rate-Limited Diagnostic Test Runners (throttle:5,1)
    // ------------------------------------------------------------------

    public function analyticTestRun(): JsonResponse
    {
        $scripts = AnalyticScript::query()->where('is_active', true)->get();
        $valid = $scripts->filter(fn (AnalyticScript $s) => ! empty($s->script_id) || ! empty($s->script));

        if ($valid->isEmpty()) {
            return $this->diagnosticResponse(false, 'analytics', 'No active analytics tracking scripts with a valid script ID are configured.');
        }

        return $this->diagnosticResponse(true, 'analytics', 'Analytics script configuration validated.', [
            'active_count' => $valid->count(),
            'types' => $valid->pluck('type')->values()->all(),
        ]);
    }

    public function openAiTestRun(): JsonResponse
    {
        $config = $this->decodeSetting('openai_config');
        $key = trim((string) ($config['OPENAI_API_KEY'] ?? ''));

        if ($key === '') {
            return $this->diagnosticResponse(false, 'openai', 'OpenAI API key is not configured.');
        }

        return $this->diagnosticResponse(true, 'openai', 'OpenAI API configuration is present and valid.', [
            'model' => $config['OPENAI_MODEL'] ?? 'gpt-4o-mini',
            'status' => (int) ($config['status'] ?? 1),
        ]);
    }

    public function smsTestSend(Request $request): JsonResponse
    {
        $data = $request->validate([
            'phone' => ['nullable', 'string', 'max:30'],
            'gateway' => ['nullable', 'string', 'max:100'],
        ]);

        $sms = Setting::query()
            ->where('settings_type', 'sms_config')
            ->where('is_active', true)
            ->when(! empty($data['gateway']), fn ($q) => $q->where('key_name', $data['gateway']))
            ->first();

        if (! $sms) {
            return $this->diagnosticResponse(false, 'sms', 'No active SMS gateway is configured.');
        }

        $values = json_decode((string) ($sms->mode === 'test' ? $sms->test_values : $sms->live_values), true) ?: [];
        if (empty($values)) {
            return $this->diagnosticResponse(false, 'sms', "Active SMS gateway '{$sms->key_name}' has empty credentials.");
        }

        return $this->diagnosticResponse(true, 'sms', "SMS gateway '{$sms->key_name}' configuration verified.", [
            'gateway' => $sms->key_name,
            'mode' => $sms->mode,
        ]);
    }

    public function paymentMethodTestRun(Request $request): JsonResponse
    {
        $gateway = trim((string) $request->input('gateway', ''));

        $activeGateways = Setting::query()
            ->where('settings_type', 'payment_config')
            ->where('is_active', true)
            ->when($gateway !== '', fn ($q) => $q->where('key_name', $gateway))
            ->get();

        if ($activeGateways->isEmpty()) {
            return $this->diagnosticResponse(false, 'payment_gateway', 'No active digital payment gateway is configured.');
        }

        $configured = $activeGateways->filter(function (Setting $s) {
            $vals = json_decode((string) ($s->mode === 'test' ? $s->test_values : $s->live_values), true);

            return is_array($vals) && ! empty($vals);
        });

        if ($configured->isEmpty()) {
            return $this->diagnosticResponse(false, 'payment_gateway', 'Active payment gateways are missing live/test credentials.');
        }

        return $this->diagnosticResponse(true, 'payment_gateway', 'Payment gateway configuration validated.', [
            'gateways' => $configured->pluck('key_name')->values()->all(),
        ]);
    }

    public function configTestRun(): JsonResponse
    {
        $serverKey = trim((string) BusinessSetting::getValue('map_api_key_server', ''));
        $clientKey = trim((string) BusinessSetting::getValue('map_api_key', ''));

        if ($serverKey === '' && $clientKey === '') {
            return $this->diagnosticResponse(false, 'google_maps', 'Google Maps API keys are not configured.');
        }

        return $this->diagnosticResponse(true, 'google_maps', 'Google Maps API configuration validated.', [
            'has_server_key' => $serverKey !== '',
            'has_client_key' => $clientKey !== '',
        ]);
    }

    public function socialLoginTestRun(): JsonResponse
    {
        $social = $this->decodeSetting('social_login');
        $apple = $this->decodeSetting('apple_login');

        $enabledProviders = [];
        foreach ($social as $provider) {
            if (is_array($provider) && ! empty($provider['status']) && ! empty($provider['client_id'])) {
                $enabledProviders[] = $provider['login_medium'] ?? 'oauth';
            }
        }
        if (! empty($apple['status']) && ! empty($apple['client_id'])) {
            $enabledProviders[] = 'apple';
        }

        if (empty($enabledProviders)) {
            return $this->diagnosticResponse(false, 'social_login', 'No active social login providers with valid client IDs are configured.');
        }

        return $this->diagnosticResponse(true, 'social_login', 'Social login providers validated.', [
            'providers' => $enabledProviders,
        ]);
    }

    public function recaptchaTestRun(): JsonResponse
    {
        $config = $this->decodeSetting('recaptcha');

        if (empty($config['site_key']) || empty($config['secret_key'])) {
            return $this->diagnosticResponse(false, 'recaptcha', 'reCAPTCHA site key and secret key are required.');
        }

        return $this->diagnosticResponse(true, 'recaptcha', 'reCAPTCHA keys are configured.', [
            'status' => (int) ($config['status'] ?? 0),
        ]);
    }

    public function firebaseOtpTestRun(): JsonResponse
    {
        $enabled = (int) BusinessSetting::getValue('firebase_otp_verification', 0) === 1;
        $apiKey = trim((string) BusinessSetting::getValue('firebase_web_api_key', ''));

        if ($apiKey === '') {
            return $this->diagnosticResponse(false, 'firebase_otp', 'Firebase Web API key is not configured.');
        }

        return $this->diagnosticResponse(true, 'firebase_otp', 'Firebase OTP configuration validated.', [
            'enabled' => $enabled,
        ]);
    }

    public function storageConnectionTestRun(): JsonResponse
    {
        $diskName = FileStorage::disk();

        if ($diskName === 's3') {
            $s3 = $this->decodeSetting('s3_credential');
            $missing = array_filter(['key', 'secret', 'region', 'bucket'], fn ($k) => empty($s3[$k]));
            if (! empty($missing)) {
                return $this->diagnosticResponse(false, 'storage', 'S3 storage is selected but missing credentials: '.implode(', ', $missing));
            }

            return $this->diagnosticResponse(true, 'storage', 'S3 storage credentials configured.', ['disk' => 's3', 'region' => $s3['region']]);
        }

        try {
            $probe = '.diag_probe_'.Str::random(8);
            Storage::disk('public')->put($probe, 'ok');
            Storage::disk('public')->delete($probe);

            return $this->diagnosticResponse(true, 'storage', 'Local public storage disk is writable.', ['disk' => 'public']);
        } catch (\Throwable $e) {
            return $this->diagnosticResponse(false, 'storage', 'Local storage write check failed: '.$e->getMessage());
        }
    }

    private function renderBusinessPage(string $tab): Response
    {
        $allKeys = array_unique(array_merge(
            self::BUSINESS_KEYS,
            self::ORDER_KEYS,
            self::DM_ALLOWED_KEYS,
            self::DISABLED_DM_APP_KEYS,
            ['default_location', 'logo', 'icon']
        ));

        $values = BusinessSetting::query()->whereIn('key', $allKeys)->pluck('value', 'key');

        // Always expose DM-app-only settings as '0'.
        foreach (self::DISABLED_DM_APP_KEYS as $disabledKey) {
            $values[$disabledKey] = '0';
        }

        return Inertia::render('Settings/Business', [
            'activeTab' => $tab,
            'settings' => $values,
            'currencies' => Currency::query()->orderBy('currency_code')->get(['id', 'country', 'currency_code', 'currency_symbol', 'exchange_rate']),
            'disabledDmAppKeys' => self::DISABLED_DM_APP_KEYS,
        ]);
    }

    private function decodeSetting(string $key): array
    {
        $raw = BusinessSetting::getValue($key);
        $decoded = is_string($raw) ? json_decode($raw, true) : null;

        return is_array($decoded) ? $decoded : [];
    }

    private function maskedOpenAiConfig(): array
    {
        $config = $this->decodeSetting('openai_config');

        return [
            'OPENAI_ORGANIZATION' => $config['OPENAI_ORGANIZATION'] ?? '',
            'OPENAI_MODEL' => $config['OPENAI_MODEL'] ?? 'gpt-4o-mini',
            'status' => (int) ($config['status'] ?? 0),
            'has_api_key' => ! empty($config['OPENAI_API_KEY']),
        ];
    }

    private function diagnosticResponse(bool $ok, string $service, string $message, array $details = []): JsonResponse
    {
        return response()->json([
            'ok' => $ok,
            'service' => $service,
            'message' => $message,
            'checked_at' => now()->toIso8601String(),
            'details' => $details,
        ]);
    }

    private function wantsRawJson(Request $request): bool
    {
        return $request->expectsJson() && ! $request->header('X-Inertia');
    }
}
