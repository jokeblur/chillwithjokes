<?php

namespace App\Services;

use App\Models\GalleryComment;
use App\Models\GalleryLike;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

class GalleryVisitor
{
    public function hash(Request $request): string
    {
        $token = $request->session()->get('gallery_visitor');
        if (! is_string($token)) {
            $token = Str::random(64);
            $request->session()->put('gallery_visitor', $token);
        }

        return hash('sha256', $token);
    }

    /** @param Builder<GalleryLike> $query */
    public function scopeOwner(Builder $query, Request $request): void
    {
        $hash = $this->hash($request);
        $query->where(function (Builder $query) use ($request, $hash) {
            $query->where('visitor_hash', $hash);
            if ($request->user()) {
                $query->orWhere('user_id', $request->user()->id);
            }
        });
    }

    public function canDelete(Request $request, GalleryComment $comment): bool
    {
        $user = $request->user();

        return ($user && $user->can('manage-trip'))
            || ($user && $comment->user_id !== null && $comment->user_id === $user->id)
            || ($comment->visitor_hash !== null && hash_equals($comment->visitor_hash, $this->hash($request)));
    }
}
