<?php

namespace App\Support\Flowboard;

use stdClass;

/**
 * Server-side check of whiteboard elements: the renderers dereference these fields, so a malformed element
 * from one client must never reach the others. Port of isValidElement / cleanElements in utils/ops.ts.
 */
final class ElementValidator
{
    public const TYPES = ['artboard', 'stroke', 'card', 'step', 'text', 'shape', 'image', 'arrow', 'branch'];

    /** Only embedded images of these types (never remote or javascript: URLs) */
    private const IMAGE_SRC_RE = '/^data:image\/(png|jpeg|webp|gif|svg\+xml)[;,]/';

    public static function isValid(mixed $el): bool
    {
        if (! $el instanceof stdClass) {
            return false;
        }

        $id = Json::get($el, 'id');
        $type = Json::get($el, 'type');

        if (! is_string($id) || $id === '' || mb_strlen($id) > Limits::MAX_ID_LEN) {
            return false;
        }

        if (! is_string($type) || ! in_array($type, self::TYPES, true)) {
            return false;
        }

        return match ($type) {
            'artboard', 'card', 'shape' => self::numbers($el, 'x', 'y', 'width', 'height'),
            'image' => self::numbers($el, 'x', 'y', 'width', 'height') && self::isImageSrc(Json::get($el, 'src')),
            'step' => self::numbers($el, 'x', 'y', 'radius'),
            'text' => self::numbers($el, 'x', 'y'),
            'stroke' => self::isPoints(Json::get($el, 'points')),
            default => self::isPoint(Json::get($el, 'startPoint'))
                && self::isPoint(Json::get($el, 'endPoint'))
                && self::optional($el, 'branchTargets', self::isPoints(...))
                && self::optional($el, 'cornerWaypoints', self::isPoints(...))
                && self::optional($el, 'cornerWaypoint', self::isPoint(...)),
        };
    }

    /**
     * Valid elements only, duplicate ids dropped (first wins).
     *
     * @return list<stdClass>
     */
    public static function clean(mixed $list): array
    {
        $seen = [];
        $out = [];

        foreach (Json::list($list) as $el) {
            if (! self::isValid($el) || isset($seen[$el->id])) {
                continue;
            }

            $seen[$el->id] = true;
            $out[] = $el;
        }

        return $out;
    }

    private static function numbers(stdClass $el, string ...$keys): bool
    {
        foreach ($keys as $key) {
            if (! Json::isNumber(Json::get($el, $key))) {
                return false;
            }
        }

        return true;
    }

    private static function isImageSrc(mixed $src): bool
    {
        return is_string($src) && strlen($src) <= Limits::MAX_IMAGE_SRC && preg_match(self::IMAGE_SRC_RE, $src) === 1;
    }

    private static function isPoint(mixed $p): bool
    {
        return $p instanceof stdClass && Json::isNumber(Json::get($p, 'x')) && Json::isNumber(Json::get($p, 'y'));
    }

    private static function isPoints(mixed $v): bool
    {
        if (! is_array($v) || ! array_is_list($v)) {
            return false;
        }

        foreach ($v as $p) {
            if (! self::isPoint($p)) {
                return false;
            }
        }

        return true;
    }

    /**
     * @param  callable(mixed): bool  $check
     */
    private static function optional(stdClass $el, string $key, callable $check): bool
    {
        return ! property_exists($el, $key) || $check($el->{$key});
    }
}
