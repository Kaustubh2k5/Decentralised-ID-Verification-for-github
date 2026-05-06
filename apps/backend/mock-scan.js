const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function mockScan() {
  console.log("🔍 Scanning database for pending verification sessions...");
  
  const pendingSessions = await prisma.verificationSession.findMany({
    where: { status: 'PENDING' }
  });

  if (pendingSessions.length === 0) {
    console.log("❌ No pending sessions found. Make sure you open a PR and click 'Details' on the check run first to generate the QR code session.");
    process.exit(1);
  }

  for (const session of pendingSessions) {
    console.log(`✅ Found pending session for ${session.githubUsername} on PR #${session.pullRequestNum}`);
    
    // 1. Update the session to SUCCESS
    await prisma.verificationSession.update({
      where: { id: session.id },
      data: { status: "SUCCESS", did: "did:key:mocked-for-testing" },
    });

    // 2. Cache the user mapping
    await prisma.userMapping.upsert({
      where: { githubUserId: session.githubUserId },
      update: {
        did: "did:key:mocked-for-testing",
        isVerified: true,
        lastVerifiedAt: new Date(),
      },
      create: {
        githubUserId: session.githubUserId,
        githubUsername: session.githubUsername,
        did: "did:key:mocked-for-testing",
        isVerified: true,
        lastVerifiedAt: new Date(),
      },
    });
    
    console.log(`🎉 Successfully mocked the Heka Wallet scan!`);
    console.log(`👉 To see the Green Check Run, simply CLOSE and RE-OPEN your Pull Request on GitHub (or push a new commit).`);
    console.log(`Because your Decentralized ID is now securely cached in the SQLite database, the backend will automatically instantly verify all your future PRs!`);
  }
}

mockScan().catch(console.error).finally(() => prisma.$disconnect());
