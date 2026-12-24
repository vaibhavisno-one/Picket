import { db } from "@picket/db";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function isAuthorized(request: Request): boolean {
  const configuredToken = process.env.BETA_ADMIN_TOKEN;
  const providedToken = request.headers.get("x-beta-admin-token");
  return Boolean(configuredToken && providedToken && providedToken === configuredToken);
}

export async function GET(request: Request) {
  if (!isAuthorized(request)) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const requestedStatus = searchParams.get("status") ?? "pending";
  const status = ["pending", "approved", "rejected", "all"].includes(requestedStatus) ? requestedStatus : null;
  if (!status) {
    return NextResponse.json({ error: "Invalid status filter." }, { status: 400 });
  }

  const requestedLimit = Number(searchParams.get("limit") ?? "50");
  const take = Number.isFinite(requestedLimit) ? Math.min(Math.max(Math.floor(requestedLimit), 1), 100) : 50;
  const requests = await db.betaRequest.findMany({
    where: status === "all" ? undefined : { status },
    orderBy: { createdAt: "asc" },
    take,
  });

  return NextResponse.json({ requests });
}
