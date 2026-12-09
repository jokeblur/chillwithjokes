<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;

#[Fillable(['gallery_id', 'user_id', 'visitor_hash', 'author_name', 'body'])]
class GalleryComment extends Model {}
