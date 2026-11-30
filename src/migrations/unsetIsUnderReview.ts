/**
 * One-off: drop the retired isUnderReview flags. Store review is now
 * customhosts.storeReviewVersions (utils/storeReview); nothing reads or
 * writes isUnderReview any more:
 *  - customhostmetadatas.{ios,android}DeploymentDetails.isUnderReview
 *  - customhosts.versionDetails.isUnderReview
 *
 * Run after the dashboard without the old iOS toggle is deployed, or it
 * writes the field back on the next iOS build-settings save (harmless, but
 * this would have to run again).
 *
 * usage:
 *   npx tsx src/migrations/unsetIsUnderReview.ts [--apply]
 * Without --apply it only counts what would change.
 */
import "dotenv/config";

import Mongo from "../database";

const run = async () => {
  const apply = process.argv.includes("--apply");

  const metadataFilter = {
    $or: [
      { "iosDeploymentDetails.isUnderReview": { $exists: true } },
      { "androidDeploymentDetails.isUnderReview": { $exists: true } },
    ],
  };
  const customhostFilter = {
    "versionDetails.isUnderReview": { $exists: true },
  };

  const [metadataCount, customhostCount] = await Promise.all([
    Mongo.metadata.countDocuments(metadataFilter),
    Mongo.customhost.countDocuments(customhostFilter),
  ]);
  console.log(`customhostmetadatas with isUnderReview: ${metadataCount}`);
  console.log(
    `customhosts with versionDetails.isUnderReview: ${customhostCount}`,
  );

  if (!apply) {
    console.log("Dry run, pass --apply to unset them");
    return;
  }

  const metadataResult = await Mongo.metadata.updateMany(metadataFilter, {
    $unset: {
      "iosDeploymentDetails.isUnderReview": "",
      "androidDeploymentDetails.isUnderReview": "",
    },
  });
  const customhostResult = await Mongo.customhost.updateMany(customhostFilter, {
    $unset: { "versionDetails.isUnderReview": "" },
  });
  console.log(
    `Unset on ${metadataResult.modifiedCount} customhostmetadatas, ${customhostResult.modifiedCount} customhosts`,
  );
};

Mongo.connect().then(() =>
  run()
    .then(() => process.exit(0))
    .catch((error) => {
      console.error(error);
      process.exit(1);
    }),
);
