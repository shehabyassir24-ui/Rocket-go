import "server-only";
import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const db = globalForPrisma.prisma ?? new PrismaClient();

// Reuse the query engine and pool across module reloads and warm serverless invocations.
// Do not hold request-specific state in the shared client.
globalForPrisma.prisma = db;
