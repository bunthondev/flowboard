<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * An acceptance criterion (checklist line) of a task.
 *
 * @property int $id
 * @property int $task_id
 * @property string $uid
 * @property string $text
 * @property bool $done
 * @property int $position
 */
class TaskCriterion extends Model
{
    public $timestamps = false;

    protected $table = 'task_criteria';

    protected $guarded = ['id'];

    protected function casts(): array
    {
        return [
            'done' => 'boolean',
        ];
    }

    /** @return BelongsTo<Task, $this> */
    public function task(): BelongsTo
    {
        return $this->belongsTo(Task::class);
    }
}
