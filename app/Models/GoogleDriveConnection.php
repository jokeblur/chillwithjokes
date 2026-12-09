<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Model;

#[Fillable(['account_email', 'folder_id', 'refresh_token'])]
#[Hidden(['refresh_token'])]
class GoogleDriveConnection extends Model
{
    protected function casts(): array
    {
        return ['refresh_token' => 'encrypted'];
    }
}
