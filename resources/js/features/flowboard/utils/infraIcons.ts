// Vendor-neutral infrastructure icons (lucide, MIT) for architecture / deployment diagrams.
// A shape with shapeType `icon:<id>` draws as a tile with this icon above its label.
import {
    Activity,
    AppWindow,
    Archive,
    BadgeCheck,
    BellRing,
    Bot,
    Boxes,
    BrickWall,
    Cable,
    ChartColumn,
    Cloud,
    Cog,
    Container,
    Cpu,
    CreditCard,
    Database,
    DatabaseBackup,
    Earth,
    Fingerprint,
    FolderOpen,
    Gauge,
    GitBranch,
    HardDrive,
    Inbox,
    KeyRound,
    Laptop,
    Lock,
    Mail,
    MemoryStick,
    MessageSquare,
    Monitor,
    MonitorCog,
    Network,
    Plug,
    RadioTower,
    Rocket,
    Router,
    ScrollText,
    Search,
    Server,
    ServerCog,
    ShieldCheck,
    Signpost,
    Smartphone,
    Split,
    SquareFunction,
    Timer,
    User,
    Users,
    Warehouse,
    Waves,
    Waypoints,
    Webhook,
    Wifi,
    Workflow,
    type LucideIcon,
} from 'lucide-react';

export type InfraGroup =
    | 'Clients'
    | 'Network'
    | 'Compute'
    | 'Data'
    | 'Security'
    | 'Ops & integrations';
export const INFRA_GROUPS: InfraGroup[] = [
    'Clients',
    'Network',
    'Compute',
    'Data',
    'Security',
    'Ops & integrations',
];

export interface InfraIcon {
    id: string;
    name: string;
    group: InfraGroup;
    Icon: LucideIcon;
}

const icon =
    (group: InfraGroup) =>
    (id: string, name: string, Icon: LucideIcon): InfraIcon => ({
        id,
        name,
        group,
        Icon,
    });
const clients = icon('Clients');
const network = icon('Network');
const compute = icon('Compute');
const data = icon('Data');
const security = icon('Security');
const ops = icon('Ops & integrations');

export const INFRA_ICONS: InfraIcon[] = [
    clients('user', 'User', User),
    clients('users', 'Users', Users),
    clients('browser', 'Web app', AppWindow),
    clients('mobile', 'Mobile app', Smartphone),
    clients('laptop', 'Laptop', Laptop),
    clients('desktop', 'Desktop', Monitor),
    clients('bot', 'Bot / AI agent', Bot),

    network('internet', 'Internet', Earth),
    network('cloud', 'Cloud', Cloud),
    network('dns', 'DNS', Signpost),
    network('cdn', 'CDN / Edge', RadioTower),
    network('load-balancer', 'Load balancer', Split),
    network('api-gateway', 'API gateway', Waypoints),
    network('router', 'Router', Router),
    network('switch', 'Switch', Network),
    network('vpn', 'VPN', Cable),
    network('wifi', 'Wi-Fi', Wifi),

    compute('server', 'Server', Server),
    compute('app-server', 'App server', ServerCog),
    compute('vm', 'Virtual machine', MonitorCog),
    compute('container', 'Container', Container),
    compute('cluster', 'Cluster / K8s', Boxes),
    compute('function', 'Function', SquareFunction),
    compute('worker', 'Worker', Cog),
    compute('cron', 'Scheduled job', Timer),
    compute('cpu', 'CPU / GPU', Cpu),
    compute('workflow', 'Workflow', Workflow),

    data('database', 'Database', Database),
    data('backup', 'Backup', DatabaseBackup),
    data('cache', 'Cache', MemoryStick),
    data('object-storage', 'Object storage', Archive),
    data('disk', 'Disk / Volume', HardDrive),
    data('file-storage', 'File storage', FolderOpen),
    data('queue', 'Message queue', Inbox),
    data('stream', 'Event stream', Waves),
    data('search', 'Search index', Search),
    data('warehouse', 'Data warehouse', Warehouse),

    security('firewall', 'Firewall', BrickWall),
    security('waf', 'WAF / Security', ShieldCheck),
    security('identity', 'Identity / Auth', Fingerprint),
    security('secrets', 'Secrets / Keys', KeyRound),
    security('certificate', 'Certificate', BadgeCheck),
    security('lock', 'Private / Encrypted', Lock),

    ops('monitoring', 'Monitoring', Activity),
    ops('logs', 'Logs', ScrollText),
    ops('alerts', 'Alerts', BellRing),
    ops('dashboard', 'Dashboard', Gauge),
    ops('analytics', 'Analytics', ChartColumn),
    ops('repo', 'Repository', GitBranch),
    ops('deploy', 'CI/CD deploy', Rocket),
    ops('email', 'Email', Mail),
    ops('messaging', 'Chat / SMS', MessageSquare),
    ops('webhook', 'Webhook', Webhook),
    ops('payments', 'Payments', CreditCard),
    ops('third-party', 'Third-party API', Plug),
];

const BY_ID = new Map(INFRA_ICONS.map((i) => [i.id, i]));

/** `icon:server` -> the Server icon entry (unknown ids fall back to Server). */
export const getInfraIcon = (shapeType: string): InfraIcon =>
    BY_ID.get(shapeType.slice('icon:'.length)) ?? INFRA_ICONS[17];
export const isInfraShape = (shapeType: string | undefined): boolean =>
    !!shapeType && shapeType.startsWith('icon:');
