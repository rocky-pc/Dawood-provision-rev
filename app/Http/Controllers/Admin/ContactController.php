<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\Contact;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class ContactController extends Controller
{
    public function index(Request $request): Response
    {
        $search = trim((string) $request->query('search', ''));
        $seen = $request->query('seen');

        $contacts = Contact::query()
            ->when($seen !== null && $seen !== '', fn ($q) => $q->where('seen', (int) $seen))
            ->when($search !== '', function ($q) use ($search) {
                $q->where(function ($sub) use ($search) {
                    $sub->where('name', 'like', "%{$search}%")
                        ->orWhere('email', 'like', "%{$search}%")
                        ->orWhere('subject', 'like', "%{$search}%")
                        ->orWhere('message', 'like', "%{$search}%");
                });
            })
            ->orderByDesc('id')
            ->paginate(20)
            ->withQueryString();

        return Inertia::render('Support/Contacts', [
            'contacts' => $contacts,
            'unseenCount' => Contact::query()->where('seen', 0)->count(),
            'filters' => ['search' => $search, 'seen' => $seen],
        ]);
    }

    public function reply(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $contact = Contact::query()->findOrFail($id);

        $data = $request->validate([
            'reply' => ['required_without:mail_body', 'nullable', 'string'],
            'mail_body' => ['required_without:reply', 'nullable', 'string'],
            'subject' => ['nullable', 'string', 'max:255'],
            'feedback' => ['nullable', 'string', 'max:255'],
        ]);

        $replyBody = $data['reply'] ?? $data['mail_body'];

        $contact->forceFill([
            'reply' => $replyBody,
            'seen' => 1,
            'feedback' => $data['feedback'] ?? $contact->feedback ?? '1',
        ])->save();

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'ok' => true,
                'message' => 'Reply saved successfully.',
                'contact' => $contact->fresh(),
            ]);
        }

        return back()->with('success', 'Reply sent and saved.');
    }

    public function destroy(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $contact = Contact::query()->findOrFail($id);
        $contact->delete();

        if ($this->wantsRawJson($request)) {
            return response()->json(['message' => 'Contact deleted.']);
        }

        return back()->with('success', 'Contact deleted.');
    }

    private function wantsRawJson(Request $request): bool
    {
        return $request->expectsJson() && ! $request->header('X-Inertia');
    }
}
