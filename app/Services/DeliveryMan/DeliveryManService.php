<?php

namespace App\Services\DeliveryMan;

use App\Models\DeliveryMan;
use App\Models\DeliveryManWallet;
use App\Support\FileStorage;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;

class DeliveryManService
{
    /**
     * Create a panel-managed deliveryman and provision their wallet.
     * Standalone DM-app fields (referral codes, loyalty points, picture-upload flags) are disabled.
     *
     * @param  array<int, UploadedFile>  $identityFiles
     */
    public function create(array $data, ?UploadedFile $image = null, array $identityFiles = []): DeliveryMan
    {
        return DB::transaction(function () use ($data, $image, $identityFiles) {
            $imagePath = $image ? FileStorage::uploadImage('delivery-man', $image) : null;
            $identityPaths = [];

            foreach ($identityFiles as $file) {
                if ($file instanceof UploadedFile) {
                    $identityPaths[] = FileStorage::uploadImage('delivery-man', $file);
                }
            }

            $deliveryMan = DeliveryMan::query()->create([
                'f_name' => $data['f_name'],
                'l_name' => $data['l_name'] ?? null,
                'phone' => $data['phone'],
                'email' => $data['email'] ?? null,
                'identity_type' => $data['identity_type'] ?? null,
                'identity_number' => $data['identity_number'] ?? null,
                'identity_image' => json_encode($identityPaths),
                'image' => $imagePath,
                'password' => Hash::make($data['password']),
                'zone_id' => ! empty($data['zone_id']) ? (int) $data['zone_id'] : null,
                'area_id' => ! empty($data['area_id']) ? (int) $data['area_id'] : null,
                'zip_code_id' => ! empty($data['zip_code_id']) ? (int) $data['zip_code_id'] : null,
                'vehicle_id' => ! empty($data['vehicle_id']) ? (int) $data['vehicle_id'] : null,
                'type' => $data['type'] ?? 'zone_wise',
                'store_id' => ! empty($data['store_id']) ? (int) $data['store_id'] : null,
                'vendor_id' => ! empty($data['vendor_id']) ? (int) $data['vendor_id'] : null,
                'earning' => array_key_exists('earning', $data) ? (bool) $data['earning'] : false,
                'status' => array_key_exists('status', $data) ? (bool) $data['status'] : true,
                'active' => array_key_exists('active', $data) ? (bool) $data['active'] : true,
                'application_status' => 'approved',
                'is_delivery' => array_key_exists('is_delivery', $data) ? (bool) $data['is_delivery'] : true,
                'is_ride' => false,
                'current_orders' => 0,
                'order_count' => 0,
                'assigned_order_count' => 0,
                'loyalty_point' => 0,
                'ref_code' => null,
                'ref_by' => null,
            ]);

            $this->ensureWallet($deliveryMan);

            return $deliveryMan;
        });
    }

