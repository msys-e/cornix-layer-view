export const OWNER_KEY = 'cornix-layer-view:owner';

export interface OwnerStorageEvent {
  key: string | null;
  newValue: string | null;
}

export function ownerValue(id: string, now: number): string {
  return id + ':' + now;
}

export function isSupersededBy(e: OwnerStorageEvent, myId: string): boolean {
  if (e.key !== OWNER_KEY || !e.newValue) return false;
  return !e.newValue.startsWith(myId + ':');
}

// Two pages polling the same keyboard receive each other's replies and both stall, so the
// newest page takes over and the older ones stop.
export class WindowOwner {
  readonly id = Math.random().toString(36).slice(2);
  superseded = false;

  constructor(
    private readonly storage: Pick<Storage, 'setItem'> | null,
    events: Pick<Window, 'addEventListener'>,
    private readonly onSuperseded: () => void,
  ) {
    events.addEventListener('storage', (e) => {
      if (!isSupersededBy(e, this.id)) return;
      this.superseded = true;
      this.onSuperseded();
    });
  }

  claim(): void {
    this.superseded = false;
    try { this.storage?.setItem(OWNER_KEY, ownerValue(this.id, Date.now())); } catch { /* storage may be blocked */ }
  }
}
