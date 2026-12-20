<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\AutomatedMessage;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class AutomatedMessageController extends Controller
{
    public function index(Request $request): Response
    {
        $search = trim((string) $request->query('search', ''));
        $questionFor = $request->query('question_for');

        $messages = AutomatedMessage::query()
            ->when($questionFor, fn ($q) => $q->where('question_for', $questionFor))
            ->when($search !== '', function ($q) use ($search) {
                $q->where(function ($sub) use ($search) {
                    $sub->where('question', 'like', "%{$search}%")
                        ->orWhere('message', 'like', "%{$search}%");
                });
            })
            ->orderByDesc('id')
            ->paginate(20)
            ->withQueryString();

        return Inertia::render('Support/AutomatedMessages', [
            'messages' => $messages,
            'filters' => [
                'search' => $search,
                'question_for' => $questionFor,
            ],
        ]);
    }

    public function store(Request $request): RedirectResponse|JsonResponse
    {
        $data = $request->validate([
            'question_for' => ['nullable', 'in:customer,rider,deliveryman,vendor'],
            'question' => ['required', 'string', 'max:255'],
            'message' => ['nullable', 'string', 'max:255'],
            'status' => ['nullable', 'boolean'],
        ]);

        $record = AutomatedMessage::query()->create([
            'question_for' => $data['question_for'] ?? 'customer',
            'question' => $data['question'],
            'message' => $data['message'] ?? null,
            'status' => array_key_exists('status', $data) ? (bool) $data['status'] : true,
        ]);

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'message' => 'Automated message created.',
                'automatedMessage' => $record,
            ], 201);
        }

        return back()->with('success', 'Automated message created.');
    }

    public function update(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $record = AutomatedMessage::query()->findOrFail($id);

        $data = $request->validate([
            'question_for' => ['nullable', 'in:customer,rider,deliveryman,vendor'],
            'question' => ['required', 'string', 'max:255'],
            'message' => ['nullable', 'string', 'max:255'],
            'status' => ['nullable', 'boolean'],
        ]);

        $record->update([
            'question_for' => $data['question_for'] ?? $record->question_for,
            'question' => $data['question'],
            'message' => $data['message'] ?? $record->message,
            'status' => array_key_exists('status', $data) ? (bool) $data['status'] : $record->status,
        ]);

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'message' => 'Automated message updated.',
                'automatedMessage' => $record->fresh(),
            ]);
        }

        return back()->with('success', 'Automated message updated.');
    }

    public function status(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $record = AutomatedMessage::query()->findOrFail($id);
        $data = $request->validate([
            'status' => ['nullable', 'boolean'],
        ]);

        $record->status = array_key_exists('status', $data) ? (bool) $data['status'] : ! $record->status;
        $record->save();

        if ($this->wantsRawJson($request)) {
            return response()->json(['ok' => true, 'status' => (bool) $record->status]);
        }

        return back()->with('success', 'Automated message status updated.');
    }

    public function destroy(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $record = AutomatedMessage::query()->findOrFail($id);
        $record->delete();

        if ($this->wantsRawJson($request)) {
            return response()->json(['message' => 'Automated message deleted.']);
        }

        return back()->with('success', 'Automated message deleted.');
    }

    private function wantsRawJson(Request $request): bool
    {
        return $request->expectsJson() && ! $request->header('X-Inertia');
    }
}
