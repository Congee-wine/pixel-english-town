import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';

import { env } from '../../config/env.js';
import { prisma } from '../../lib/prisma.js';

type PublicUser = { id: string; email: string; name: string | null; role: string };

function toPublicUser(user: PublicUser): PublicUser {
  return { id: user.id, email: user.email, name: user.name, role: user.role };
}

function signToken(user: PublicUser): string {
  return jwt.sign({ email: user.email, role: user.role }, env.jwtSecret, { subject: user.id, expiresIn: '7d' });
}

export async function register(input: { email: string; password: string; name?: string }) {
  const email = input.email.trim().toLowerCase();
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) return null;

  const user = await prisma.user.create({
    data: {
      email,
      password: await bcrypt.hash(input.password, 12),
      name: input.name?.trim() || email.split('@')[0],
      progress: { create: { completedArticleIds: [], activityLog: {}, badges: [] } },
    },
    select: { id: true, email: true, name: true, role: true },
  });
  return { user: toPublicUser(user), token: signToken(user) };
}

export async function login(input: { email: string; password: string }) {
  const user = await prisma.user.findUnique({ where: { email: input.email.trim().toLowerCase() } });
  if (!user || !(await bcrypt.compare(input.password, user.password))) return null;
  const publicUser = toPublicUser(user);
  return { user: publicUser, token: signToken(publicUser) };
}

export async function getCurrentUser(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, email: true, name: true, role: true },
  });
  return user ? toPublicUser(user) : null;
}
