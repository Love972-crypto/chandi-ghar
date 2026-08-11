import { pbkdf2Sync, randomBytes } from "node:crypto";

const iterations = 600_000;
const password = randomBytes(18).toString("base64url");
const salt = randomBytes(16);
const digest = pbkdf2Sync(password, salt, iterations, 32, "sha256");
const authSecret = randomBytes(32).toString("base64url");

console.log("Generated a new Chandi Ghar owner password and authentication secrets.");
console.log("Save the owner password in a password manager; it cannot be recovered from the hash.\n");
console.log(`OWNER_PASSWORD=${password}`);
console.log(`ADMIN_PASSWORD_HASH=pbkdf2-sha256:${iterations}:${salt.toString("base64url")}:${digest.toString("base64url")}`);
console.log(`AUTH_SECRET=${authSecret}`);
