import { STORE_REVIEW_STALE_DAYS } from "../constants";
import sendMail from "../utils/sendMail";
import { findStaleStoreReviewFlags } from "../utils/storeReview";

/**
 * Daily report of store review flags that are still set after
 * STORE_REVIEW_STALE_DAYS. A flag is normally removed by the store status
 * crons once the version is live; one that lingers usually means the version
 * was rejected and abandoned, the app isn't scraped (no Apple id / Play Store
 * link), or it went live unseen. Purchases stay hidden for users on that
 * version until someone removes it in the dashboard (In Store Review tab).
 *
 * Logged every day; also emailed when STORE_REVIEW_ALERT_EMAIL is set
 * (comma-separated recipients).
 */
export const reportStaleStoreReviewFlags = async (): Promise<void> => {
  try {
    const stale = await findStaleStoreReviewFlags(STORE_REVIEW_STALE_DAYS);
    if (stale.length === 0) {
      console.log("store-review-stale: no stale flags");
      return;
    }

    const lines = stale.map(
      (flag) =>
        `- ${flag.appName || flag.hostUrl} (${flag.hostUrl}) ${flag.platform} ${flag.version}: ${
          flag.flaggedAt
            ? `flagged ${Math.floor((Date.now() - flag.flaggedAt.getTime()) / (24 * 3600 * 1000))} days ago`
            : "flagged before tracking started"
        }`,
    );
    console.log(
      `store-review-stale: ${stale.length} flag(s) older than ${STORE_REVIEW_STALE_DAYS} days\n${lines.join("\n")}`,
    );

    const recipient = process.env.STORE_REVIEW_ALERT_EMAIL;
    if (recipient) {
      sendMail({
        recipient,
        subject: `AppZap: ${stale.length} app version(s) still marked in store review`,
        text: `These versions are still marked as in store review after ${STORE_REVIEW_STALE_DAYS} days, so purchases are hidden for users on them. Remove them in the AppZap dashboard (In Store Review tab) if they are no longer in review.\n\n${lines.join("\n")}`,
      });
    }
  } catch (error) {
    console.error(
      "store-review-stale: report failed:",
      (error as Error).message,
    );
  }
};
