<?php

namespace App\Scopes;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Scope;
use Illuminate\Support\Facades\Auth;

class ZoneScope implements Scope
{
    public function apply(Builder $builder, Model $model): void
    {
        if (! Auth::guard('admin')->check()) {
            return;
        }

        $admin = Auth::guard('admin')->user();
        if ($admin && $admin->zone_id !== null) {
            $column = $model->getTable() === 'zones' ? 'id' : 'zone_id';
            $builder->where($model->getTable().'.'.$column, $admin->zone_id);
        }
    }
}
