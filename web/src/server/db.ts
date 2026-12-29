import "server-only";

type Arg = string | number | null;

export async function query<T>(op: string, ...args: Arg[]): Promise<T[]> {
  const key = process.env.ATLAS_DB_KEY;
  if (!key) throw new Error("Missing ATLAS_DB_KEY");
  const response = await fetch("https://atlas-travel-db.vignesh2k.workers.dev", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + key },
    body: JSON.stringify({ op, args }),
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error("D1 " + op + " failed (" + response.status + ")");
  const rows = await response.json();
  for (const row of rows) {
    for (const field of ["document", "days", "interests"]) {
      if (typeof row[field] === "string") row[field] = JSON.parse(row[field]);
    }
    if ("is_saved" in row) row.is_saved = Boolean(row.is_saved);
  }
  return rows;
}

export async function one<T>(op: string, ...args: Arg[]): Promise<T | null> {
  return (await query<T>(op, ...args))[0] ?? null;
}
