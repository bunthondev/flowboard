<?php

namespace Tests\Feature\Flowboard;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

class AccountDataTest extends TestCase
{
    use RefreshDatabase;

    public function test_guests_cannot_read_or_write_account_data(): void
    {
        $this->getJson('/api/account/data')->assertStatus(401)->assertExactJson(['error' => 'sign in required']);
        $this->putRaw('/api/account/data', '{}')->assertStatus(401);
    }

    public function test_a_new_account_has_no_data(): void
    {
        $this->actingAs(User::factory()->create())
            ->getJson('/api/account/data')
            ->assertOk()
            ->assertExactJson(['data' => null, 'version' => 0]);
    }

    public function test_the_workspace_reads_back_exactly_as_it_was_saved(): void
    {
        $this->actingAs(User::factory()->create());
        $data = $this->workspace();

        $this->putRaw('/api/account/data', json_encode(['data' => $data, 'baseVersion' => 0]))
            ->assertOk()
            ->assertExactJson(['version' => 1]);

        $read = $this->getJson('/api/account/data')->assertOk();

        // byte-for-byte: key order, empty objects and nested shapes are what the client compares
        $this->assertSame(json_encode(['data' => $data, 'version' => 1]), $this->compact($read));
    }

    public function test_a_stale_version_gets_the_newer_copy_back(): void
    {
        $this->actingAs(User::factory()->create());
        $this->putRaw('/api/account/data', json_encode(['data' => $this->workspace(), 'baseVersion' => 0]))->assertOk();

        $other = $this->workspace();
        $other['boards'][0]['name'] = 'From another device';

        $this->putRaw('/api/account/data', json_encode(['data' => $other, 'baseVersion' => 0]))
            ->assertStatus(409)
            ->assertJsonPath('error', 'conflict')
            ->assertJsonPath('version', 1)
            ->assertJsonPath('data.boards.0.name', 'Roadmap');
    }

    public function test_later_saves_update_change_and_remove_items(): void
    {
        $this->actingAs(User::factory()->create());
        $this->putRaw('/api/account/data', json_encode(['data' => $this->workspace(), 'baseVersion' => 0]))->assertOk();

        $next = $this->workspace();
        $next['boards'] = [$next['boards'][0]];
        $next['boards'][0]['elements'][0]['title'] = 'Edited';
        $next['tasks'][0]['status'] = 'done';
        $next['tasks'][0]['criteria'][0]['done'] = true;
        $next['docs'] = [];

        $this->putRaw('/api/account/data', json_encode(['data' => $next, 'baseVersion' => 1]))->assertExactJson(['version' => 2]);

        $read = $this->getJson('/api/account/data');
        $this->assertSame(json_encode(['data' => $next, 'version' => 2]), $this->compact($read));
        $this->assertDatabaseCount('boards', 1);
        $this->assertDatabaseCount('documents', 1); // the meeting note
        $this->assertDatabaseMissing('attachments', ['uid' => 'att-11111111-1111-4111-8111-111111111111']);
    }

    public function test_malformed_parts_are_dropped(): void
    {
        $this->actingAs(User::factory()->create());
        $data = $this->workspace();
        $data['boards'][0]['elements'][] = ['id' => 'bad', 'type' => 'card', 'x' => 'not a number'];
        $data['boards'][0]['elements'][] = ['id' => 'img', 'type' => 'image', 'x' => 0, 'y' => 0, 'width' => 1, 'height' => 1, 'src' => 'https://example.com/a.png'];
        $data['tasks'][0]['status'] = 'someday';
        $data['docs'][0]['projectId'] = 'prj-does-not-exist';

        $this->putRaw('/api/account/data', json_encode(['data' => $data, 'baseVersion' => 0]))->assertOk();

        $read = $this->getJson('/api/account/data');
        $read->assertJsonCount(2, 'data.boards.0.elements'); // card + arrow; both bad ones dropped
        $read->assertJsonPath('data.tasks.0.status', 'todo');
        $this->assertArrayNotHasKey('projectId', $read->json('data.docs.0'));
    }

