const STATUS_LABELS: Readonly<Record<string, string>> = {
  active: "activa",
  deprecated: "deprecada",
};

export function statusLabel(status: string): string {
  return STATUS_LABELS[status] ?? status;
}

export function listOrDash(items: readonly string[] | undefined): string {
  return items === undefined || items.length === 0 ? "—" : items.join(", ");
}
