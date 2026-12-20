<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\AutomatedMessage;
use App\Models\Conversation;
use App\Models\Message;
use App\Models\UserInfo;
use App\Support\FileStorage;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Inertia\Inertia;
use Inertia\Response;

class ConversationController extends Controller
{
    public function list(Request $request): Response
    {
        $search = trim((string) $request->query('search', ''));
        $unreadOnly = $request->boolean('unread');

        $conversations = Conversation::query()
            ->where(function ($q) {
                $q->where('sender_type', 'admin')->orWhere('receiver_type', 'admin');
            })
            ->when($unreadOnly, fn ($q) => $q->where('unread_message_count', '>', 0))
            ->orderByDesc('last_message_time')
            ->orderByDesc('id')
            ->paginate(20)
            ->withQueryString();

        $userInfoIds = $conversations->getCollection()
            ->flatMap(fn (Conversation $c) => [$c->sender_id, $c->receiver_id])
            ->filter()
            ->unique()
            ->values()
            ->all();

        $userInfos = UserInfo::query()->whereIn('id', $userInfoIds)->get()->keyBy('id');
        $lastMessageIds = $conversations->getCollection()->pluck('last_message_id')->filter()->unique()->all();
        $lastMessages = Message::query()->whereIn('id', $lastMessageIds)->get()->keyBy('id');

        $conversations->through(function (Conversation $conv) use ($userInfos, $lastMessages) {
            $counterpartyId = $conv->sender_type === 'admin' ? $conv->receiver_id : $conv->sender_id;
            $conv->setAttribute('counterparty', $userInfos->get($counterpartyId));
            $conv->setAttribute('last_message', $lastMessages->get($conv->last_message_id));

            return $conv;
        });

        if ($search !== '') {
            $filtered = $conversations->getCollection()->filter(function (Conversation $conv) use ($search) {
                $cp = $conv->getAttribute('counterparty');
                if (! $cp) {
                    return false;
                }
                $haystack = strtolower(trim(($cp->f_name ?? '').' '.($cp->l_name ?? '').' '.($cp->phone ?? '').' '.($cp->email ?? '')));

                return str_contains($haystack, strtolower($search));
            })->values();
            $conversations->setCollection($filtered);
        }

        return Inertia::render('Support/Chat', [
            'conversations' => $conversations,
            'totalConversations' => Conversation::query()
                ->where(fn ($q) => $q->where('sender_type', 'admin')->orWhere('receiver_type', 'admin'))
                ->count(),
            'unreadConversations' => Conversation::query()
                ->where(fn ($q) => $q->where('sender_type', 'admin')->orWhere('receiver_type', 'admin'))
                ->where('unread_message_count', '>', 0)
                ->count(),
            'automatedMessages' => AutomatedMessage::query()->where('status', true)->orderBy('id')->get(),
            'filters' => [
                'search' => $search,
                'unread' => $unreadOnly,
            ],
        ]);
    }

    public function view(int $conversationId): JsonResponse
    {
        $conversation = Conversation::query()->findOrFail($conversationId);

        $admin = Auth::guard('admin')->user();
        $adminInfo = $this->ensureAdminUserInfo($admin);

        Message::query()
            ->where('conversation_id', $conversation->id)
            ->where('sender_id', '!=', $adminInfo->id)
            ->where('is_seen', false)
            ->update(['is_seen' => true]);

        if ($conversation->unread_message_count > 0) {
            $conversation->forceFill(['unread_message_count' => 0])->save();
        }

        $counterpartyId = $conversation->sender_type === 'admin'
            ? $conversation->receiver_id
            : $conversation->sender_id;

        $counterparty = UserInfo::query()->find($counterpartyId);
        $messages = Message::query()
            ->where('conversation_id', $conversation->id)
            ->orderBy('id')
            ->get();

        return response()->json([
            'conversation' => $conversation->fresh(),
            'counterparty' => $counterparty,
            'messages' => $messages,
        ]);
    }

    public function store(Request $request, int $conversationId): JsonResponse
    {
        $conversation = Conversation::query()->findOrFail($conversationId);

        $data = $request->validate([
            'message' => ['required_without_all:reply,images', 'nullable', 'string'],
            'reply' => ['required_without_all:message,images', 'nullable', 'string'],
            'order_id' => ['nullable', 'integer'],
            'images' => ['nullable', 'array'],
            'images.*' => ['image', 'max:2048'],
        ]);

        $admin = Auth::guard('admin')->user();
        $adminInfo = $this->ensureAdminUserInfo($admin);

        $files = [];
        if ($request->hasFile('images')) {
            foreach ((array) $request->file('images') as $img) {
                $files[] = [
                    'img' => FileStorage::uploadImage('conversation', $img),
                    'storage' => FileStorage::disk(),
                ];
            }
        }

        $body = $data['message'] ?? $data['reply'] ?? null;

        $message = Message::query()->create([
            'conversation_id' => $conversation->id,
            'sender_id' => $adminInfo->id,
            'message' => $body,
            'file' => $files !== [] ? json_encode($files, JSON_UNESCAPED_SLASHES) : null,
            'is_seen' => false,
            'order_id' => $data['order_id'] ?? null,
        ]);

        $conversation->forceFill([
            'last_message_id' => $message->id,
            'last_message_time' => now(),
            'unread_message_count' => (int) $conversation->unread_message_count + 1,
        ])->save();

        return response()->json([
            'ok' => true,
            'message' => $message,
            'conversation' => $conversation->fresh(),
        ], 201);
    }

    private function ensureAdminUserInfo($admin): UserInfo
    {
        return UserInfo::query()->firstOrCreate(
            ['admin_id' => $admin->id],
            [
                'f_name' => $admin->f_name,
                'l_name' => $admin->l_name,
                'phone' => $admin->phone,
                'email' => $admin->email,
                'image' => $admin->image,
            ]
        );
    }
}
