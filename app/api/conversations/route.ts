import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";

export async function GET() {
  const userId = await getSessionUserId();
  if (!userId) return Response.json({ error: "Unauthorized" }, { status: 401 });

  const conversations = await prisma.conversation.findMany({
    where: { participants: { some: { userId } } },
    include: {
      participants: { include: { user: true } },
      messages: { orderBy: { createdAt: "desc" }, take: 1 },
    },
    orderBy: { createdAt: "desc" },
  });

  return Response.json({
    conversations: conversations.map((c) => ({
      id: c.id,
      otherUser: c.participants
        .map((p) => p.user)
        .filter((u) => u.id !== userId)
        .map((u) => ({ id: u.id, displayName: u.displayName, avatarUrl: u.avatarUrl }))[0],
      lastMessage: c.messages[0]
        ? { title: c.messages[0].title, artist: c.messages[0].artist, source: c.messages[0].source }
        : null,
    })),
  });
}

const schema = z.object({ email: z.string().email() });

export async function POST(request: NextRequest) {
  const userId = await getSessionUserId();
  if (!userId) return Response.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json();
  const parsed = schema.safeParse(body);
  if (!parsed.success) return Response.json({ error: "Invalid input" }, { status: 400 });

  const other = await prisma.user.findUnique({ where: { email: parsed.data.email } });
  if (!other) return Response.json({ error: "No user with that email" }, { status: 404 });
  if (other.id === userId) return Response.json({ error: "Cannot message yourself" }, { status: 400 });

  const existing = await prisma.conversation.findFirst({
    where: {
      AND: [
        { participants: { some: { userId } } },
        { participants: { some: { userId: other.id } } },
      ],
    },
  });
  if (existing) return Response.json({ id: existing.id });

  const conversation = await prisma.conversation.create({
    data: {
      participants: {
        create: [{ userId }, { userId: other.id }],
      },
    },
  });

  return Response.json({ id: conversation.id });
}
