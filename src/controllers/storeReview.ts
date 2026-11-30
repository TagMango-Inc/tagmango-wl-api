import { createFactory } from "hono/factory";
import { Filter, ObjectId } from "mongodb";

import { zValidator } from "@hono/zod-validator";

import Mongo from "../database";
import { ICustomHost } from "../types/database";
import { escapeRegExp } from "../utils/regex";
import { Response } from "../utils/statuscode";
import {
  compareVersions,
  flaggedSinceFor,
  getFlaggedSince,
  getSavedLiveVersion,
  recordStoreReviewEvent,
} from "../utils/storeReview";
import { updateStoreReviewVersionSchema } from "../validations/storeReview";

const factory = createFactory();

/**
 * GET /store-review
 * Apps with their store review versions and live store versions. By default
 * only apps with a version in review; `all=true` lists every app (to add one),
 * paginated and searchable like the deployment requests list.
 */
const listStoreReviewHandler = factory.createHandlers(async (c) => {
  try {
    const { page, limit, search, all } = c.req.query();

    const PAGE = page ? parseInt(page) : 1;
    const LIMIT = limit ? parseInt(limit) : 20;
    const SEARCH = search || "";
    const searchRegex = new RegExp(escapeRegExp(SEARCH), "i");

    const match: Filter<ICustomHost> = {
      whitelableStatus: { $ne: "drafted" },
      ...(all === "true"
        ? {}
        : {
            $or: [
              { "storeReviewVersions.ios.0": { $exists: true } },
              { "storeReviewVersions.android.0": { $exists: true } },
            ],
          }),
      ...(SEARCH
        ? {
            $and: [
              {
                $or: [
                  { appName: { $regex: searchRegex } },
                  { host: { $regex: searchRegex } },
                  { brandname: { $regex: searchRegex } },
                ],
              },
            ],
          }
        : {}),
    };

    const [rows, total] = await Promise.all([
      Mongo.customhost
        .aggregate([
          { $match: match },
          { $sort: { updatedAt: -1 } },
          { $skip: (PAGE - 1) * LIMIT },
          { $limit: LIMIT },
          {
            $lookup: {
              from: "customhostmetadatas",
              localField: "_id",
              foreignField: "host",
              as: "metadata",
              pipeline: [
                {
                  $project: {
                    "iosDeploymentDetails.versionName": 1,
                    "iosDeploymentDetails.appStore": 1,
                    "androidDeploymentDetails.versionName": 1,
                    "androidDeploymentDetails.playStore": 1,
                  },
                },
              ],
            },
          },
          { $unwind: { path: "$metadata", preserveNullAndEmptyArrays: true } },
          {
            $project: {
              appName: 1,
              host: 1,
              logo: 1,
              iosReviewVersions: { $ifNull: ["$storeReviewVersions.ios", []] },
              androidReviewVersions: {
                $ifNull: ["$storeReviewVersions.android", []],
              },
              iosVersionName: "$metadata.iosDeploymentDetails.versionName",
              iosAppStore: "$metadata.iosDeploymentDetails.appStore",
              androidVersionName:
                "$metadata.androidDeploymentDetails.versionName",
              androidPlayStore: "$metadata.androidDeploymentDetails.playStore",
            },
          },
        ])
        .toArray(),
      Mongo.customhost.countDocuments(match),
    ]);

    // when each flagged version was added, so stale flags stand out
    const flags = rows.flatMap((row) =>
      (["ios", "android"] as const).flatMap((platform) =>
        (row[`${platform}ReviewVersions`] as string[]).map((version) => ({
          host: row._id as ObjectId,
          platform,
          version,
        })),
      ),
    );
    const since = await getFlaggedSince(flags);
    const apps = rows.map((row) => ({
      ...row,
      reviewFlaggedAt: Object.fromEntries(
        flags
          .filter((flag) => flag.host.equals(row._id))
          .map((flag) => [
            `${flag.platform}:${flag.version}`,
            flaggedSinceFor(since, flag.host, flag.platform, flag.version),
          ]),
      ),
    }));

    return c.json(
      {
        message: "Store review apps fetched successfully",
        result: {
          apps,
          pagination: { total, hasMore: PAGE * LIMIT < total },
        },
      },
      Response.OK,
    );
  } catch (error) {
    console.error("Error listing store review apps:", error);
    return c.json(
      { message: "Internal Server Error" },
      Response.INTERNAL_SERVER_ERROR,
    );
  }
});

/**
 * PATCH /store-review/:id
 * Adds or removes one version from an app's store review list. Adding a
 * version the store already shows live is refused: the scrapers would remove
 * it on their next run anyway.
 */
const updateStoreReviewVersionHandler = factory.createHandlers(
  zValidator("json", updateStoreReviewVersionSchema),
  async (c) => {
    try {
      const { id } = c.req.param();
      const { platform, version, action } = c.req.valid("json");

      if (!ObjectId.isValid(id)) {
        return c.json({ message: "Invalid app ID" }, Response.BAD_REQUEST);
      }
      const host = new ObjectId(id);

      if (action === "add") {
        const metadata = await Mongo.metadata.findOne(
          { host },
          {
            projection: {
              "iosDeploymentDetails.appStore": 1,
              "androidDeploymentDetails.playStore": 1,
            },
          },
        );
        const live = metadata ? getSavedLiveVersion(metadata, platform) : null;
        if (live && compareVersions(version, live) <= 0) {
          return c.json(
            {
              message: `${version} is not above the live ${platform} version ${live}, it can't be in review`,
            },
            Response.BAD_REQUEST,
          );
        }
      }

      const field = `storeReviewVersions.${platform}`;
      const updated = await Mongo.customhost.findOneAndUpdate(
        { _id: host },
        action === "add"
          ? { $addToSet: { [field]: version } }
          : { $pull: { [field]: version } },
        {
          returnDocument: "after",
          projection: { storeReviewVersions: 1 },
        },
      );

      if (!updated) {
        return c.json({ message: "App not found" }, Response.NOT_FOUND);
      }

      const adminId = c.get("jwtPayload")?.id;
      await recordStoreReviewEvent({
        host,
        platform,
        version,
        action,
        source: "dashboard",
        by: adminId && ObjectId.isValid(adminId) ? new ObjectId(adminId) : null,
      });

      console.log(
        `store-review: admin ${c.get("jwtPayload")?.id ?? "unknown"} ${action === "add" ? "added" : "removed"} ${platform} ${version} for host ${id}`,
      );

      return c.json(
        {
          message: `${platform} ${version} ${action === "add" ? "marked as in review" : "removed from review"}`,
          result: {
            iosReviewVersions: updated.storeReviewVersions?.ios ?? [],
            androidReviewVersions: updated.storeReviewVersions?.android ?? [],
          },
        },
        Response.OK,
      );
    } catch (error) {
      console.error("Error updating store review versions:", error);
      return c.json(
        { message: "Internal Server Error" },
        Response.INTERNAL_SERVER_ERROR,
      );
    }
  },
);

export { listStoreReviewHandler, updateStoreReviewVersionHandler };
