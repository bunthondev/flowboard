<?php

namespace App\Support\Flowboard;

use Carbon\CarbonImmutable;
use DateTimeInterface;

/**
 * The client stamps everything in epoch milliseconds (Date.now()); the database stores timestamptz(3).
 */
final class Ms
{
    /** JavaScript Date range: ±8.64e15 ms */
    private const MAX = 8_640_000_000_000_000;

    public static function toDate(int|float $ms): CarbonImmutable
    {
        $ms = abs($ms) <= self::MAX ? (int) round($ms) : 0;

        return CarbonImmutable::createFromTimestampMs($ms, 'UTC');
    }

    public static function fromDate(?DateTimeInterface $date): int
    {
        return $date === null ? 0 : (int) CarbonImmutable::instance($date)->getTimestampMs();
    }

    /** Database literal with millisecond precision (the query builder would drop the milliseconds of a DateTime) */
    public static function toDb(int|float $ms): string
    {
        return self::toDate($ms)->format('Y-m-d H:i:s.vP');
    }

    public static function fromDb(?string $value): int
    {
        return $value === null ? 0 : (int) CarbonImmutable::parse($value)->getTimestampMs();
    }

    public static function now(): int
    {
        return (int) CarbonImmutable::now()->getTimestampMs();
    }
}
