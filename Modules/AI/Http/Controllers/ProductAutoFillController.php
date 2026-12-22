<?php

namespace Modules\AI\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Models\BusinessSetting;
use App\Models\StoreConfig;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\AI\Services\ProductAutoFillService;

class ProductAutoFillController extends Controller
{
    public function __construct(private readonly ProductAutoFillService $autoFillService)
    {
    }

    public function titleAutoFill(Request $request): JsonResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'langCode' => ['nullable', 'string', 'max:20'],
            'module_type' => ['nullable', 'string', 'max:50'],
        ]);

        if ($denied = $this->checkQuota($request, 'vendor')) {
            return $denied;
        }

        $title = $this->autoFillService->titleAutoFill(
            $data['name'],
            $data['langCode'] ?? null,
            $data['module_type'] ?? config('module.current_module_type')
        );

        $this->chargeQuota($request, 'vendor');

        return response()->json([
            'data' => ['title' => $title],
        ]);
    }

    public function descriptionAutoFill(Request $request): JsonResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'langCode' => ['nullable', 'string', 'max:20'],
            'module_type' => ['nullable', 'string', 'max:50'],
            'length' => ['nullable', 'in:short,long'],
        ]);

        if ($denied = $this->checkQuota($request, 'vendor')) {
            return $denied;
        }

        $description = $this->autoFillService->descriptionAutoFill(
            $data['name'],
            $data['langCode'] ?? null,
            $data['module_type'] ?? config('module.current_module_type'),
            ($data['length'] ?? null) === 'short'
        );

        $this->chargeQuota($request, 'vendor');

        return response()->json([
            'data' => ['description' => $description],
        ]);
    }

    public function generalSetupAutoFill(Request $request): JsonResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'description' => ['required', 'string'],
            'store_id' => ['nullable', 'integer'],
            'module_id' => ['nullable', 'integer'],
            'module_type' => ['nullable', 'string', 'max:50'],
        ]);

        if ($denied = $this->checkQuota($request, 'vendor')) {
            return $denied;
        }

        $result = $this->autoFillService->generalSetupAutoFill(
            $data['name'],
            $data['description'],
            isset($data['store_id']) ? (int) $data['store_id'] : null,
            $data['module_type'] ?? config('module.current_module_type'),
            isset($data['module_id']) ? (int) $data['module_id'] : config('module.current_module_id')
        );

        $this->chargeQuota($request, 'vendor');

        return response()->json(['data' => $result]);
    }

    public function priceOthersAutoFill(Request $request): JsonResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'description' => ['nullable', 'string'],
        ]);

        if ($denied = $this->checkQuota($request, 'vendor')) {
            return $denied;
        }

        $result = $this->autoFillService->priceOthersAutoFill(
            $data['name'],
            $data['description'] ?? null
        );

        $this->chargeQuota($request, 'vendor');

        return response()->json(['data' => $result]);
    }

    public function seoSectionAutoFill(Request $request): JsonResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'description' => ['nullable', 'string'],
        ]);

        if ($denied = $this->checkQuota($request, 'vendor')) {
            return $denied;
        }

        $result = $this->autoFillService->seoSectionAutoFill(
            $data['name'],
            $data['description'] ?? null
        );

        $this->chargeQuota($request, 'vendor');

        return response()->json(['data' => $result]);
    }

    public function generateOtherVariationData(Request $request): JsonResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'description' => ['required', 'string'],
            'module_type' => ['nullable', 'string', 'max:50'],
        ]);

        $quotaKind = $request->input('requestType') === 'image' ? 'image' : 'vendor';
        if ($denied = $this->checkQuota($request, $quotaKind, legacyEnvelope: true)) {
            return $denied;
        }

        $result = $this->autoFillService->otherVariationSetupAutoFill(
            $data['name'],
            $data['description'],
            $data['module_type'] ?? config('module.current_module_type')
        );

        $this->chargeQuota($request, $quotaKind);

        return response()->json([
            'data' => $result,
            'status' => 'success',
        ]);
    }

    public function variationSetupAutoFill(Request $request): JsonResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'description' => ['required', 'string'],
        ]);

        if ($denied = $this->checkQuota($request, 'vendor')) {
            return $denied;
        }

        $result = $this->autoFillService->variationSetupAutoFill(
            $data['name'],
            $data['description']
        );

        $this->chargeQuota($request, 'vendor');

        return response()->json([
            'data' => $result,
            'status' => 'success',
        ]);
    }

    public function analyzeImageAutoFill(Request $request): JsonResponse
    {
        $request->validate([
            'image' => ['required', 'image', 'max:5120'],
        ]);

        if ($denied = $this->checkQuota($request, 'image')) {
            return $denied;
        }

        $file = $request->file('image');
        $mime = $file->getMimeType() ?: 'image/png';
        $dataUrl = 'data:' . $mime . ';base64,' . base64_encode((string) file_get_contents($file->getRealPath()));

        $title = $this->autoFillService->imageAnalysisAutoFill($dataUrl, $file->getClientOriginalName());

        $this->chargeQuota($request, 'vendor');

        return response()->json([
            'data' => ['title' => $title],
        ]);
    }

    public function generateTitleSuggestions(Request $request): JsonResponse
    {
        $data = $request->validate([
            'keywords' => ['required', 'string', 'max:255'],
        ]);

        if ($denied = $this->checkQuota($request, 'vendor')) {
            return $denied;
        }

        $keywords = array_map('trim', explode(',', $data['keywords']));
        $titles = $this->autoFillService->generateTitleSuggestions($keywords);

        $this->chargeQuota($request, 'vendor');

        return response()->json([
            'data' => ['titles' => $titles],
        ]);
    }

    private function checkQuota(Request $request, string $gatedType, bool $legacyEnvelope = false): ?JsonResponse
    {
        $storeId = (int) $request->input('store_id', 0);
        if ($request->input('requestType') !== $gatedType || $storeId <= 0) {
            return null;
        }

        $settingKey = $gatedType === 'image' ? 'image_upload_limit_for_ai' : 'section_wise_ai_limit';
        $counterCol = $gatedType === 'image' ? 'image_wise_ai_use_count' : 'section_wise_ai_use_count';
        $limit = (int) (BusinessSetting::query()->where('key', $settingKey)->value('value') ?? 0);
        $used = (int) (StoreConfig::query()->where('store_id', $storeId)->value($counterCol) ?? 0);

        if ($limit <= 0 || $used >= $limit) {
            $message = $gatedType === 'image'
                ? 'You have reached the limit of AI usage via image.'
                : 'You have reached the limit of AI usage.';

            if ($legacyEnvelope) {
                return response()->json([
                    'errors' => [['code' => 'order', 'message' => $message]],
                ], 403);
            }

            return response()->json(['message' => $message], 403);
        }

        return null;
    }

    private function chargeQuota(Request $request, string $counterType): void
    {
        $storeId = (int) $request->input('store_id', 0);
        if ($storeId <= 0 || ! in_array($request->input('requestType'), ['vendor', 'image'], true)) {
            return;
        }

        $col = $counterType === 'image' ? 'image_wise_ai_use_count' : 'section_wise_ai_use_count';
        $config = StoreConfig::query()->firstOrNew(['store_id' => $storeId]);
        if ($config->exists) {
            $config->increment($col, 1);
        } else {
            $config->fill([$col => 1])->save();
        }
    }
}
