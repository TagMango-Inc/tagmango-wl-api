import { WithId } from "mongodb";

import Mongo from "../database";
import { IMetaData, IPlayVersionObservation } from "../types/database";
import { getEnterpriseHosts } from "./enterpriseHostsCache";
import { sweepStoreReviewVersions } from "./storeReview";

/** Helpers for the Play Store status cron (src/schedules/play-store-status.ts). */

/** appreleaseversions.versionName: the version AppZap is pushing to all hosts */
export const getTargetPlayVersion = async (): Promise<string | null> => {
  const releaseDoc = await Mongo.app_release_versions.findOne({});
  return releaseDoc?.versionName || null;
};

/**
 * Non-suspended enterprise hosts that have a Play Store link and a bundle id,
 * and whose Play Store version hasn't yet caught up to the target. When the
 * target is unknown, hosts that have never been scraped. Hosts with an
 * Android version still in store review are always included, so the flag is
 * cleared when that version goes live (see utils/storeReview).
 */
export const findPlayStoreCandidates = async (
  target: string | null,
): Promise<WithId<IMetaData>[]> => {
  const { activeIds } = await getEnterpriseHosts();
  const inReviewHosts = await sweepStoreReviewVersions("android").catch(
    (error) => {
      console.error("store-review: android sweep failed:", error.message);
      return [];
    },
  );
  const hostsWithPlayStoreLink = await Mongo.customhost
    .find(
      {
        _id: { $in: activeIds },
        androidShareLink: { $type: "string", $ne: "" },
      },
      { projection: { _id: 1 } },
    )
    .toArray();

  return Mongo.metadata
    .find({
      host: { $in: hostsWithPlayStoreLink.map((h) => h._id) },
      "androidDeploymentDetails.bundleId": { $type: "string", $ne: "" },
      $or: [
        ...(target
          ? [
              {
                "androidDeploymentDetails.playStore.versionName": {
                  $ne: target,
                },
              },
            ]
          : [
              {
                "androidDeploymentDetails.playStore.versionName": {
                  $exists: false,
                },
              },
              { "androidDeploymentDetails.playStore.versionName": "" },
            ]),
        { host: { $in: inReviewHosts } },
      ],
    })
    .toArray();
};

export const newPlayRunId = (source: IPlayVersionObservation["source"]) =>
  `${source}-${new Date().toISOString()}`;

/** Best effort: a failed write must never break a run. */
export const recordPlayObservation = async (
  observation: IPlayVersionObservation,
): Promise<void> => {
  try {
    await Mongo.play_version_observations.insertOne(observation);
  } catch (error) {
    console.error(
      "Failed to record Play Store observation:",
      (error as Error).message,
    );
  }
};
