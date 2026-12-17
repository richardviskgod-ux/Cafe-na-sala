const { spawnSync } = require("node:child_process");
const path = require("node:path");

const bundlePath = path.join(__dirname, "..", "dist", "index.cjs");
const result = spawnSync(process.execPath, [bundlePath], {
  encoding: "utf8",
  env: { ...process.env, PORT: "" },
  timeout: 10_000,
});

if (result.error) {
  console.error(`Unable to run API bundle: ${result.error.message}`);
  process.exit(1);
}

const expectedStartupCheck =
  "PORT environment variable is required but was not provided.";

if (result.status === 1 && result.stderr.includes(expectedStartupCheck)) {
  console.log("API bundle loaded and reached the expected PORT startup check.");
  process.exit(0);
}

console.error("API bundle did not reach the expected PORT startup check.");
if (result.stdout) console.error(result.stdout.trim());
if (result.stderr) console.error(result.stderr.trim());
if (result.signal) console.error(`Process terminated by ${result.signal}.`);
if (result.status !== null) console.error(`Exit status: ${result.status}`);
process.exit(1);