    /**
     * @param  array<int, UploadedFile>  $identityFiles
     */
    public function update(DeliveryMan $deliveryMan, array $data, ?UploadedFile $image = null, array $identityFiles = []): DeliveryMan
    {
        return DB::transaction(function () use ($deliveryMan, $data, $image, $identityFiles) {
            if ($image) {
                $deliveryMan->image = FileStorage::uploadImage('delivery-man', $image, $deliveryMan->image);
            }

            if ($identityFiles !== []) {
                $identityPaths = [];
                foreach ($identityFiles as $file) {
                    if ($file instanceof UploadedFile) {
                        $identityPaths[] = FileStorage::uploadImage('delivery-man', $file);
                    }
                }
                if ($identityPaths !== []) {
                    $deliveryMan->identity_image = json_encode($identityPaths);
                }
            }

            $deliveryMan->f_name = $data['f_name'];
            $deliveryMan->l_name = $data['l_name'] ?? null;
            $deliveryMan->phone = $data['phone'];
            $deliveryMan->email = $data['email'] ?? null;
            $deliveryMan->identity_type = $data['identity_type'] ?? $deliveryMan->identity_type;
            $deliveryMan->identity_number = $data['identity_number'] ?? $deliveryMan->identity_number;
            $deliveryMan->zone_id = array_key_exists('zone_id', $data)
                ? (! empty($data['zone_id']) ? (int) $data['zone_id'] : null)
                : $deliveryMan->zone_id;
            $deliveryMan->area_id = array_key_exists('area_id', $data)
                ? (! empty($data['area_id']) ? (int) $data['area_id'] : null)
                : $deliveryMan->area_id;
            $deliveryMan->zip_code_id = array_key_exists('zip_code_id', $data)
                ? (! empty($data['zip_code_id']) ? (int) $data['zip_code_id'] : null)
                : $deliveryMan->zip_code_id;
            $deliveryMan->vehicle_id = array_key_exists('vehicle_id', $data)
                ? (! empty($data['vehicle_id']) ? (int) $data['vehicle_id'] : null)
                : $deliveryMan->vehicle_id;
            $deliveryMan->type = $data['type'] ?? $deliveryMan->type;

            if (array_key_exists('earning', $data)) {
                $deliveryMan->earning = (bool) $data['earning'];
            }
            if (array_key_exists('active', $data)) {
                $deliveryMan->active = (bool) $data['active'];
            }
            if (array_key_exists('status', $data)) {
                $deliveryMan->status = (bool) $data['status'];
            }
            if (! empty($data['password'])) {
                $deliveryMan->password = Hash::make($data['password']);
            }

            $deliveryMan->save();

            return $deliveryMan;
        });
    }

    public function toggleActive(DeliveryMan $deliveryMan, ?bool $active = null): bool
    {
        $deliveryMan->active = $active ?? ! $deliveryMan->active;
        $deliveryMan->save();

        return (bool) $deliveryMan->active;
    }

    public function toggleStatus(DeliveryMan $deliveryMan, ?bool $status = null): bool
    {
        $deliveryMan->status = $status ?? ! $deliveryMan->status;
        $deliveryMan->save();

        return (bool) $deliveryMan->status;
    }

    public function updateApplicationStatus(DeliveryMan $deliveryMan, string $status): DeliveryMan
    {
        return DB::transaction(function () use ($deliveryMan, $status) {
            $deliveryMan->application_status = $status;
            if ($status === 'approved') {
                $deliveryMan->status = true;
                $this->ensureWallet($deliveryMan);
            } else {
                $deliveryMan->active = false;
            }
            $deliveryMan->save();

            return $deliveryMan;
        });
    }

    public function findAssignable(int $id, ?int $zoneId = null, ?int $storeId = null): ?DeliveryMan
    {
        return DeliveryMan::query()
            ->whereKey($id)
            ->where('status', 1)
            ->where('active', 1)
            ->where('application_status', 'approved')
            ->when($zoneId !== null, fn ($q) => $q->where('zone_id', $zoneId))
            ->when($storeId !== null, fn ($q) => $q->where(fn ($sub) => $sub->whereNull('store_id')->orWhere('store_id', $storeId)))
            ->first();
    }

    public function delete(DeliveryMan $deliveryMan): bool
    {
        if ((int) $deliveryMan->current_orders > 0) {
            return false;
        }

        return DB::transaction(function () use ($deliveryMan) {
            DeliveryManWallet::query()->where('delivery_man_id', $deliveryMan->id)->delete();

            return (bool) $deliveryMan->delete();
        });
    }

    public function ensureWallet(DeliveryMan $deliveryMan): DeliveryManWallet
    {
        return DeliveryManWallet::query()->firstOrCreate(
            ['delivery_man_id' => $deliveryMan->id],
            [
                'collected_cash' => 0,
                'total_earning' => 0,
                'total_withdrawn' => 0,
                'pending_withdraw' => 0,
            ]
        );
    }
}
