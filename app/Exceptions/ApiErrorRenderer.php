<?php

namespace App\Exceptions;

use Illuminate\Auth\AuthenticationException;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Http\Exceptions\ThrottleRequestsException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Session\TokenMismatchException;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;
use Throwable;

/**
 * Errors under /api/* as `{ "error": "…" }`, the shape the whiteboard client shows to the user.
 */
final class ApiErrorRenderer
{
    public function __invoke(Throwable $e, Request $request): ?JsonResponse
    {
        if (! $request->is('api/*')) {
            return null;
        }

        [$status, $message] = match (true) {
            $e instanceof AuthenticationException => [401, 'sign in required'],
            $e instanceof ModelNotFoundException => [404, 'not found'],
            $e instanceof ThrottleRequestsException => [429, 'too many requests'],
            $e instanceof TokenMismatchException => [419, 'session expired: reload the page'],
            $e instanceof ValidationException => [422, $e->validator->errors()->first()],
            $e instanceof HttpExceptionInterface && $e->getStatusCode() === 404 => [404, 'not found'],
            $e instanceof HttpExceptionInterface => [$e->getStatusCode(), $e->getMessage() ?: $this->statusText($e->getStatusCode())],
            default => [500, 'server error'],
        };

        if ($status === 500 && config('app.debug')) {
            return null; // keep Laravel's debug output
        }

        return new JsonResponse(['error' => $message], $status, $e instanceof HttpExceptionInterface ? $e->getHeaders() : []);
    }

    private function statusText(int $status): string
    {
        return strtolower(Response::$statusTexts[$status] ?? 'error');
    }
}
