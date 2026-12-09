<?php

namespace App\Http\Controllers;

use App\Models\Gallery;
use App\Models\GalleryComment;
use App\Services\GalleryVisitor;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class GalleryInteractionController extends Controller
{
    public function toggleLike(Request $request, Gallery $gallery, GalleryVisitor $visitor, GalleryController $controller): JsonResponse
    {
        $controller->ensureCurrentTrip($gallery);
        $liked = DB::transaction(function () use ($request, $gallery, $visitor) {
            $gallery = Gallery::whereKey($gallery->id)->lockForUpdate()->firstOrFail();
            $query = $gallery->likes()->where(fn (Builder $query) => $visitor->scopeOwner($query, $request));
            if ($query->exists()) {
                $query->delete();

                return false;
            }
            $gallery->likes()->create([
                'user_id' => $request->user()?->id,
                'visitor_hash' => $request->user() ? null : $visitor->hash($request),
            ]);

            return true;
        });

        return response()->json(['liked' => $liked, 'count' => $gallery->likes()->count()]);
    }

    public function comments(Request $request, Gallery $gallery, GalleryVisitor $visitor, GalleryController $controller): JsonResponse
    {
        $controller->ensureCurrentTrip($gallery);
        $comments = $gallery->comments()->latest('id')->paginate(20)->through(fn (GalleryComment $comment) => $this->commentData($request, $visitor, $comment));

        return response()->json($comments);
    }

    public function storeComment(Request $request, Gallery $gallery, GalleryVisitor $visitor, GalleryController $controller): JsonResponse
    {
        $controller->ensureCurrentTrip($gallery);
        $data = $request->validate(['body' => ['required', 'string', 'max:1000']]);
        $comment = $gallery->comments()->create([
            'user_id' => $request->user()?->id,
            'visitor_hash' => $request->user() ? null : $visitor->hash($request),
            'author_name' => $request->user()->name ?? 'Tamu',
            'body' => $data['body'],
        ]);

        return response()->json($this->commentData($request, $visitor, $comment), 201);
    }

    public function destroyComment(Request $request, Gallery $gallery, GalleryComment $comment, GalleryVisitor $visitor, GalleryController $controller): JsonResponse
    {
        $controller->ensureCurrentTrip($gallery);
        abort_unless($comment->gallery_id === $gallery->id, 404);
        abort_unless($visitor->canDelete($request, $comment), 403);
        $comment->delete();

        return response()->json(['deleted' => true]);
    }

    /** @return array<string, mixed> */
    private function commentData(Request $request, GalleryVisitor $visitor, GalleryComment $comment): array
    {
        return [
            'id' => $comment->id,
            'author' => $comment->author_name,
            'body' => $comment->body,
            'createdAt' => $comment->created_at?->toIso8601String(),
            'canDelete' => $visitor->canDelete($request, $comment),
        ];
    }
}
