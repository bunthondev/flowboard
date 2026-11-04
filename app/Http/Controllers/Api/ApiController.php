<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Support\Flowboard\Json;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use JsonException;
use stdClass;
use Symfony\Component\HttpKernel\Exception\HttpException;

/**
 * Base for the Flowboard JSON API. Errors are `{ "error": "…" }`, the shape the client shows to the user.
 * Request bodies decode to objects (never arrays) so client payloads round-trip unchanged.
 */
abstract class ApiController extends Controller
{
    private const MAX_BODY_BYTES = 20 * 1024 * 1024;

    /**
     * @param  array<string, string>  $headers
     */
    protected function json(mixed $data, int $status = 200, array $headers = []): JsonResponse
    {
        return new JsonResponse($data, $status, $headers, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    }

    protected function error(string $message, int $status, mixed $extra = []): JsonResponse
    {
        return $this->json(['error' => $message, ...$extra], $status);
    }

    /**
     * The JSON body as an object (empty object for an empty body).
     *
     * @throws HttpException 400 / 413
     */
    protected function body(Request $request, int $maxBytes = self::MAX_BODY_BYTES): stdClass
    {
        $text = $request->getContent();

        if (strlen($text) > $maxBytes) {
            abort(413, 'request too large');
        }

        if ($text === '') {
            return new stdClass;
        }

        try {
            $body = Json::decode($text);
        } catch (JsonException) {
            abort(400, 'bad body');
        }

        if (! $body instanceof stdClass) {
            abort(400, 'bad body');
        }

        return $body;
    }
}
