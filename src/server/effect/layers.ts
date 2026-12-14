import { Layer } from "effect";
import { AuthLive } from "./auth";
import { DbLive } from "./db";
import { MailClientLive } from "./mail";

/** Every server-side Effect program runs with these services. */
export const AppLive = Layer.mergeAll(DbLive, AuthLive, MailClientLive);
