export const jobKeys = {
  all: ["jobs"] as const,
  list: () => [...jobKeys.all, "list"] as const,
  detail: (id: string) => [...jobKeys.all, "detail", id] as const,
  notes: (id: string) => [...jobKeys.all, "detail", id, "notes"] as const,
  contacts: (id: string) => [...jobKeys.all, "detail", id, "contacts"] as const,
  events: (id: string) => [...jobKeys.all, "detail", id, "events"] as const,
}
