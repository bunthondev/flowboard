<?php

namespace App\Support\Flowboard;

use JsonException;
use stdClass;

/**
 * JSON for client payloads. Objects decode to stdClass (never arrays), so `{}` stays `{}` and key order
 * survives a round trip: the client compares serialized boards, so a reordered or retyped key is a change.
 */
final class Json
{
    private const ENCODE_FLAGS = JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_LINE_TERMINATORS | JSON_THROW_ON_ERROR;

    /**
     * @throws JsonException
     */
    public static function decode(string $text): mixed
    {
        return json_decode($text, false, 512, JSON_THROW_ON_ERROR);
    }

    /**
     * @throws JsonException
     */
    public static function encode(mixed $value): string
    {
        return json_encode($value, self::ENCODE_FLAGS);
    }

    public static function isObject(mixed $value): bool
    {
        return $value instanceof stdClass;
    }

    /** A finite number, as JavaScript's `typeof v === 'number' && isFinite(v)` */
    public static function isNumber(mixed $value): bool
    {
        return is_int($value) || (is_float($value) && is_finite($value));
    }

    public static function str(mixed $value, int $max, string $fallback = ''): string
    {
        return is_string($value) ? mb_substr($value, 0, $max) : $fallback;
    }

    public static function num(mixed $value): int|float
    {
        return self::isNumber($value) ? $value : 0;
    }

    /**
     * Property of a decoded object, or null.
     */
    public static function get(mixed $object, string $key): mixed
    {
        return $object instanceof stdClass && property_exists($object, $key) ? $object->{$key} : null;
    }

    /**
     * @return list<mixed>
     */
    public static function list(mixed $value): array
    {
        return is_array($value) && array_is_list($value) ? $value : [];
    }

    /**
     * @return list<stdClass>
     */
    public static function objects(mixed $value): array
    {
        return array_values(array_filter(self::list($value), self::isObject(...)));
    }
}
