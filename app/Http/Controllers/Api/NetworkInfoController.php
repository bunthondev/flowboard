<?php

namespace App\Http\Controllers\Api;

use Illuminate\Http\JsonResponse;

/**
 * Local development only: this machine's Wi-Fi/LAN address, so share links work on other devices
 * on the same network. Outside the local environment it reports nothing.
 */
class NetworkInfoController extends ApiController
{
    public function __invoke(): JsonResponse
    {
        if (! app()->environment('local')) {
            return $this->json(['ip' => null]);
        }

        foreach (['en0', 'en1', 'eth0', 'wlan0'] as $interface) {
            foreach (net_get_interfaces()[$interface]['unicast'] ?? [] as $address) {
                $ip = $address['address'] ?? '';
                if (filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_IPV4) && ! str_starts_with($ip, '127.')) {
                    return $this->json(['ip' => $ip]);
                }
            }
        }

        return $this->json(['ip' => 'localhost']);
    }
}
