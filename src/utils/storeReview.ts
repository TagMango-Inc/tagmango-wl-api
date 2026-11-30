import { ObjectId } from "mongodb";

import Mongo from "../database";
import {
  IMetaData,
  IStoreReviewEvent,
  StoreReviewPlatform,
} from "../types/database";

/**
 * Store review versions: customhosts.storeReviewVersions.{ios,android} lists
 * the native app versions ("x.y.z") currently in App Store / Play review. The
 * mobile app hides purchase surfaces when its own version is listed.
 *
 * Versions are added by hand from the dashboard. They are removed by hand, or
 * here once the store shows that version (or a newer one) live:
 *  - right after a scraper saves a live store version, and
 *  - in a sweep at the start of each scraper run, against the store version
 *    already saved, so hosts the scrapers skip (already at the AppZap target)
 *    still get their flags cleared.
 * Flags above the saved live version keep the host in the scrapers' queries.
 */

export const STORE_VERSION_PATTERN = /^\d+(\.\d+){1,3}$/;

// App Store Connect states that mean the version is on sale
export const IOS_LIVE_STATES = ["READY_FOR_SALE", "READY_FOR_DISTRIBUTION"];

/** Numeric compare of dotted versions: "10.0.10" > "10.0.9", "10.1" == "10.1.0" */
export const compareVersions = (a: string, b: string): number => {
  const pa = a.split(".").map((n) => parseInt(n, 10) || 0);
  const pb = b.split(".").map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
};

/** The live store version saved on the metadata, or null when not live / unknown */
export const getSavedLiveVersion = (
  metadata: Pick<
    IMetaData,
    "iosDeploymentDetails" | "androidDeploymentDetails"
  >,
  platform: StoreReviewPlatform,
): string | null => {
  if (platform === "ios") {
    const appStore = metadata.iosDeploymentDetails?.appStore;
    return appStore?.versionName && IOS_LIVE_STATES.includes(appStore.status)
      ? appStore.versionName
      : null;
  }
  // the Play scraper only ever saves the public (live) version
  return metadata.androidDeploymentDetails?.playStore?.versionName || null;
};

/**
 * Removes every flagged version <= liveVersion for the host and platform.
 * Best effort: never throws, a scraper run must not break on it.
 * @returns the removed versions
 */
export const removeLiveReviewVersions = async (
  host: ObjectId,
  platform: StoreReviewPlatform,
  liveVersion: string,
): Promise<string[]> => {
  try {
    if (!STORE_VERSION_PATTERN.test(liveVersion)) return [];
    const customHost = await Mongo.customhost.findOne(
      { _id: host },
      { projection: { storeReviewVersions: 1 } },
    );
    const flagged = customHost?.storeReviewVersions?.[platform] ?? [];
    const live = flagged.filter((v) => compareVersions(v, liveVersion) <= 0);
    if (live.length === 0) return [];

    await Mongo.customhost.updateOne(
      { _id: host },
      { $pullAll: { [`storeReviewVersions.${platform}`]: live } },
    );
    for (const version of live) {
      await recordStoreReviewEvent({
        host,
        platform,
        version,
        action: "remove",
        source: "scraper",
        liveVersion,
      });
    }
    console.log(
      `store-review: removed ${platform} ${live.join(", ")} for host ${host} (live ${liveVersion})`,
    );
    return live;
  } catch (error) {
    console.error(
      `store-review: failed to clear ${platform} flags for host ${host}:`,
      (error as Error).message,
    );
    return [];
  }
};

/**
 * Clears flags already covered by the saved live store version (no store
 * call), then returns the hosts that still have flags for the platform, i.e.
 * versions not live yet. The scrapers must keep checking those hosts even
 * when they are at the AppZap target.
 */
export const sweepStoreReviewVersions = async (
  platform: StoreReviewPlatform,
): Promise<ObjectId[]> => {
  const field = `storeReviewVersions.${platform}`;
  const flaggedHosts = await Mongo.customhost
    .find({ [`${field}.0`]: { $exists: true } }, { projection: { _id: 1 } })
    .toArray();
  if (flaggedHosts.length === 0) return [];

  const metadatas = await Mongo.metadata
    .find(
      { host: { $in: flaggedHosts.map((h) => h._id) } },
      {
        projection: {
          host: 1,
          "iosDeploymentDetails.appStore": 1,
          "androidDeploymentDetails.playStore": 1,
        },
      },
    )
    .toArray();

  for (const metadata of metadatas) {
    const live = getSavedLiveVersion(metadata, platform);
    if (live) await removeLiveReviewVersions(metadata.host, platform, live);
  }

  const pending = await Mongo.customhost
    .find({ [`${field}.0`]: { $exists: true } }, { projection: { _id: 1 } })
    .toArray();
  console.log(
    `store-review: ${pending.length} host(s) with ${platform} versions still in review`,
  );
  return pending.map((h) => h._id);
};

