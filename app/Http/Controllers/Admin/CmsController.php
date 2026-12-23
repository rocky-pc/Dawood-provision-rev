<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\AdminFeature;
use App\Models\AdminPromotionalBanner;
use App\Models\AdminSpecialCriteria;
use App\Models\AdminTestimonial;
use App\Models\DataSetting;
use App\Models\FAQ;
use App\Models\FlutterSpecialCriteria;
use App\Models\PageSeoData;
use App\Models\ReactPromotionalBanner;
use App\Models\ReactTestimonial;
use App\Models\SocialMedia;
use App\Support\FileStorage;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class CmsController extends Controller
{
    private const LEGAL_KEYS = [
        'terms_and_conditions',
        'privacy_policy',
        'about_us',
        'about_title',
        'refund_policy',
        'refund_policy_status',
        'shipping_policy',
        'shipping_policy_status',
        'cancellation_policy',
        'cancellation_policy_status',
    ];

    public function businessPage(Request $request): Response
    {
        $rows = DataSetting::query()
            ->where('type', 'admin_landing_page')
            ->whereIn('key', self::LEGAL_KEYS)
            ->pluck('value', 'key');

        $pages = [];
        foreach (self::LEGAL_KEYS as $key) {
            $pages[$key] = $rows->get($key, str_ends_with($key, '_status') ? '1' : '');
        }

        return Inertia::render('CMS/LegalPages', [
            'pages' => $pages,
            'activeTab' => (string) $request->query('tab', 'terms_and_conditions'),
        ]);
    }

    public function updateBusinessPage(Request $request): RedirectResponse|JsonResponse
    {
        $data = $request->validate([
            'page' => ['nullable', 'string', 'in:terms_and_conditions,privacy_policy,about_us,refund_policy,shipping_policy,cancellation_policy'],
            'content' => ['nullable', 'string'],
            'value' => ['nullable', 'string'],
            'status' => ['nullable', 'boolean'],
            'about_title' => ['nullable', 'string', 'max:255'],
            'pages' => ['nullable', 'array'],
        ]);

        if (! empty($data['page'])) {
            $pageKey = $data['page'];
            $content = (string) ($data['content'] ?? $data['value'] ?? '');
            DataSetting::setValue($pageKey, $content, 'admin_landing_page');

            if ($pageKey === 'about_us' && isset($data['about_title'])) {
                DataSetting::setValue('about_title', (string) $data['about_title'], 'admin_landing_page');
            }

            if (in_array($pageKey, ['refund_policy', 'shipping_policy', 'cancellation_policy'], true) && array_key_exists('status', $data)) {
                DataSetting::setValue("{$pageKey}_status", $data['status'] ? '1' : '0', 'admin_landing_page');
            }
        }

        if (! empty($data['pages']) && is_array($data['pages'])) {
            foreach ($data['pages'] as $key => $val) {
                if (in_array($key, self::LEGAL_KEYS, true)) {
                    DataSetting::setValue($key, (string) ($val ?? ''), 'admin_landing_page');
                }
            }
        }

        foreach (self::LEGAL_KEYS as $key) {
            if ($request->has($key) && $key !== 'page') {
                DataSetting::setValue($key, (string) ($request->input($key) ?? ''), 'admin_landing_page');
            }
        }

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'ok' => true,
                'message' => 'Legal page updated successfully.',
            ]);
        }

        return back()->with('success', 'Legal page updated successfully.');
    }

    public function landingPage(Request $request): Response
    {
        $settings = DataSetting::query()
            ->whereIn('type', ['admin_landing_page', 'react_landing_page', 'flutter_landing_page'])
            ->get(['key', 'value', 'type'])
            ->groupBy('type')
            ->map(fn ($group) => $group->pluck('value', 'key'));

        return Inertia::render('CMS/LandingPages', [
            'activeTab' => (string) $request->query('tab', 'admin'),
            'settings' => $settings,
            'features' => AdminFeature::query()->orderByDesc('id')->get(),
            'promotionalBanners' => AdminPromotionalBanner::query()->orderByDesc('id')->get(),
            'specialCriterias' => AdminSpecialCriteria::query()->orderByDesc('id')->get(),
            'testimonials' => AdminTestimonial::query()->orderByDesc('id')->get(),
            'reactBanners' => ReactPromotionalBanner::query()->orderByDesc('id')->get(),
            'reactTestimonials' => ReactTestimonial::query()->orderByDesc('id')->get(),
            'flutterCriterias' => FlutterSpecialCriteria::query()->orderByDesc('id')->get(),
            'faqs' => FAQ::query()->orderByDesc('id')->get(),
        ]);
    }

    public function updateLandingPage(Request $request): RedirectResponse|JsonResponse
    {
        $section = (string) $request->input('section', 'settings');
        $action = (string) $request->input('action', 'save');

        $record = match ($section) {
            'feature' => $this->handleLandingModel($request, AdminFeature::class, $action, 'landing', ['title', 'sub_title']),
            'promotional_banner' => $this->handleLandingModel($request, AdminPromotionalBanner::class, $action, 'landing', ['title', 'sub_title']),
            'special_criteria' => $this->handleLandingModel($request, AdminSpecialCriteria::class, $action, 'landing', ['title']),
            'testimonial' => $this->handleTestimonial($request, AdminTestimonial::class, $action),
            'react_banner' => $this->handleLandingModel($request, ReactPromotionalBanner::class, $action, 'landing', ['title', 'description']),
            'react_testimonial' => $this->handleTestimonial($request, ReactTestimonial::class, $action),
            'flutter_criteria' => $this->handleLandingModel($request, FlutterSpecialCriteria::class, $action, 'landing', ['title']),
            'faq' => $this->handleFaq($request, $action),
            default => $this->saveLandingSettings($request),
        };

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'ok' => true,
                'message' => 'Landing page updated successfully.',
                'data' => $record,
            ]);
        }

        return back()->with('success', 'Landing page updated successfully.');
    }

    public function seoSettings(Request $request): Response
    {
        return Inertia::render('CMS/SeoAndSocial', [
            'seoPages' => PageSeoData::query()->orderBy('page_name')->get(),
            'socialMedia' => SocialMedia::query()->orderByDesc('id')->get(),
            'activeTab' => (string) $request->query('tab', 'seo'),
        ]);
    }

    public function updateSeoSettings(Request $request): RedirectResponse|JsonResponse
    {
        $data = $request->validate([
            'page_name' => ['required', 'string', 'max:255'],
            'slug' => ['nullable', 'string', 'max:255'],
            'title' => ['required', 'string', 'max:255'],
            'description' => ['required', 'string', 'max:255'],
            'meta_data' => ['nullable', 'array'],
            'status' => ['nullable', 'boolean'],
            'image' => ['nullable', 'image', 'max:2048'],
        ]);

        $existing = PageSeoData::query()->where('page_name', $data['page_name'])->first();
        $imageName = $existing?->image;

        if ($request->hasFile('image')) {
            $imageName = FileStorage::uploadImage('seo', $request->file('image'), $imageName);
        }

        $seo = PageSeoData::query()->updateOrCreate(
            ['page_name' => $data['page_name']],
            [
                'slug' => $data['slug'] ?? $existing?->slug ?? str($data['page_name'])->slug()->toString(),
                'title' => $data['title'],
                'description' => $data['description'],
                'image' => $imageName,
                'meta_data' => $data['meta_data'] ?? $existing?->meta_data ?? [],
                'status' => array_key_exists('status', $data) ? (bool) $data['status'] : ($existing?->status ?? true),
            ]
        );

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'ok' => true,
                'message' => 'SEO settings updated successfully.',
                'seo' => $seo,
            ]);
        }

        return back()->with('success', 'SEO settings updated successfully.');
    }

    private function saveLandingSettings(Request $request): array
    {
        $type = (string) $request->input('type', 'admin_landing_page');
        if (! in_array($type, ['admin_landing_page', 'react_landing_page', 'flutter_landing_page'], true)) {
            $type = 'admin_landing_page';
        }

        $entries = $request->validate([
            'settings' => ['nullable', 'array'],
            'key' => ['nullable', 'string', 'max:255'],
            'value' => ['nullable'],
        ]);

        $saved = [];
        if (! empty($entries['key'])) {
            $val = $request->hasFile('image')
                ? FileStorage::uploadImage('landing', $request->file('image'))
                : ($entries['value'] ?? '');
            DataSetting::setValue($entries['key'], $val, $type);
            $saved[$entries['key']] = $val;
        }

        if (! empty($entries['settings']) && is_array($entries['settings'])) {
            foreach ($entries['settings'] as $key => $value) {
                DataSetting::setValue((string) $key, $value ?? '', $type);
                $saved[(string) $key] = $value;
            }
        }

        return $saved;
    }

    /**
     * @param  class-string<\Illuminate\Database\Eloquent\Model>  $modelClass
     */
    private function handleLandingModel(Request $request, string $modelClass, string $action, string $folder, array $fields): mixed
    {
        if ($action === 'delete') {
            $id = $request->validate(['id' => ['required', 'integer']])['id'];
            $modelClass::query()->findOrFail($id)->delete();

            return ['deleted' => $id];
        }

        if ($action === 'toggle') {
            $id = $request->validate(['id' => ['required', 'integer']])['id'];
            $row = $modelClass::query()->findOrFail($id);
            $row->status = ! $row->status;
            $row->save();

            return $row;
        }

        $rules = ['id' => ['nullable', 'integer'], 'status' => ['nullable', 'boolean'], 'image' => ['nullable', 'image', 'max:2048']];
        foreach ($fields as $field) {
            $rules[$field] = [$field === 'title' ? 'required' : 'nullable', 'string', $field === 'description' ? 'max:1000' : 'max:100'];
        }
        $data = $request->validate($rules);

        $row = ! empty($data['id']) ? $modelClass::query()->findOrFail($data['id']) : new $modelClass();
        foreach ($fields as $field) {
            if (array_key_exists($field, $data)) {
                $row->{$field} = $data[$field];
            }
        }
        if ($request->hasFile('image')) {
            $row->image = FileStorage::uploadImage($folder, $request->file('image'), $row->image);
        }
        $row->status = array_key_exists('status', $data) ? (bool) $data['status'] : ($row->exists ? $row->status : true);
        $row->save();

        return $row;
    }

    /**
     * @param  class-string<\Illuminate\Database\Eloquent\Model>  $modelClass
     */
    private function handleTestimonial(Request $request, string $modelClass, string $action): mixed
    {
        if ($action === 'delete') {
            $id = $request->validate(['id' => ['required', 'integer']])['id'];
            $modelClass::query()->findOrFail($id)->delete();

            return ['deleted' => $id];
        }

        if ($action === 'toggle') {
            $id = $request->validate(['id' => ['required', 'integer']])['id'];
            $row = $modelClass::query()->findOrFail($id);
            $row->status = ! $row->status;
            $row->save();

            return $row;
        }

        $data = $request->validate([
            'id' => ['nullable', 'integer'],
            'name' => ['required', 'string', 'max:100'],
            'designation' => ['nullable', 'string', 'max:100'],
            'review' => ['required', 'string', 'max:1000'],
            'status' => ['nullable', 'boolean'],
            'reviewer_image' => ['nullable', 'image', 'max:2048'],
            'company_image' => ['nullable', 'image', 'max:2048'],
        ]);

        $row = ! empty($data['id']) ? $modelClass::query()->findOrFail($data['id']) : new $modelClass();
        $row->name = $data['name'];
        $row->designation = $data['designation'] ?? $row->designation;
        $row->review = $data['review'];
        if ($request->hasFile('reviewer_image')) {
            $row->reviewer_image = FileStorage::uploadImage('reviewer_image', $request->file('reviewer_image'), $row->reviewer_image);
        }
        if ($request->hasFile('company_image')) {
            $row->company_image = FileStorage::uploadImage('company_image', $request->file('company_image'), $row->company_image);
        }
        $row->status = array_key_exists('status', $data) ? (bool) $data['status'] : ($row->exists ? $row->status : true);
        $row->save();

        return $row;
    }

    private function handleFaq(Request $request, string $action): mixed
    {
        if ($action === 'delete') {
            $id = $request->validate(['id' => ['required', 'integer']])['id'];
            FAQ::query()->findOrFail($id)->delete();

            return ['deleted' => $id];
        }

        if ($action === 'toggle') {
            $id = $request->validate(['id' => ['required', 'integer']])['id'];
            $faq = FAQ::query()->findOrFail($id);
            $faq->status = ! $faq->status;
            $faq->save();

            return $faq;
        }

        $data = $request->validate([
            'id' => ['nullable', 'integer'],
            'question' => ['required', 'string', 'max:255'],
            'answer' => ['required', 'string', 'max:2000'],
            'page_type' => ['nullable', 'string', 'max:100'],
            'user_type' => ['nullable', 'string', 'max:100'],
            'status' => ['nullable', 'boolean'],
        ]);

        $faq = ! empty($data['id']) ? FAQ::query()->findOrFail($data['id']) : new FAQ();
        $faq->fill([
            'question' => $data['question'],
            'answer' => $data['answer'],
            'page_type' => $data['page_type'] ?? 'react_landing',
            'user_type' => $data['user_type'] ?? 'customer',
            'status' => array_key_exists('status', $data) ? (bool) $data['status'] : ($faq->exists ? $faq->status : true),
        ]);
        $faq->save();

        return $faq;
    }

    private function wantsRawJson(Request $request): bool
    {
        return $request->expectsJson() && ! $request->header('X-Inertia');
    }
}
