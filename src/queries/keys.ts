export const queryKeys = {
  auth: {
    all: ['auth'] as const,
    me: () => [...queryKeys.auth.all, 'me'] as const,
  },
  health: {
    all: ['health'] as const,
    status: (pool: string) => [...queryKeys.health.all, 'status', pool] as const,
  },
  stock: {
    all: ['stock'] as const,
    current: (pool: string) => [...queryKeys.stock.all, pool] as const,
  },
  sessions: {
    all: ['sessions'] as const,
    list: () => [...queryKeys.sessions.all, 'list'] as const,
  },
  teams: {
    all: ['teams'] as const,
    list: (filters?: Record<string, any>) => [...queryKeys.teams.all, 'list', filters] as const,
    detail: (teamId: string | number) => [...queryKeys.teams.all, 'detail', String(teamId)] as const,
    roster: (teamId: string | number) => [...queryKeys.teams.all, 'roster', String(teamId)] as const,
  },
  invites: {
    all: ['invites'] as const,
    list: (filters?: Record<string, any>) => [...queryKeys.invites.all, 'list', filters] as const,
    detail: (orderCode: string) => [...queryKeys.invites.all, 'detail', orderCode] as const,
  },
  members: {
    all: ['members'] as const,
    expiringAll: ['members', 'expiring'] as const,
    expiring: (filters?: Record<string, any>) => [...queryKeys.members.all, 'expiring', filters] as const,
  },
  events: {
    all: ['events'] as const,
    list: (filters?: Record<string, any>) => [...queryKeys.events.all, 'list', filters] as const,
  },
  users: {
    all: ['users'] as const,
    list: () => [...queryKeys.users.all, 'list'] as const,
  },
  roles: {
    all: ['roles'] as const,
  },
  pools: {
    all: ['pools'] as const,
  },
  history: {
    all: ['history'] as const,
    list: (filters?: Record<string, any>) => [...queryKeys.history.all, 'list', filters] as const,
  },
  shops: {
    all: ['shops'] as const,
  },
  audit: {
    all: ['audit'] as const,
    list: (filters?: Record<string, any>) => [...queryKeys.audit.all, 'list', filters] as const,
  },
};

