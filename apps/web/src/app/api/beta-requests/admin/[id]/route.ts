import { db } from "@picket/db";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function isAuthorized(request: Request): boolean {
  const configuredToken = process.env.BETA_ADMIN_TOKEN;
  const providedToken = request.headers.get("x-beta-admin-token");
  return Boolean(configuredToken && providedToken && providedToken === configuredToken);
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!isAuthorized(request)) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  let body: { status?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Please send valid JSON." }, { status: 400 });
  }

  if (body.status !== "pending" && body.status !== "approved" && body.status !== "rejected") {
    return NextResponse.json({ error: "Status must be pending, approved, or rejected." }, { status: 400 });
  }

  const { id } = await context.params;
  const existing = await db.betaRequest.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Beta request not found." }, { status: 404 });
  }

  const updated = await db.betaRequest.update({
    where: { id },
    data: {
      status: body.status,
      reviewedAt: body.status === "pending" ? null : new Date(),
    },
  });

  return NextResponse.json({ request: updated });
}
