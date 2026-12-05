import type { Session } from "../ports";

export type AppEnv = { Variables: { session: Session } };

export const SESSION_COOKIE = "memo_session";
export const LOGIN_COOKIE = "memo_login";
