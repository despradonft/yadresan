import "server-only";
import { createHash, randomBytes } from "node:crypto";

/** Check-in token for the phone's background runner: random, kept only on the phone; the server stores its sha256. */
export const newPhoneToken = () => randomBytes(32).toString("base64url");
export const phoneTokenHash = (token: string) => createHash("sha256").update(token).digest("hex");
