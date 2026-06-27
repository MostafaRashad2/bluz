import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";

async function assertParticipant(conversationId: string, userId: string) {
  const participant = await prisma.conversationParticipant.findUnique({
    where: { conversationId_userId: { conversationId, userId } },
  });
  return !!participant;
}

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const userId = await getSessionUserId();
  if (!userId) return Response.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  if (!(await assertParticipant(id, userId))) {
    return Response.json({ error: "Forbidden" }, { status: 403 });
  }

  const [messages, participants] = await Promise.all([
    prisma.message.findMany({
      where: { conversationId: id },
      orderBy: { createdAt: "asc" },
      include: { sender: true, reactions: { include: { user: true } } },
    }),
    prisma.conversationParticipant.findMany({ where: { conversationId: id } }),
  ]);

  // Opening the thread counts as reading everything in it so far.
  await prisma.conversationParticipant.update({
    where: { conversationId_userId: { conversationId: id, userId } },
    data: { lastReadAt: new Date() },
  });

  const otherLastReadAt = participants.find((p) => p.userId !== userId)?.lastReadAt ?? null;

  return Response.json({
    messages: messages.map((m) => ({
      id: m.id,
      senderId: m.senderId,
      senderName: m.sender.displayName,
      source: m.source,
      sourceUrl: m.sourceUrl,
      title: m.title,
      artist: m.artist,
      coverUrl: m.coverUrl,
      embedUrl: m.embedUrl,
      lyricsText: m.lyricsText,
      createdAt: m.createdAt,
      seen: !!(otherLastReadAt && otherLastReadAt >= m.createdAt),
      reactions: m.reactions.map((r) => ({
        emoji: r.emoji,
        userId: r.userId,
        userName: r.user.displayName,
      })),
    })),
  });
}

const schema = z.union([
  z.object({
    source: z.enum(["SPOTIFY", "YOUTUBE", "DEEZER"]),
    sourceUrl: z.string().url(),
    title: z.string().min(1),
    artist: z.string().default(""),
    coverUrl: z.string().default(""),
    embedUrl: z.string().default(""),
  }),
  z.object({
    source: z.literal("LYRICS"),
    title: z.string().min(1),
    lyricsText: z.string().min(1).max(2000),
  }),
]);

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const userId = await getSessionUserId();
  if (!userId) return Response.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  if (!(await assertParticipant(id, userId))) {
    return Response.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await request.json();
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: "Invalid message" }, { status: 400 });
  }

  const message = await prisma.message.create({
    data: {
      conversationId: id,
      senderId: userId,
      ...parsed.data,
    },
  });

  return Response.json({ id: message.id });
}
