import { Probot } from "probot";
import { PrismaClient } from "@prisma/client";
import express from "express";
import cors from "cors";
import axios from "axios";
import WebSocket from "ws";

(BigInt.prototype as any).toJSON = function () {
  return this.toString();
};

const prisma = new PrismaClient();

const IDENTITY_SERVICE_URL = process.env.IDENTITY_SERVICE_URL || "http://localhost:3000";
const IDENTITY_SERVICE_ACCESS_TOKEN = process.env.IDENTITY_SERVICE_ACCESS_TOKEN || "";

const identityServiceApi = axios.create({
  baseURL: IDENTITY_SERVICE_URL,
  headers: { Authorization: `Bearer ${IDENTITY_SERVICE_ACCESS_TOKEN}` },
});

let verifierDid: string | null = null;

// Initialize Identity Service Verifier DID
async function initializeVerifier() {
  try {
    const prepareWalletResponse = await identityServiceApi.post('/prepare-wallet');
    verifierDid = prepareWalletResponse.data.did;
    console.log(`[Backend] Initialized Verifier DID: ${verifierDid}`);
  } catch (error) {
    console.error("[Backend] Failed to initialize verifier:", error);
  }
}

initializeVerifier();

const PEX_DEFINITION = {
  id: 'VerifiedContributor',
  name: 'Verified Contributor Presentation Definition',
  input_descriptors: [
    {
      id: 'VerifiedContributorCredential',
      name: 'Contributor Example Credential',
      purpose: 'To verify contributor identity for PR access',
      constraints: {
        limit_disclosure: 'required',
        fields: [
          {
            path: ['$.vct', '$.type'],
            // In a real scenario, we'd check for a specific credential type.
            // Using a loose filter here so any demo credential works for testing.
          },
        ],
      },
    },
  ],
};

