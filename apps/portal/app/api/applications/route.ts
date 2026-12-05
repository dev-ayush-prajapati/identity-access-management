import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUserType } from "@/lib/api-auth";
import { logAudit, requestMeta } from "@/lib/audit";
import { isHttpUrl } from "@/lib/validate-url";

export async function GET() {
  const { error } = await requireUserType(["SUPERADMIN", "ADMIN"]);
  if (error) return error;

  const applications = await prisma.application.findMany({
    orderBy: { createdAt: "asc" },
  });
  return NextResponse.json(applications);
}

export async function POST(req: NextRequest) {
  const { session, error } = await requireUserType(["SUPERADMIN"]);
  if (error) return error;

  const body = await req.json();
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const url = typeof body.url === "string" ? body.url.trim() : "";
  const description =
    typeof body.description === "string" ? body.description.trim() || null : null;
  const clientId = typeof body.clientId === "string" ? body.clientId.trim() || null : null;

  if (!name || !url) {
    return NextResponse.json({ error: "name and url are required" }, { status: 400 });
  }

  if (!isHttpUrl(url)) {
    return NextResponse.json({ error: "url must be a valid http(s) URL" }, { status: 400 });
  }

  const existing = await prisma.application.findUnique({ where: { name } });
  if (existing) {
    return NextResponse.json(
      { error: "An application with this name already exists" },
      { status: 409 }
    );
  }

  if (clientId && (await prisma.application.findUnique({ where: { clientId } }))) {
    return NextResponse.json(
      { error: "Another application already uses this Keycloak client id" },
      { status: 409 }
    );
  }

  // The application and its audit row commit together or not at all.
  const application = await prisma.$transaction(async (tx) => {
    const created = await tx.application.create({ data: { name, url, description, clientId } });
    await logAudit(
      {
        actorId: session.user.id,
        action: "APPLICATION_CREATED",
        details: `Created application "${name}"`,
        targetType: "Application",
        targetId: created.id,
        metadata: { name, url, clientId },
        ...requestMeta(req),
      },
      tx
    );
    return created;
  });

  return NextResponse.json(application, { status: 201 });
}
