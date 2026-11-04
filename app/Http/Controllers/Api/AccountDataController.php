<?php

namespace App\Http\Controllers\Api;

use App\Services\AccountSync\AccountDataSanitizer;
use App\Services\AccountSync\AccountSyncService;
use App\Services\Files\UserFileStore;
use App\Support\Flowboard\Json;
use App\Support\Flowboard\Limits;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * The signed-in user's synced workspace: what the local-first client keeps in localStorage.
 */
class AccountDataController extends ApiController
{
    public function __construct(
        private readonly AccountSyncService $sync,
        private readonly AccountDataSanitizer $sanitizer,
        private readonly UserFileStore $files,
    ) {}

    public function show(Request $request): JsonResponse
    {
        return $this->json($this->sync->read($request->user()));
    }

    public function update(Request $request): JsonResponse
    {
        $user = $request->user();
        $body = $this->body($request, Limits::MAX_ACCOUNT_BYTES + 1024);
        $data = $this->sanitizer->clean(Json::get($body, 'data'));
        $baseVersion = Json::get($body, 'baseVersion');

        if ($data === null || ! is_int($baseVersion)) {
            return $this->error('bad data', 400);
        }

        if (strlen(Json::encode($data)) > Limits::MAX_ACCOUNT_BYTES) {
            return $this->error('workspace too large to sync', 413);
        }

        $version = $this->sync->write($user, $data, $baseVersion);

        if ($version === null) {
            // another device saved in between: hand back its copy so the client can merge and retry
            return $this->error('conflict', 409, $this->sync->read($user));
        }

        $this->files->prune($user, $this->sync->referencedAttachmentIds($user->id));

        return $this->json(['version' => $version]);
    }
}