    public function test_a_payload_without_boards_is_rejected(): void
    {
        $this->actingAs(User::factory()->create());

        $this->putRaw('/api/account/data', json_encode(['data' => ['boards' => []], 'baseVersion' => 0]))
            ->assertStatus(400)
            ->assertExactJson(['error' => 'bad data']);
    }

    private function putRaw(string $uri, string $body): TestResponse
    {
        return $this->call('PUT', $uri, [], [], [], ['CONTENT_TYPE' => 'application/json', 'HTTP_ACCEPT' => 'application/json'], $body);
    }

    /** The response body re-encoded the way json_encode() writes the expectation */
    private function compact(TestResponse $response): string
    {
        return json_encode(json_decode($response->getContent(), false));
    }

    /**
     * A workspace in the shape and key order the client syncs (mergeAccountData in accountData.ts), with sample data.
     *
     * @return array<string, mixed>
     */
    private function workspace(): array
    {
        $card = ['type' => 'card', 'id' => 'card-1', 'x' => 10, 'y' => 20.5, 'width' => 200, 'height' => 120, 'title' => 'Plan', 'bullets' => ['Draft', 'Review'], 'color' => '#2563eb', 'fontFamily' => 'Inter'];
        $arrow = ['id' => 'arrow-1', 'type' => 'arrow', 'startPoint' => ['x' => 0, 'y' => 0], 'endPoint' => ['x' => 50, 'y' => 60], 'color' => '#111', 'strokeWidth' => 2, 'style' => 'straight', 'startAttachment' => ['elementId' => 'card-1', 'side' => 'right']];

        return [
            'boards' => [
                ['id' => 'board-a', 'name' => 'Roadmap', 'elements' => [$card, $arrow], 'updatedAt' => 1767225600123],
                ['id' => 'board-b', 'name' => 'Empty', 'elements' => [], 'updatedAt' => 0],
            ],
            'deleted' => ['board-old' => 1767225600000, 'tpl-gone' => 1767225600001],
            'prefs' => ['gridType' => 'dots', 'extra' => new \stdClass],
            'prefsUpdatedAt' => 1767225600300,
            'ownerKeys' => ['0b6c7f3e-6a51-4c3e-9a77-0c1d2e3f4a5b' => 'sample-owner-key'],
            'templates' => [['id' => 'tpl-1', 'name' => 'Swimlane', 'elements' => [$card], 'updatedAt' => 1767225600200]],
            'projects' => [['id' => 'prj-general', 'name' => 'General', 'createdAt' => 1767225600000, 'updatedAt' => 1767225600400]],
            'docs' => [[
                'id' => 'doc-1', 'projectId' => 'prj-general', 'title' => 'Spec', 'body' => "# Spec\n\nFirst draft",
                'attachments' => [['id' => 'att-11111111-1111-4111-8111-111111111111', 'name' => 'notes.txt', 'type' => 'text/plain', 'size' => 12, 'createdAt' => 1767225600500]],
                'createdAt' => 1767225600000, 'updatedAt' => 1767225600600,
            ]],
            'tasks' => [[
                'id' => 'task-1', 'title' => 'Ship v1', 'description' => 'Release notes',
                'criteria' => [['id' => 'c1', 'text' => 'Tests pass', 'done' => false], ['id' => 'c2', 'text' => 'Docs', 'done' => true]],
                'attachments' => [], 'status' => 'in_progress', 'createdAt' => 1767225600000, 'updatedAt' => 1767225600700,
            ]],
            'meetings' => [[
                'id' => 'mtg-1', 'projectId' => 'prj-general', 'title' => 'Kickoff', 'body' => 'Agenda', 'date' => '2026-11-04',
                'attachments' => [], 'createdAt' => 1767225600000, 'updatedAt' => 1767225600800,
            ]],
        ];
    }
}
