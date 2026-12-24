import { db } from "@picket/db";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SUPPORTED_VENDORS = new Set(["OpenAI", "Anthropic", "Google", "Mistral", "Other"]);

function normalizeVendors(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter((vendor): vendor is string => typeof vendor === "string" && SUPPORTED_VENDORS.has(vendor)))];
}

function normalizeEmail(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const email = value.trim().toLowerCase();
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
  return email;
}

export async function POST(request: Request) {
  let body: { email?: unknown; vendors?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Please send valid JSON." }, { status: 400 });
  }

  const email = normalizeEmail(body.email);
  if (!email) {
    return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  }

  const vendors = normalizeVendors(body.vendors);
  const existing = await db.betaRequest.findUnique({ where: { email } });

  if (existing) {
    const mergedVendors = [...new Set([...existing.vendors, ...vendors])];
    await db.betaRequest.update({
      where: { email },
      data: { vendors: { set: mergedVendors } },
    });
    return NextResponse.json({ ok: true, existing: true });
  }

  await db.betaRequest.create({
    data: { email, vendors },
  });

  return NextResponse.json({ ok: true, existing: false }, { status: 201 });
}
