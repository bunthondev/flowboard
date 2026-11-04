<?php

namespace App\Enums;

enum RoomRole: string
{
    case Editor = 'editor';
    case Viewer = 'viewer';
}
