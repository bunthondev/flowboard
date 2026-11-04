<?php

namespace App\Enums;

/**
 * Docs (`doc-…`) and meeting notes (`mtg-…`) are both markdown pages, stored in one table.
 */
enum DocumentKind: string
{
    case Doc = 'doc';
    case Meeting = 'meeting';

    /** Client id prefix */
    public function idPrefix(): string
    {
        return match ($this) {
            self::Doc => 'doc-',
            self::Meeting => 'mtg-',
        };
    }
}
