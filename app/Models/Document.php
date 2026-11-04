<?php

namespace App\Models;

use App\Enums\DocumentKind;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\MorphMany;

/**
 * A markdown page: a doc or a meeting note.
 *
 * @property int $id
 * @property int $user_id
 * @property int|null $project_id
 * @property string $uid
 * @property DocumentKind $kind
 * @property string $title
 * @property string $body
 * @property string|null $meeting_date
 * @property int $position
 */
class Document extends Model
{
    protected $guarded = ['id'];

    protected function casts(): array
    {
        return [
            'kind' => DocumentKind::class,
        ];
    }

    /** @return BelongsTo<User, $this> */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    /** @return BelongsTo<Project, $this> */
    public function project(): BelongsTo
    {
        return $this->belongsTo(Project::class);
    }

    /** @return MorphMany<Attachment, $this> */
    public function attachments(): MorphMany
    {
        return $this->morphMany(Attachment::class, 'attachable')->orderBy('position');
    }
}
