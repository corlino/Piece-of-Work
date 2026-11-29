const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Row ids are UUIDs. A mistyped link can't match a row, so it's "not found" without asking the database. */
export function isUuid(value: string): boolean {
  return UUID.test(value)
}
