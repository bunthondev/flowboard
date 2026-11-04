<?php

namespace App\Http\Controllers\Api;

use App\Services\Files\UserFileStore;
use App\Support\Flowboard\Limits;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use RuntimeException;

/**
 * Attachment bytes (tasks, docs, meeting notes) of the signed-in user, addressed by attachment id.
 */
class FileController extends ApiController
{
    /** Served bytes are user uploads: only these may render inline, and never as a page on this origin */
    private const SAFE_INLINE_TYPES = ['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/avif', 'image/bmp'];

    public function __construct(private readonly UserFileStore $files) {}

    public function show(Request $request, string $id): Response|JsonResponse
    {
        $file = preg_match(Limits::ATTACHMENT_ID_RE, $id) === 1 ? $this->files->find($request->user(), $id) : null;
        $bytes = $file ? $this->files->contents($file) : null;

        if ($bytes === null) {
            return $this->error('not found', 404);
        }

        return new Response($bytes, 200, [
            'Content-Type' => in_array($file->mime, self::SAFE_INLINE_TYPES, true) ? $file->mime : 'application/octet-stream',
            'Content-Disposition' => "attachment; filename*=UTF-8''".rawurlencode($file->name),
            'X-Content-Type-Options' => 'nosniff',
            'Content-Security-Policy' => "default-src 'none'; sandbox",
            'Cache-Control' => 'private, max-age=31536000, immutable',
        ]);
    }

    public function update(Request $request, string $id): JsonResponse
    {
        if (preg_match(Limits::ATTACHMENT_ID_RE, $id) !== 1) {
            return $this->error('bad id', 400);
        }

        $limitMb = Limits::MAX_ATTACHMENT_BYTES / 1024 / 1024;
        if ((int) $request->header('Content-Length', '0') > Limits::MAX_ATTACHMENT_BYTES) {
            return $this->error("file is over {$limitMb} MB", 413);
        }

        $name = mb_substr(rawurldecode((string) $request->header('X-File-Name', 'file')), 0, 200) ?: 'file';
        $mime = mb_substr(trim(explode(';', (string) $request->header('Content-Type', 'application/octet-stream'))[0]), 0, 100);

        try {
            $this->files->put($request->user(), $id, $request->getContent(), mb_scrub($name), $mime ?: 'application/octet-stream');
        } catch (RuntimeException $e) {
            return $this->error($e->getMessage(), 413);
        }

        return $this->json(['ok' => true], 201);
    }
}
