<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class EmailTemplate extends Model
{
    use HasFactory;

    protected $table = 'email_templates';

    protected $fillable = [
        'title',
        'body',
        'background_image',
        'image',
        'logo',
        'icon',
        'button_name',
        'button_url',
        'footer_text',
        'copyright_text',
        'type',
        'email_type',
        'email_template',
        'privacy',
        'refund',
        'cancelation',
        'contact',
        'facebook',
        'instagram',
        'twitter',
        'linkedin',
        'pinterest',
        'status',
        'body_2',
    ];

    protected function casts(): array
    {
        return [
            'privacy' => 'boolean',
            'refund' => 'boolean',
            'cancelation' => 'boolean',
            'contact' => 'boolean',
            'facebook' => 'boolean',
            'instagram' => 'boolean',
            'twitter' => 'boolean',
            'linkedin' => 'boolean',
            'pinterest' => 'boolean',
            'status' => 'boolean',
        ];
    }
}
