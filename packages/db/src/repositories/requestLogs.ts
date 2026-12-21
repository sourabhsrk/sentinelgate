import { prisma } from "../client.ts";
import type { Prisma } from "../generated/client.ts";

export type RequestLogInsert = Prisma.RequestLogCreateManyInput;

export async function insertRequestLogs(rows: RequestLogInsert[]): Promise<number> {
  if (!rows.length) return 0;
  const { count } = await prisma.requestLog.createMany({ data: rows, skipDuplicates: true });
  return count;
}
