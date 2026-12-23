<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\PageSeoData;
use App\Models\SocialMedia;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class SocialMediaController extends Controller
{
    public function index(): Response
    {
        return Inertia::render('CMS/SeoAndSocial', [
            'seoPages' => PageSeoData::query()->orderBy('page_name')->get(),
            'socialMedia' => SocialMedia::query()->orderByDesc('id')->get(),
            'activeTab' => 'social',
        ]);
    }

    public function store(Request $request): RedirectResponse|JsonResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'link' => ['required', 'url', 'max:255'],
            'status' => ['nullable', 'boolean'],
        ]);

        $social = SocialMedia::query()->create([
            'name' => strtolower(trim($data['name'])),
            'link' => trim($data['link']),
            'status' => array_key_exists('status', $data) ? (bool) $data['status'] : true,
        ]);

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'ok' => true,
                'message' => 'Social media link created.',
                'social_media' => $social,
            ], 201);
        }

        return back()->with('success', 'Social media link created.');
    }

    public function update(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $social = SocialMedia::query()->findOrFail($id);

        $data = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'link' => ['required', 'url', 'max:255'],
            'status' => ['nullable', 'boolean'],
        ]);

        $social->name = strtolower(trim($data['name']));
        $social->link = trim($data['link']);
        if (array_key_exists('status', $data)) {
            $social->status = (bool) $data['status'];
        }
        $social->save();

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'ok' => true,
                'message' => 'Social media link updated.',
                'social_media' => $social,
            ]);
        }

        return back()->with('success', 'Social media link updated.');
    }

    public function status(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $social = SocialMedia::query()->findOrFail($id);
        $social->status = ! $social->status;
        $social->save();

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'ok' => true,
                'status' => $social->status,
                'social_media' => $social,
            ]);
        }

        return back()->with('success', 'Social media status updated.');
    }

    public function destroy(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $social = SocialMedia::query()->findOrFail($id);
        $social->delete();

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'ok' => true,
                'message' => 'Social media link deleted.',
            ]);
        }

        return back()->with('success', 'Social media link deleted.');
    }

    private function wantsRawJson(Request $request): bool
    {
        return $request->expectsJson() && ! $request->header('X-Inertia');
    }
}
