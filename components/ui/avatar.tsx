import type { User } from '../../shared/types';

export function Avatar({ user, small = false }: { user: User; small?: boolean }) {
  return (
    <span
      className={`avatar avatar-${user.color} ${small ? 'avatar-small' : ''}`}
      title={user.name}
    >
      {user.initials}
    </span>
  );
}
