<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\MorphTo;

/**
 * A file listed on a doc, meeting note or task. The bytes live in UserFile with the same uid.
 *
 * @property int $id
 * @property string $attachable_type
 * @property int $attachable_id
 * @property string $uid
 * @property string $name
 * @property string $mime
 * @property int $size
 * @property int $position
 */
class Attachment extends Model
{
    public const UPDATED_AT = null;

    protected $guarded = ['id'];

    /** @return MorphTo<Model, $this> */
    public function attachable(): MorphTo
    {
        return $this->morphTo();
    }
}
