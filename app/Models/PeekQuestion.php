<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Model;

#[Fillable(['question', 'answer_hash'])]
#[Hidden(['answer_hash'])]
class PeekQuestion extends Model {}
