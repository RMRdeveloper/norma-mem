export function statusLabel(status: string): string {
  return status;
}

export function listOrDash(items: readonly string[] | undefined): string {
  return items === undefined || items.length === 0 ? "—" : items.join(", ");
}
