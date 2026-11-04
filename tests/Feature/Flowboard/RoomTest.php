<?php

namespace Tests\Feature\Flowboard;

use App\Events\RoomClosed;
use App\Events\RoomOpsApplied;
use App\Models\Room;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Event;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

class RoomTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        Event::fake([RoomOpsApplied::class, RoomClosed::class]);
    }

    public function test_a_guest_creates_a_room_and_gets_the_links_and_owner_key(): void
    {
        $response = $this->postRaw('/api/rooms', ['name' => 'Sprint planning', 'boards' => [$this->board()], 'displayName' => 'Dara'])
            ->assertCreated()
            ->assertJsonPath('room.name', 'Sprint planning')
            ->assertJsonPath('room.role', 'editor')
            ->assertJsonPath('room.owner', false)
            ->assertJsonPath('room.boards.0.elements.0.id', 'card-1');

        $this->assertMatchesRegularExpression('/^FLOW-[A-HJKMNP-Z2-9]{6}$/', $response->json('room.editCode'));
        $this->assertNotEmpty($response->json('ownerKey'));
        $this->assertNotSame($response->json('ownerKey'), Room::first()->owner_key_hash);
    }

    public function test_a_signed_in_creator_owns_the_room(): void
    {
        $this->actingAs(User::factory()->create(['name' => 'Sokha']));

        $this->postRaw('/api/rooms', ['name' => 'Mine'])
            ->assertCreated()
            ->assertJsonPath('room.owner', true)
            ->assertJsonPath('room.boards.0.name', 'Board 1');
    }

    public function test_editors_apply_ops_in_order_and_others_are_notified(): void
    {
        $room = $this->createRoom();

        $this->postRaw("/api/rooms/{$room['id']}/ops", ['ops' => [
            ['t' => 'upsert', 'boardId' => 'board-1', 'elements' => [$this->card('card-2', 'Second'), $this->card('card-1', 'Renamed')]],
            ['t' => 'order', 'boardId' => 'board-1', 'ids' => ['card-2', 'card-1']],
            ['t' => 'board.create', 'board' => ['id' => 'board-2', 'name' => 'Ideas', 'elements' => []]],
            ['t' => 'board.rename', 'boardId' => 'board-2', 'name' => '  Backlog  '],
        ]])->assertOk()->assertExactJson(['version' => 5]);

        $snapshot = $this->getJson("/api/rooms/{$room['id']}/snapshot")->assertOk();
        $snapshot->assertJsonPath('room.version', 5);
        $this->assertSame(['card-2', 'card-1'], array_column($snapshot->json('room.boards.0.elements'), 'id'));
        $snapshot->assertJsonPath('room.boards.0.elements.1.title', 'Renamed');
        $snapshot->assertJsonPath('room.boards.1.name', 'Backlog');

        $this->postRaw("/api/rooms/{$room['id']}/ops", ['ops' => [['t' => 'delete', 'boardId' => 'board-1', 'ids' => ['card-2']]]])->assertOk();
        $this->getJson("/api/rooms/{$room['id']}/snapshot")->assertJsonCount(1, 'room.boards.0.elements');

        Event::assertDispatched(RoomOpsApplied::class, fn (RoomOpsApplied $e) => $e->version === 5 && count($e->ops) === 4);
    }

    public function test_a_rejected_op_stops_the_batch_and_keeps_the_ones_before_it(): void
    {
        $room = $this->createRoom();

        $this->postRaw("/api/rooms/{$room['id']}/ops", ['ops' => [
            ['t' => 'upsert', 'boardId' => 'board-1', 'elements' => [$this->card('card-2', 'Kept')]],
            ['t' => 'upsert', 'boardId' => 'board-1', 'elements' => [['id' => 'x', 'type' => 'card']]],
            ['t' => 'upsert', 'boardId' => 'board-1', 'elements' => [$this->card('card-3', 'Never')]],
        ]])->assertStatus(422)->assertExactJson(['error' => 'invalid element', 'version' => 2, 'applied' => 1]);

        $ids = array_column($this->getJson("/api/rooms/{$room['id']}/snapshot")->json('room.boards.0.elements'), 'id');
        $this->assertSame(['card-1', 'card-2'], $ids);
    }

    public function test_the_last_board_cannot_be_deleted(): void
    {
        $room = $this->createRoom();

        $this->postRaw("/api/rooms/{$room['id']}/ops", ['ops' => [['t' => 'board.delete', 'boardId' => 'board-1']]])
            ->assertStatus(422)
            ->assertJsonPath('error', 'cannot delete the last board');
    }

    public function test_viewers_can_watch_but_not_edit(): void
    {
        $room = $this->createRoom();
        $this->flushSession();

        $this->getJson("/api/rooms/by-view/{$room['viewToken']}?name=Visitor")
            ->assertOk()
            ->assertJsonPath('room.role', 'viewer')
            ->assertJsonMissingPath('room.editCode')
            ->assertJsonMissingPath('room.viewToken');

        $this->postRaw("/api/rooms/{$room['id']}/ops", ['ops' => [['t' => 'delete', 'boardId' => 'board-1', 'ids' => ['card-1']]]])
            ->assertStatus(403)
            ->assertExactJson(['error' => 'read-only']);
    }

    public function test_joining_with_the_edit_code_works_with_or_without_the_prefix(): void
    {
        $room = $this->createRoom();
        $this->flushSession();

        $this->getJson('/api/rooms/by-code/'.strtolower(substr($room['editCode'], 5)))->assertOk()->assertJsonPath('room.id', $room['id']);
        $this->getJson('/api/rooms/by-code/FLOW-NOPE22')->assertNotFound()->assertExactJson(['error' => 'not found']);
    }

    public function test_without_a_link_there_is_no_access(): void
    {
        $room = $this->createRoom();
        $this->flushSession();

        $this->getJson("/api/rooms/{$room['id']}/snapshot")->assertForbidden()->assertExactJson(['error' => 'forbidden']);
        $this->postRaw("/api/rooms/{$room['id']}/ops", ['ops' => [['t' => 'delete', 'boardId' => 'board-1', 'ids' => []]]])->assertForbidden();
    }

    public function test_rotating_the_edit_link_revokes_the_old_code(): void
    {
        $room = $this->createRoom();
        $this->flushSession();
        $this->getJson("/api/rooms/by-code/{$room['editCode']}")->assertOk(); // a second editor joins with the old code

        $this->postRaw("/api/rooms/{$room['id']}/rotate", ['what' => 'edit'])->assertForbidden(); // not the owner

        $rotated = $this->postRaw("/api/rooms/{$room['id']}/rotate", ['what' => 'edit'], ['HTTP_X_OWNER_KEY' => $room['ownerKey']])->assertOk();
        $this->assertNotSame($room['editCode'], $rotated->json('room.editCode'));
        Event::assertDispatched(RoomClosed::class, fn (RoomClosed $e) => $e->role === 'editor' && $e->reason === 'link rotated');

        $this->flushSession();
        $this->getJson("/api/rooms/by-code/{$room['editCode']}")->assertNotFound();
    }

    public function test_the_owner_deletes_the_room(): void
    {
        $room = $this->createRoom();

        $this->deleteJson("/api/rooms/{$room['id']}", [], ['X-Owner-Key' => 'wrong'])->assertForbidden();
        $this->deleteJson("/api/rooms/{$room['id']}", [], ['X-Owner-Key' => $room['ownerKey']])->assertOk();

        $this->assertDatabaseCount('rooms', 0);
        $this->assertDatabaseCount('board_elements', 0);
        Event::assertDispatched(RoomClosed::class, fn (RoomClosed $e) => $e->role === 'all' && $e->reason === 'room deleted');
    }

    public function test_large_op_batches_are_fetched_by_version_instead_of_broadcast(): void
    {
        $room = $this->createRoom();
        $image = ['id' => 'img-1', 'type' => 'image', 'x' => 0, 'y' => 0, 'width' => 64, 'height' => 64, 'src' => 'data:image/png;base64,'.str_repeat('A', 20000)];

        $this->postRaw("/api/rooms/{$room['id']}/ops", ['ops' => [['t' => 'upsert', 'boardId' => 'board-1', 'elements' => [$image]]]])->assertOk();

        Event::assertDispatched(RoomOpsApplied::class, fn (RoomOpsApplied $e) => $e->ops === null && $e->broadcastWith()['ref'] === true);
        $this->getJson("/api/rooms/{$room['id']}/ops/2")->assertOk()->assertJsonPath('ops.0.elements.0.id', 'img-1');
    }

    public function test_a_bad_room_id_is_not_found(): void
    {
        $this->getJson('/api/rooms/not-a-uuid/snapshot')->assertNotFound();
        $this->getJson('/api/rooms/00000000-0000-4000-8000-000000000000/snapshot')->assertNotFound()->assertExactJson(['error' => 'not found']);
    }

    /**
     * @return array{id: string, editCode: string, viewToken: string, ownerKey: string}
     */
    private function createRoom(): array
    {
        $response = $this->postRaw('/api/rooms', ['name' => 'Team', 'boards' => [$this->board()]])->assertCreated();

        return [
            'id' => $response->json('room.id'),
            'editCode' => $response->json('room.editCode'),
            'viewToken' => $response->json('room.viewToken'),
            'ownerKey' => $response->json('ownerKey'),
        ];
    }

    /**
     * @return array<string, mixed>
     */
    private function board(): array
    {
        return ['id' => 'board-1', 'name' => 'Board 1', 'elements' => [$this->card('card-1', 'First')], 'updatedAt' => 0];
    }

    /**
     * @return array<string, mixed>
     */
    private function card(string $id, string $title): array
    {
        return ['id' => $id, 'type' => 'card', 'x' => 0, 'y' => 0, 'width' => 200, 'height' => 100, 'title' => $title, 'bullets' => [], 'color' => '#2563eb', 'fontFamily' => 'Inter'];
    }

    /**
     * @param  array<string, mixed>  $body
     * @param  array<string, string>  $server
     */
    private function postRaw(string $uri, array $body, array $server = []): TestResponse
    {
        return $this->call('POST', $uri, [], [], [], ['CONTENT_TYPE' => 'application/json', 'HTTP_ACCEPT' => 'application/json', ...$server], json_encode($body));
    }
}
