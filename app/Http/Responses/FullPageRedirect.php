<?php

namespace App\Http\Responses;

use Inertia\Inertia;
use Laravel\Fortify\Contracts\LoginResponse;
use Laravel\Fortify\Contracts\LogoutResponse;
use Laravel\Fortify\Contracts\RegisterResponse;
use Symfony\Component\HttpFoundation\Response;

/**
 * After signing in, registering or signing out, reload the whole page instead of an Inertia visit:
 * the whiteboard and the account pages use separate stylesheets, and the board re-reads the account
 * on load to start (or stop) syncing.
 */
class FullPageRedirect implements LoginResponse, LogoutResponse, RegisterResponse
{
    public function toResponse($request): Response
    {
        $url = $request->routeIs('logout') ? url('/') : $request->session()->pull('url.intended', url('/'));

        return $request->header('X-Inertia') ? Inertia::location($url) : redirect()->to($url);
    }
}