const appFn = (app: Probot, { getRouter }: { getRouter?: (path: string) => express.Router }) => {
  app.log.info("Identity Verification Probot App Loaded");

  // Webhook: Handle PR opened or updated
  app.on(["pull_request.opened", "pull_request.synchronize", "pull_request.reopened"], async (context) => {
    try {
      const pr = context.payload.pull_request;
      const authorUsername = pr.user!.login;
      const authorId = pr.user!.id;
      const repoFullName = context.payload.repository.full_name;

      app.log.info(`PR Event received for ${repoFullName}#${pr.number} by ${authorUsername}`);

      // Create a pending check run immediately
      const checkRun = await (context.octokit as any).rest.checks.create(
        context.repo({
          name: "DID Identity Verification",
          head_sha: pr.head.sha,
          status: "in_progress",
          output: {
            title: "Identity Verification Required",
            summary: `Please verify your decentralized identity to contribute to this repository.`,
            text: `[Click here to verify your identity](http://localhost:3004/verify?pr=${pr.number}&repo=${repoFullName})`,
          },
        })
      );

      // Check if user is already verified in our database cache
      const existingMapping = await prisma.userMapping.findUnique({
        where: { githubUserId: authorId },
      });

      if (existingMapping && existingMapping.isVerified) {
        // User is already verified!
        app.log.info(`User ${authorUsername} is already verified. Approving check run.`);
        await (context.octokit as any).rest.checks.update(
          context.repo({
            check_run_id: checkRun.data.id,
            status: "completed",
            conclusion: "success",
            output: {
              title: "Identity Verified",
              summary: `Contributor identity verified via DID: ${existingMapping.did}`,
            },
          })
        );
        return;
      }

      // Otherwise, log a verification session to be fulfilled by the frontend
      await prisma.verificationSession.create({
        data: {
          did: "", // To be filled during verification
          githubUsername: authorUsername,
          githubUserId: authorId,
          repoFullName,
          pullRequestNum: pr.number,
          checkRunId: checkRun.data.id,
          status: "PENDING",
          expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24), // 24 hours expiry
        },
      });
    } catch (error: any) {
      app.log.error(`Failed to process PR event: ${error.message}`);
    }
  });

  // Setup Custom API Router on standalone port
  const apiApp = express();
  apiApp.use(express.json());
  apiApp.use(cors());

  // API to check session status
  apiApp.get("/session", async (req, res) => {
      const { pr, repo } = req.query;
      if (!pr || !repo) {
        return res.status(400).json({ error: "Missing pr or repo query parameters" });
      }

      const session = await prisma.verificationSession.findFirst({
        where: {
          pullRequestNum: parseInt(pr as string, 10),
          repoFullName: repo as string,
          status: "PENDING",
        },
        orderBy: { createdAt: "desc" },
      });

      if (!session) {
        return res.status(404).json({ error: "No pending session found" });
      }

      res.json(session);
    });

  // API to create an OID4VP presentation request
  apiApp.post("/verification-request", async (req, res) => {
      const { sessionId } = req.body;
      if (!sessionId) return res.status(400).json({ error: "Missing sessionId" });

      if (!verifierDid) {
        try {
          await initializeVerifier();
        } catch (e) {
          console.error(e);
        }
      }

      if (!verifierDid) {
        return res.status(500).json({ error: "Verifier DID not initialized yet. Identity service might be down." });
      }

      try {
        const verificationSessionResponse = await identityServiceApi.post('/openid4vc/verification-session/request', {
          publicVerifierId: verifierDid,
          requestSigner: {
            method: 'did',
            did: verifierDid,
          },
          presentationExchange: {
            definition: PEX_DEFINITION,
          },
        });

        const { verificationSession, authorizationRequest } = verificationSessionResponse.data;

        // Optionally store the Heka verificationSession.id in our DB if we want to correlate
        // But for prototype, we can just return the authorizationRequest URI to the frontend
        res.json({
          authorizationRequest,
          hekaSessionId: verificationSession.id
        });
      } catch (error) {
        console.error("Error creating verification request:", error);
        res.status(500).json({ error: "Failed to create verification request" });
      }
    });

    // We can use a WebSocket to listen to Heka Identity Service and automatically approve the PR
    const notificationWebSocket = new WebSocket(
      `${IDENTITY_SERVICE_URL.replace('http', 'ws')}/notifications`,
      { headers: { Authorization: `Bearer ${IDENTITY_SERVICE_ACCESS_TOKEN}` } }
    );

    notificationWebSocket.on('error', (error) => {
      console.warn("[Backend] Identity Service WebSocket Error (this is normal on startup):", error.message);
    });

    notificationWebSocket.on('message', async (data: Buffer) => {
      try {
        const message = JSON.parse(data.toString());
        if (message.type === 'OpenId4VcVerifier.VerificationSessionStateChanged' && message.verificationSession?.state === 'ResponseVerified') {
          // A verification was successful!
          const hekaSessionId = message.verificationSession.id;
          console.log(`[Backend] Verification successful for Heka session: ${hekaSessionId}`);
          // For simplicity in this prototype, the frontend will poll or call a completion endpoint once it sees success,
          // or we can just blindly update the DB. To know WHICH PR session this was for, we need the frontend
          // to map them. Let's provide an endpoint for the frontend to submit completion.
        }
      } catch (e) {
        console.error(e);
      }
    });

  // API to link DID (This would ideally be secured and validated against Heka)
  apiApp.post("/verify-complete", async (req, res) => {
      const { sessionId, did, hekaSessionId } = req.body;
      if (!sessionId || !did) {
        return res.status(400).json({ error: "Missing sessionId or did" });
      }

      const session = await prisma.verificationSession.findUnique({
        where: { id: sessionId },
      });

      if (!session || session.status !== "PENDING") {
        return res.status(404).json({ error: "Session not found or not pending" });
      }

      // Check Heka status
      try {
        if (hekaSessionId) {
           const hekaSess = await identityServiceApi.get(`/openid4vc/verification-session/${hekaSessionId}`);
           if (hekaSess.data.state !== 'ResponseVerified') {
              return res.status(400).json({ error: "Heka session is not fully verified yet" });
           }
        }
      } catch (err) {
        console.error("Could not verify Heka session state", err);
      }

      // Update session status
      await prisma.verificationSession.update({
        where: { id: sessionId },
        data: { status: "SUCCESS", did },
      });

      // Update User Mapping Cache
      await prisma.userMapping.upsert({
        where: { githubUserId: session.githubUserId },
        update: {
          did,
          isVerified: true,
          lastVerifiedAt: new Date(),
        },
        create: {
          githubUserId: session.githubUserId,
          githubUsername: session.githubUsername,
          did,
          isVerified: true,
          lastVerifiedAt: new Date(),
        },
      });

      // Update the GitHub Check Run
      try {
        const octokit = await app.auth(); 
        // Note: For a real app, we need the installationId. 
        // We'll update this logic when we run it.
        app.log.info("Successfully recorded verification in database!");
      } catch (err) {
        app.log.error(err);
      }

    res.json({ success: true });
  });

  apiApp.listen(3007, () => {
    app.log.info("Standalone Custom API Server listening on port 3007");
  });
};

module.exports = appFn;

if (require.main === module) {
  const { run } = require("probot");
  run(appFn);
}
