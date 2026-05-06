const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function run() {
  const sessions = await prisma.verificationSession.findMany();
  console.log("All Sessions in DB:");
  console.dir(sessions, { depth: null });
}
run().catch(console.error).finally(() => prisma.$disconnect());
