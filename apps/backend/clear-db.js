const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function run() {
  await prisma.userMapping.deleteMany({});
  await prisma.verificationSession.deleteMany({});
  console.log("✅ Successfully cleared all verified status and sessions from the database.");
}

run().catch(console.error).finally(() => prisma.$disconnect());
