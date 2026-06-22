import "dotenv/config";
import bcrypt from "bcryptjs";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaClient } from "../app/generated/prisma/client";

const adapter = new PrismaBetterSqlite3({ url: process.env.DATABASE_URL || "file:./dev.db" });
const prisma = new PrismaClient({ adapter });

const users = [
  {
    email: "mostafa.rashad2233@gmail.com",
    password: "Bluz2026-dev!",
    displayName: "Mostafa",
    bio: "Building Bluz. Mostly post-punk and old-school hip hop.",
  },
  {
    email: "nina.beats@bluz.test",
    password: "passion88",
    displayName: "Nina",
    bio: "Indie folk, late-night lo-fi, the occasional sea shanty.",
  },
  {
    email: "kareem.vibes@bluz.test",
    password: "groove2026",
    displayName: "Kareem",
    bio: "Afrobeat, trap, anything with a heavy bassline.",
  },
  {
    email: "sara.tunes@bluz.test",
    password: "melody77",
    displayName: "Sara",
    bio: "90s R&B revivalist. Will fight you about Lauryn Hill.",
  },
  {
    email: "omar.echo@bluz.test",
    password: "rhythm99",
    displayName: "Omar",
    bio: "Shoegaze and ambient. Volume always at 11.",
  },
  {
    email: "lina.chord@bluz.test",
    password: "harmony21",
    displayName: "Lina",
    bio: "Jazz piano nerd, also into K-pop. No shame.",
  },
];

async function main() {
  for (const u of users) {
    const passwordHash = await bcrypt.hash(u.password, 12);
    const user = await prisma.user.upsert({
      where: { email: u.email },
      update: { displayName: u.displayName, bio: u.bio, passwordHash },
      create: {
        email: u.email,
        passwordHash,
        displayName: u.displayName,
        bio: u.bio,
      },
    });
    console.log(`✓ ${user.displayName} <${user.email}>`);
  }
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