/** Best effort: the audit trail must never fail a flag change. */
export const recordStoreReviewEvent = async (
  event: Omit<IStoreReviewEvent, "at">,
): Promise<void> => {
  try {
    await Mongo.store_review_events.insertOne({ ...event, at: new Date() });
  } catch (error) {
    console.error(
      "store-review: failed to record event:",
      (error as Error).message,
    );
  }
};

const sinceKey = (host: ObjectId, platform: string, version: string) =>
  `${host}:${platform}:${version}`;

/**
 * When each currently flagged version was last added, keyed by
 * "host:platform:version". Versions flagged before the audit trail existed
 * have no entry.
 */
export const getFlaggedSince = async (
  flags: { host: ObjectId; platform: StoreReviewPlatform; version: string }[],
): Promise<Map<string, Date>> => {
  const since = new Map<string, Date>();
  if (flags.length === 0) return since;
  const events = await Mongo.store_review_events
    .aggregate<{
      _id: { host: ObjectId; platform: string; version: string };
      at: Date;
    }>([
      {
        $match: {
          action: "add",
          $or: flags.map(({ host, platform, version }) => ({
            host,
            platform,
            version,
          })),
        },
      },
      {
        $group: {
          _id: { host: "$host", platform: "$platform", version: "$version" },
          at: { $max: "$at" },
        },
      },
    ])
    .toArray();
  for (const { _id, at } of events) {
    since.set(sinceKey(_id.host, _id.platform, _id.version), at);
  }
  return since;
};

export const flaggedSinceFor = (
  since: Map<string, Date>,
  host: ObjectId,
  platform: StoreReviewPlatform,
  version: string,
) => since.get(sinceKey(host, platform, version)) ?? null;

export interface StaleStoreReviewFlag {
  host: ObjectId;
  appName: string;
  hostUrl: string;
  platform: StoreReviewPlatform;
  version: string;
  /** null: flagged before the audit trail existed */
  flaggedAt: Date | null;
}

/** Flags older than `days`, plus flags with no recorded add (age unknown). */
export const findStaleStoreReviewFlags = async (
  days: number,
): Promise<StaleStoreReviewFlag[]> => {
  const hosts = await Mongo.customhost
    .find(
      {
        $or: [
          { "storeReviewVersions.ios.0": { $exists: true } },
          { "storeReviewVersions.android.0": { $exists: true } },
        ],
      },
      { projection: { appName: 1, host: 1, storeReviewVersions: 1 } },
    )
    .toArray();

  const flags = hosts.flatMap((h) =>
    (["ios", "android"] as const).flatMap((platform) =>
      (h.storeReviewVersions?.[platform] ?? []).map((version) => ({
        host: h._id,
        appName: h.appName,
        hostUrl: h.host,
        platform,
        version,
      })),
    ),
  );
  const since = await getFlaggedSince(flags);
  const cutoff = Date.now() - days * 24 * 3600 * 1000;

  return flags
    .map((flag) => ({
      ...flag,
      flaggedAt: flaggedSinceFor(since, flag.host, flag.platform, flag.version),
    }))
    .filter((flag) => !flag.flaggedAt || flag.flaggedAt.getTime() < cutoff);
};

/**
 * The version currently on sale, asked for explicitly: the review status cron
 * only reads the newest App Store version, which is a draft or a submission
 * once the next version is created, so a flagged version that went live in
 * between would never be seen live. Only called for hosts with iOS flags.
 */
export const fetchIosLiveVersion = async (
  appleId: string,
  token: string,
): Promise<string | null> => {
  const res = await fetch(
    `https://api.appstoreconnect.apple.com/v1/apps/${appleId}/appStoreVersions?filter[appVersionState]=READY_FOR_DISTRIBUTION&limit=1`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
    },
  );
  if (!res.ok) {
    console.log(
      `store-review: live version lookup failed for ${appleId}: ${res.status}`,
    );
    return null;
  }
  const data = await res.json();
  return data?.data?.[0]?.attributes?.versionString ?? null;
};
