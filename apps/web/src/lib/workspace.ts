import "server-only";
import { cache } from "react";
import { getOrgOverview, prisma } from "@sentinelgate/db";
import { WORKSPACE_ORG_ID } from "./settings";

export const getOrgName = cache(async (): Promise<string> => {
  const org = await prisma.organization.findUnique({ where: { id: WORKSPACE_ORG_ID }, select: { name: true } });
  return org?.name ?? "Workspace not found";
});

export const getOverview = cache(() => getOrgOverview(WORKSPACE_ORG_ID));
