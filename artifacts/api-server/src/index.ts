import app from "./app";
import { logger } from "./lib/logger";
import { linkLegacyClerkAccounts } from "./lib/clerkAccountContinuity";

const rawPort = process.env["PORT"];

if (!rawPort) {
  throw new Error(
    "PORT environment variable is required but was not provided.",
  );
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

async function startServer() {
  await linkLegacyClerkAccounts();
  app.listen(port, () => {
    logger.info({ port }, "Server listening");
  });
}

startServer().catch((err) => {
  logger.error({ err }, "Unable to initialize account continuity");
  process.exit(1);
});
