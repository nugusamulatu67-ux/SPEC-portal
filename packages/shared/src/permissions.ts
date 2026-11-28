import type { Role } from './enums';

export const PERMISSIONS = [
  'membership:review',
  'members:manage',
  'members:suspend',
  'roles:assign',
  'events:create',
  'events:manage',
  'projects:manage',
  'learning:manage',
  'challenges:manage',
  'discussions:moderate',
  'opportunities:manage',
  'announcements:manage',
  'content:manage',
  'certificates:manage',
  'contact:manage',
  'reports:view',
  'audit:view',
  'settings:manage',
  'admins:manage',
] as const;

export type Permission = (typeof PERMISSIONS)[number];

const ADMIN_PERMISSIONS: Permission[] = [
  'membership:review',
  'members:manage',
  'members:suspend',
  'roles:assign',
  'events:create',
  'events:manage',
  'projects:manage',
  'learning:manage',
  'challenges:manage',
  'discussions:moderate',
  'opportunities:manage',
  'announcements:manage',
  'content:manage',
  'certificates:manage',
  'contact:manage',
  'reports:view',
];

export const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  MEMBER: [],
  EVENT_ORGANIZER: ['events:create'],
  ADMIN: ADMIN_PERMISSIONS,
  SUPER_ADMIN: [...ADMIN_PERMISSIONS, 'audit:view', 'settings:manage', 'admins:manage'],
};

export function permissionsForRole(role: Role): Permission[] {
  return [...ROLE_PERMISSIONS[role]];
}

export function hasPermission(role: Role, permission: Permission | Permission[]): boolean {
  const granted = ROLE_PERMISSIONS[role];
  const needed = Array.isArray(permission) ? permission : [permission];
  return needed.some((p) => granted.includes(p));
}

export function isStaffRole(role: Role): boolean {
  return role === 'ADMIN' || role === 'SUPER_ADMIN';
}

export function canAssignRole(actor: Role, target: Role): boolean {
  if (actor === 'SUPER_ADMIN') return true;
  if (actor === 'ADMIN') return target === 'MEMBER' || target === 'EVENT_ORGANIZER';
  return false;
}
