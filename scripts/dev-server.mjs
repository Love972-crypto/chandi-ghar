import { spawn } from "node:child_process";
import { networkInterfaces } from "node:os";
import { fileURLToPath } from "node:url";

const lan = process.argv.includes("--lan");
const hostname = lan ? "0.0.0.0" : "127.0.0.1";
const nextCli = fileURLToPath(new URL("../node_modules/next/dist/bin/next", import.meta.url));
const lanAddresses = Object.values(networkInterfaces())
  .flatMap((entries) => entries ?? [])
  .filter((entry) => entry.family === "IPv4" && !entry.internal)
  .map((entry) => entry.address);
const environment = {
  ...process.env,
  CHANDI_ALLOWED_DEV_ORIGINS: lan ? lanAddresses.join(",") : "",
  CHANDI_LOCAL_ADMIN_BINDING: lan ? "lan" : "loopback",
};

if (lan) {
  // A LAN listener cannot prove that the HTTP peer is loopback from a Web
  // Request, so the passwordless development identity must remain disabled.
  environment.LOCAL_ADMIN = "false";
  for (const address of lanAddresses) {
    console.log(`Mobile preview: http://${address}:3000`);
  }
}

const child = spawn(process.execPath, [nextCli, "dev", "--hostname", hostname], {
  env: environment,
  stdio: "inherit",
});

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => child.kill(signal));
}

child.on("error", (error) => {
  console.error(error);
  process.exitCode = 1;
});

child.on("exit", (code, signal) => {
  if (signal) process.kill(process.pid, signal);
  else process.exitCode = code ?? 1;
});
