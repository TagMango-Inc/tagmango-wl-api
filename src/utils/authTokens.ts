import { createHash, randomBytes } from "crypto";
import { sign } from "hono/jwt";
import { ObjectId } from "mongodb";

import Mongo from "../database";
import { JWTPayloadType } from "../types";
import { RefreshSession } from "../types/database";

export const ACCESS_TOKEN_TTL_SECONDS = 60 * 60 * 12; // 12 hours
export const REFRESH_TOKEN_TTL_SECONDS = 60 * 60 * 24 * 30; // 30 days
/** concurrent sessions (browsers/devices) kept per admin user; oldest dropped */
export const MAX_REFRESH_SESSIONS = 10;
/**
 * How long a just-rotated refresh token is still honoured. Two tabs that
 * refresh at the same instant both present the same token; the loser gets an
 * access token instead of a 401 (which used to log every tab out).
 */
export const REFRESH_GRACE_SECONDS = 60;

export const hashRefreshToken = (token: string): string =>
  createHash("sha256").update(token).digest("hex");

const newId = () => randomBytes(8).toString("hex");

const signAccessToken = (
  user: { _id: ObjectId | string; email: string },
  now: number,
) => {
  const payload: JWTPayloadType = {
    id: user._id.toString(),
    email: user.email,
    exp: now + ACCESS_TOKEN_TTL_SECONDS,
  };
  return sign(payload, process.env.JWT_SECRET as string);
};

const signRefreshToken = (
  user: { _id: ObjectId | string; email: string },
  sid: string,
  now: number,
) => {
  const payload: JWTPayloadType & { jti: string } = {
    id: user._id.toString(),
    email: user.email,
    exp: now + REFRESH_TOKEN_TTL_SECONDS,
    type: "refresh",
    sid,
    // nonce — JWTs are deterministic, so same-second rotations would
    // otherwise produce an identical token and defeat single-use rotation
    jti: newId(),
  };
  return sign(payload, process.env.JWT_SECRET as string);
};

/**
 * Start a new refresh session (login / password change) and issue its token
 * pair. Each browser or device gets its own session, so logging in somewhere
 * else no longer revokes this one. `revokeOthers` drops every other session
 * (used on password change).
 */
export const issueTokenPair = async (
  user: { _id: ObjectId | string; email: string },
  { revokeOthers = false }: { revokeOthers?: boolean } = {},
): Promise<{ token: string; refreshToken: string }> => {
  const now = Math.floor(Date.now() / 1000);
  const sid = newId();

  const [token, refreshToken] = await Promise.all([
    signAccessToken(user, now),
    signRefreshToken(user, sid, now),
  ]);

  const session: RefreshSession = {
    sid,
    hash: hashRefreshToken(refreshToken),
    createdAt: new Date(now * 1000),
    lastUsedAt: new Date(now * 1000),
  };
  const _id = new ObjectId(user._id.toString());

  if (revokeOthers) {
    await Mongo.user.updateOne(
      { _id },
      {
        $set: { "customhostDashboardAccess.refreshSessions": [session] },
        $unset: { "customhostDashboardAccess.refreshTokenHash": "" },
      },
    );
  } else {
    await Mongo.user.updateOne(
      { _id },
      {
        $push: {
          "customhostDashboardAccess.refreshSessions": {
            $each: [session],
            $sort: { lastUsedAt: 1 },
            $slice: -MAX_REFRESH_SESSIONS,
          },
        },
      },
    );
  }

  return { token, refreshToken };
};

/**
 * Rotate a refresh token. Returns:
 * - a new pair when the token is the session's current one;
 * - an access token only (refreshToken: null) when the token was rotated in
 *   the last REFRESH_GRACE_SECONDS — another tab won the race and already
 *   stored the new refresh token, so the client keeps that one;
 * - null when the token is unknown, revoked or replayed late.
 */
export const rotateRefreshToken = async (
  user: { _id: ObjectId; email: string },
  payload: JWTPayloadType,
  presented: string,
): Promise<{ token: string; refreshToken: string | null } | null> => {
  const now = Math.floor(Date.now() / 1000);
  const presentedHash = hashRefreshToken(presented);
  const _id = user._id;

  // tokens issued before multi-session have no sid: migrate the single legacy
  // hash into a session so deploying this doesn't log everyone out
  if (!payload.sid) {
    const sid = newId();
    const [token, refreshToken] = await Promise.all([
      signAccessToken(user, now),
      signRefreshToken(user, sid, now),
    ]);
    const res = await Mongo.user.updateOne(
      { _id, "customhostDashboardAccess.refreshTokenHash": presentedHash },
      {
        $unset: { "customhostDashboardAccess.refreshTokenHash": "" },
        $push: {
          "customhostDashboardAccess.refreshSessions": {
            $each: [
              {
                sid,
                hash: hashRefreshToken(refreshToken),
                createdAt: new Date(now * 1000),
                lastUsedAt: new Date(now * 1000),
              },
            ],
            $sort: { lastUsedAt: 1 },
            $slice: -MAX_REFRESH_SESSIONS,
          },
        },
      },
    );
    return res.modifiedCount ? { token, refreshToken } : null;
  }

  const [token, refreshToken] = await Promise.all([
    signAccessToken(user, now),
    signRefreshToken(user, payload.sid, now),
  ]);

  // atomic compare-and-swap on the session's current hash: of two concurrent
  // refreshes with the same token exactly one wins
  const res = await Mongo.user.updateOne(
    {
      _id,
      "customhostDashboardAccess.refreshSessions": {
        $elemMatch: { sid: payload.sid, hash: presentedHash },
      },
    },
    {
      $set: {
        "customhostDashboardAccess.refreshSessions.$.hash":
          hashRefreshToken(refreshToken),
        "customhostDashboardAccess.refreshSessions.$.prevHash": presentedHash,
        "customhostDashboardAccess.refreshSessions.$.rotatedAt": new Date(
          now * 1000,
        ),
        "customhostDashboardAccess.refreshSessions.$.lastUsedAt": new Date(
          now * 1000,
        ),
      },
    },
  );
  if (res.modifiedCount) return { token, refreshToken };

  const graceHit = await Mongo.user.countDocuments({
    _id,
    "customhostDashboardAccess.refreshSessions": {
      $elemMatch: {
        sid: payload.sid,
        prevHash: presentedHash,
        rotatedAt: { $gte: new Date((now - REFRESH_GRACE_SECONDS) * 1000) },
      },
    },
  });
  return graceHit ? { token, refreshToken: null } : null;
};
