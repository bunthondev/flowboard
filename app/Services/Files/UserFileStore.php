<?php

namespace App\Services\Files;

use App\Models\User;
use App\Models\UserFile;
use App\Support\Flowboard\Limits;
use Illuminate\Contracts\Filesystem\Factory as Filesystems;
use RuntimeException;

/**
 * Attachment bytes of signed-in users (tasks, docs, meeting notes), one file per attachment id.
 * Files nothing lists any more are pruned after a grace period: an upload may arrive before its item syncs.
 */
final class UserFileStore
{
    private const DISK = 'local';

    public function __construct(private readonly Filesystems $filesystems) {}

    public function find(User $user, string $uid): ?UserFile
    {
        return $user->files()->where('uid', $uid)->first();
    }

    /**
     * @throws RuntimeException with a user-facing message when the file or the user's storage is full
     */
    public function put(User $user, string $uid, string $bytes, string $name, string $mime): UserFile
    {
        $size = strlen($bytes);
        $limitMb = Limits::MAX_ATTACHMENT_BYTES / 1024 / 1024;

        if ($size > Limits::MAX_ATTACHMENT_BYTES) {
            throw new RuntimeException("file is over {$limitMb} MB");
        }

        $used = (int) $user->files()->where('uid', '!=', $uid)->sum('size');

        if ($used + $size > Limits::MAX_FILES_BYTES_PER_USER) {
            throw new RuntimeException('attachment storage is full: remove some files first');
        }

        $path = "flowboard/files/{$user->id}/{$uid}";
        $this->filesystems->disk(self::DISK)->put($path, $bytes);

        return $user->files()->updateOrCreate(['uid' => $uid], [
            'name' => $name,
            'mime' => $mime,
            'size' => $size,
            'disk' => self::DISK,
            'path' => $path,
        ]);
    }

    public function contents(UserFile $file): ?string
    {
        return $this->filesystems->disk($file->disk)->get($file->path);
    }

    /**
     * Delete the user's files that no doc, meeting note or task lists any more (after the grace period).
     *
     * @param  list<string>  $referenced  attachment ids still in use
     */
    public function prune(User $user, array $referenced): void
    {
        $stale = $user->files()
            ->whereNotIn('uid', $referenced)
            ->where('updated_at', '<', now()->subSeconds(Limits::FILE_GRACE_SECONDS))
            ->get();

        foreach ($stale as $file) {
            $this->filesystems->disk($file->disk)->delete($file->path);
            $file->delete();
        }
    }
}
