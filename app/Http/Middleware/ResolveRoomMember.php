<?php

namespace App\Http\Middleware;

use App\Services\Rooms\RoomAccess;
use Closure;
use Illuminate\Auth\GenericUser;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Broadcasting auth needs a "user", but rooms are open to guests. For the channel auth request,
 * the user is this browser session's room member identity (its client id), signed in or not.
 */
class ResolveRoomMember
{
    public function __construct(private readonly RoomAccess $access) {}

    public function handle(Request $request, Closure $next): Response
    {
        $member = new GenericUser(['id' => $this->access->clientId()]);
        $request->setUserResolver(fn () => $member);

        return $next($request);
    }
}
