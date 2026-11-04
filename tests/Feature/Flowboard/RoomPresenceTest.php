<?php

namespace Tests\Feature\Flowboard;

use App\Models\Room;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * Presence-channel auth for room members, guests included (no account needed).
 */
class RoomPresenceTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        // tests boot with the null broadcaster: switch to Reverb (it signs auth locally) and register the channels on it
        config(['broadcasting.default' => 'reverb']);
        require base_path('routes/channels.php');
    }

    public function test_a_guest_with_a_room_link_joins_the_presence_channel(): void
    {
        $id = $this->call('POST', '/api/rooms', [], [], [], ['CONTENT_TYPE' => 'application/json', 'HTTP_ACCEPT' => 'application/json'], json_encode(['name' => 'Team', 'displayName' => 'Dara']))
            ->assertCreated()
            ->json('room.id');

        $response = $this->postJson('/broadcasting/auth', ['socket_id' => '1234.5678', 'channel_name' => "presence-room.{$id}"])->assertOk();

        $member = json_decode($response->json('channel_data'), true);
        $this->assertSame('Dara', $member['user_info']['name']);
        $this->assertSame('editor', $member['user_info']['role']);
        $this->assertSame($member['user_id'], $member['user_info']['id']);
    }

    public function test_without_a_room_link_the_channel_is_refused(): void
    {
        $room = Room::create(['name' => 'Private', 'edit_code' => 'FLOW-ABCDEF', 'view_token' => 'sample-view-token', 'owner_key_hash' => hash('sha256', 'k')]);

        $this->postJson('/broadcasting/auth', ['socket_id' => '1234.5678', 'channel_name' => "presence-room.{$room->id}"])->assertForbidden();
    }
}
