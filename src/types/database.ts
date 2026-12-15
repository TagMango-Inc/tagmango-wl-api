import { ObjectId } from "mongodb";

export const Collections = {
  ADMIN_USER: "adminusers",
  CUSTOM_HOST: "customhosts",
  DEPLOYMENT: "wldeployments",
  REDEPLOYMENT: "wlredeployments",
  METADATA: "customhostmetadatas",
  MANGO: "mangos",
  POST: "posts",
  COURSE: "courses",
  CHAPTER: "chapters",
  SUBSCRIPTION: "subscriptions",
  USER: "users",
  MANGO_ROOM: "rooms",
  DEVELOPER_ACCOUNT_ANDROID: "androiddeveloperaccounts",
  DEVELOPER_ACCOUNT_IOS: "iosdeveloperaccounts",
  APP_FORM: "appforms",
  APP_DEPLOYMENT_REQUESTS: "appdeploymentrequests",
  APP_RELEASE_VERSIONS: "appreleaseversions",
  IOS_REVIEW_RUNS: "wliosreviewruns",
  IOS_REVIEW_APPS: "wliosreviewapps",
  MACHINE_HEALTH: "wlmachinehealth",
  PLAY_VERSION_OBSERVATIONS: "wlplayversionobservations",
  STORE_REVIEW_EVENTS: "wlstorereviewevents",
} as const;

export const Platform = {
  ANDROID: "android",
  IOS: "ios",
} as const;

export const PlatformValues = Object.values(Platform);

export type Platform = (typeof Platform)[keyof typeof Platform];

export const Status = {
  PENDING: "pending",
  PROCESSING: "processing",
  FAILED: "failed",
  SUCCESS: "success",
  CANCELLED: "cancelled",
  WARNING: "warning",
} as const;

export const StatusValues = Object.values(Status);

export type Status = (typeof Status)[keyof typeof Status];

export type RefreshSession = {
  sid: string;
  /** sha256 of the session's current refresh token */
  hash: string;
  /** sha256 of the token it replaced, honoured for a short grace window */
  prevHash?: string;
  rotatedAt?: Date;
  createdAt: Date;
  lastUsedAt: Date;
};

export interface IAdminUser {
  approved: boolean;
  email: string;
  name: string;
  password: string;
  isRestricted: boolean;
  customhostDashboardAccess: {
    role: string;
    isRestricted: boolean;
    /** legacy single-session hash; migrated into refreshSessions on refresh */
    refreshTokenHash?: string;
    /** one entry per logged-in browser/device (see utils/authTokens.ts) */
    refreshSessions?: RefreshSession[];
  };
  createdAt: Date;
  updatedAt: Date;
}

export interface IDeploymentTask {
  id: string;
  name: string;
  status: Exclude<Status, "warning">;
  logs: {
    message: string;
    type: Exclude<Status, "pending" | "processing" | "cancelled">;
    timestamp: Date;
  }[];
  duration: number;
  perf?: IDeploymentTaskPerf;
}
/** timings recorded inside a task, for before/after measurement */
export interface IDeploymentTaskPerf {
  /** one entry per shell command of the task, in order; ok=false for the one that failed */
  commands: { label: string; ms: number; ok: boolean }[];
  /** steps reported by the tools themselves: app-build.js operations, fastlane actions */
  steps: { source: "app-build" | "fastlane"; name: string; ms: number }[];
  diskFreeGb: { start: number | null; end: number | null };
}
export interface IDeployment {
  host: ObjectId;
  user: ObjectId;
  platform: Platform;
  versionName: string;
  buildNumber: number;
  tasks: IDeploymentTask[];
  status: Exclude<Status, "warning">;
  cancelledBy: ObjectId | null;
  isFirstDeployment: boolean;
  generateIAPScreenshot: boolean;
  /** set when the deployment used a per-app release override (see createNewDeploymentSchema) */
  branch?: string;
  /** iOS only: whether this deployment built with the OneSignal App Group */
  appGroupsEnabled?: boolean;
  redeploymentId?: ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface IRedeployment {
  hosts: ObjectId[];
  user: ObjectId;
  platform: Platform;
  versionName: string;
  progress: {
    total: number;
    completed: number;
    failed: {
      hostId: ObjectId;
      reason: string;
    }[];
    succeeded: ObjectId[];
  };
  status: Exclude<Status, "warning">;

  createdAt: Date;
  updatedAt: Date;
}

export interface IAndroidStoreSettings {
  title: string;
  short_description: string;
  full_description: string;
  video?: string;
}

export interface IAndroidDeploymentDetails {
  bundleId: string;
  versionName: string;
  buildNumber: number;
  lastDeploymentDetails: {
    versionName: string;
    buildNumber: number;
  };
  isInExternalDevAccount?: boolean;
  isDeploymentBlocked?: boolean;
  deploymentBlockReason?: string;
  playStore?: {
    versionName: string;
    status: string;
  };
  /** sha256 of the screenshots/listing images last uploaded to the store */
  uploadedScreenshotsHash?: string;
}

export interface IIosDeploymentDetails {
  bundleId: string;
  appleId: string;
  versionName: string;
  buildNumber: number;
  lastDeploymentDetails: {
    versionName: string;
    buildNumber: number;
  };
  isInExternalDevAccount?: boolean;
  isDeploymentBlocked?: boolean;
  deploymentBlockReason?: string;
  /**
   * Whether the app uses the group.<bundle>.onesignal App Group (see
   * utils/iosDeployment). Missing means not decided yet.
   */
  appGroupsEnabled?: boolean;
  appStore?: {
    versionName: string;
    status: string;
  };
  /** sha256 of the screenshots/listing images last uploaded to the store */
  uploadedScreenshotsHash?: string;
  /** sha256 of the app_privacy_details.json last uploaded to App Store Connect */
  uploadedAppPrivacyHash?: string;
}

export interface IIosStoreSettings {
  name: string;
  description: string;
  subtitle?: string;
  keywords?: string;
  promotional_text?: string;
  privacy_url?: string;
  support_url?: string;
  marketing_url?: string;
  apple_tv_privacy_policy?: string;
}

export interface IIosInfoSettings {
  copyright: string;
  primary_category: string;
  primary_first_sub_category?: string;
  primary_second_sub_category?: string;
  secondary_category?: string;
  secondary_first_sub_category?: string;
  secondary_second_sub_category?: string;
}

export interface IIosReviewSettings {
  demo_password: string;
  demo_user: string;
  email_address: string;
  first_name: string;
  last_name: string;
  notes: string;
  phone_number: string;
}

export interface IIosScreenshots {
  iphone_55: string[];
  iphone_65: string[];
  iphone_67?: string[];
}

export interface IMetaData {
  host: ObjectId;
  // appName: string;

  //   assetDomain: string;
  logo: string;
  customOneSignalIcon?: string;

  backgroundType: "color" | "gradient";
  backgroundStartColor: string;
  backgroundEndColor: string;
  backgroundGradientAngle: number;
  logoPadding: number;
  iosLogoPadding: number;

  iosDeploymentDetails: IIosDeploymentDetails;
  androidDeploymentDetails: IAndroidDeploymentDetails;

  androidStoreSettings: IAndroidStoreSettings;
  androidFeatureGraphic: string;
  androidScreenshots: string[];

  iosStoreSettings: IIosStoreSettings;
  iosInfoSettings: IIosInfoSettings;
  iosReviewSettings: IIosReviewSettings;
  iosScreenshots: IIosScreenshots;
  iapScreenshot: string;

  androidDeveloperAccount?: ObjectId;
  iosDeveloperAccount?: ObjectId;

  isFormImported?: boolean;
  isPreReqCompleted?: boolean;
}

export type StoreReviewPlatform = "ios" | "android";

export interface IStoreReviewVersions {
  ios: string[];
  android: string[];
}

export interface ICustomHost {
  creator: ObjectId; // ! PopulatedDoc<UserDocument>;
  aliasCreator: ObjectId; // ! PopulatedDoc<UserDocument>;
  tagmangoCreator: ObjectId; // ! PopulatedDoc<UserDocument>;
  host: string;
  logo: string;
  favicon: string;
  offeringTitle: string;
  offeringTitles: string;
  emailDomain: string;
  brandname: string;
  supportAddress: string;
  logoEmailHeader: string;
  logoInvoiceHeader: string;
  landingPageHost: string;
  androidDeepLinkConfig: object;
  iosDeepLinkConfig: object;

  versionDetails: object;
  colors: any;
  theme: "light" | "dark";
  appName: string;
  androidShareLink: string;
  iosShareLink: string;
  maxUserLogin: number;
  gcpConfig: {
    clientId: string;
    apiKey: string;
  };
  customSupportLink: string;
  whatsappApiKey?: string;
  whatsappProvider?: string;
  disableWhatsapp?: boolean;
  disableSMS?: boolean;
  customTemplateConfig?: any;
  isFreeMangoEnabled?: any;
  hidePopularServices?: boolean;
  hotjarCode?: string;
  clarityCode?: string;
  zoomgalleryViewCode?: string;
  whatsappAccountId?: string;
  whatsappSecretKey?: string;
  whatsappChannelId?: string;
  whatsappBrandName?: string;
  loginScreenTitle?: string;
  pwaManifest?: object;
  sku?: string;
  isIAPEnabled?: boolean;
  /** native versions ("x.y.z") in store review, see utils/storeReview */
  storeReviewVersions?: IStoreReviewVersions;

  autoWhiteLable: boolean;
  isWhitelbleLive: boolean;
  distributionId: string;
  certificateArn: string;
  pwaDistributionId: string;
  whitelableStatus:
    | "initiated"
    | "domain_verified"
    | "details_added"
    | "drafted";
  enableCache: boolean;
  isPWAEnabled: boolean;
  supportWidget: any;
  enableSupportWidget: boolean;
  sendGridDomainAccountId?: number;
  sendGridDomainVerified?: boolean;
  rootLevelLandingPageHost?: string;
  appIconUrl: string;
  appGenericHeaders: [string];
  platformSuspended: boolean;
  maximumOverlapsAllowed: number;
  isCommunityEnabled: boolean;

  pointsConfig: PointsConfig;

  gamifiedMangoes: ObjectId; // !! PopulatedDoc<MangoDocument>[];
  communityEnabledMangoes?: ObjectId; // ! PopulatedDoc<MangoDocument>[];
  iapMangoes?: Record<string, string>;
  onesignalAppId?: string;
  customOneSignalApiKey?: string;
  domainVerificationRecords?: any;
  emailDomainVerificationRecords?: any;

  routingConfig?: RoutingConfig;

  deploymentMetadata: ObjectId;

  createdAt: Date;
  updatedAt: Date;
}

// Route

export interface RoutingConfig {
  initialRoutes?: InitialRoutes;
  routes: Route[];
}

export type InitialRoutes = Record<string, InitialRoute>;

export interface InitialRoute {
  path: string;
  key: string;
  isTMProject?: boolean;
}

export interface Route {
  key: string;
  path: string;
  title: string;
  apps?: CustomApp[];
  icon?: string;
  iconPack?: string;
}

export interface CustomApp {
  domain?: string;
  name: string;
  entryPath?: string;
  slug: string;
  target?: CustomAppTarget;
  description?: string;
}

export enum CustomAppTarget {
  SELF = "_self",
  BLANK = "_blank",
}

// points

export const SystemPointsTypeList = [
  "dailyActive",
  "likeOnPost",
  "commentOnPost",
  "messageInRoom",
  "createPost",
  "10perCourseCompletion",
  "50perCourseCompletion",
  "100perCourseCompletion",
  "attendance",
] as const;
export type SystemPointsType = (typeof SystemPointsTypeList)[number];

export interface PointsConfig {
  pointsName?: string;
  pointsImage?: string;
  pointsMap: Record<SystemPointsType, number>;
}

enum CURRENCY {
  USD = "USD",
  INR = "INR",
  EUR = "EUR",
}
export interface IMango {
  creator: any;
  title: string;
  start: Date;
  end: Date;
  price: number;
  currency: CURRENCY;
  inr: number; // manual currency amount
  usd: number; // manual currency amount
  eur: number; // manual currency amount
  inrAmount: number;
  usdAmount: number;
  eurAmount: number;
  description: string;
  styledDescription: string;
  isStopTakingPayment: boolean;
  isHidden: boolean;
  isDeleted: boolean;
  recurringType:
    | "monthly"
    | "onetime"
    | "weekly"
    | "daily"
    | "yearly"
    | "onetime"
    | "quarterly"
    | "halfyearly";
  noOfDays: number;
  isLifeTime: boolean;
  content: boolean;
  chat: boolean;
  webinar: boolean;
  videocall: number;
  razorpayPlanId: string;
  razorpayPlanIdUSD: string;
  razorpayPlanIdEUR: string;
  isPublic: boolean;
  isFree: boolean;

  whatsapp?: string;
  imgUrl?: string;
  videoUrl?: string;
  videoThumbnail?: string;
  additionalCoverContent?: string[];
  gstEnabled: boolean;
  excludegst: boolean;
  includegst: boolean;
  activeSubscribers: number;
  // expiredSubscribers: number,
  totalEarning: number;
  playlistArr: any[];
  shortUrl: string;
  mangoSlug: string;
  certificateSentOn: string;
  disableMoe: boolean;
  mangoPageId: string;
  disableReciept: boolean;
  mangoPageUploadedLink: string;
  landingPagePublished: boolean;
  oldMigratedMangoId: any;
  thankYouContent: string;
  maxSubscriber: string;
  usdStripeProductPriceId: string;
  eurStripeProductPriceId: string;
  disableEngagement: boolean;
  customFields: [any];
  otpLess: boolean;
  affiliateEnabled: boolean;
  affiliatePercentage: number;
  lifetimeLinkingEnabled: boolean;
  aliasCreator: any;
  customHeaderTags: any;
  trialPeriod: number;
  additionalMangoes: any[];
  offers: [string];
  emailToCreatorOnEveryPurchase: boolean;
  emailToCreatorOnPurchaseFailure: boolean;
  hideCouponCodeInput: boolean;
  defaultPaymentGateway: "indian" | "international";
  repurchaseOneTime: boolean;
  zeroCostMango: boolean;
  mangoFacebookPixelId: string;
  accountSettingsMangoTier: "tier1" | "tier2" | "tier3";
  accountSettingsMangoCommission: number;
  affiliatedMangoes: any[];
  allowMultipleQuantity?: boolean;
  strikeThroughPrice: {
    inr: number;
    usd: number;
    eur: number;
  };
  maxBillingCycle: number;
  isLevelUpEnabled?: boolean;
  upsellTitle: string;
  upsellDetails: any[];
  customAffiliateLink: string;
  isPriceIncludedGst: boolean;
  openEndedMango: boolean;
  freebieMangoes: any;

  // IAP
  iapProductId?: string;
  iapDescription?: string | null;
  iapPrice?: number | null;
}

export interface IPost {
  creator: ObjectId;
  mango: ObjectId;
  caption: string;
  contentUrl: string;
  contentType: string;
  createdAt: Date;
  updatedAt: Date;
  carousal: string[];
  isLiveNotificationPushed: boolean;
  isWhatsappLive: boolean;
  isAssetsMigrated: boolean;
  commentCount: number;
  replyCount: number;
  mangoArr: ObjectId[];
  shortUrl: string;
  isEmailNotificationPushed: boolean;
  isWhatsappNotificationPushed: boolean;
}

export interface ICourse {
  _id: ObjectId;
  title: string;
  creator: ObjectId;
  createdAt: Date;
  updatedAt: Date;
  mangoArr: ObjectId[];
  isPublished: boolean;
  firstChapter: ObjectId;
  coverImage: string;
  description: string;
  expireIn: number;
  publishDate: Date;
}
export interface IChapter {
  _id: ObjectId;
  title: string;
  creator: ObjectId;
  course: ObjectId;
  contentType: "video" | "text" | "audio";
}

export interface ISubscription {
  creator: ObjectId;
  fan: ObjectId;
  mango: ObjectId;
  status: "active" | "cancelled" | "initiated" | "expired";
  isPublic: boolean;
  createdAt: Date;
  expiredAt: Date;
  orders: any[];
  latestSubscriptionDate?: Date;
}

export interface IUser {
  isEmailVerified: boolean;
  mangoes: ObjectId[];
  showtwitter: boolean;
  showfacebook: boolean;
  showinstagram: boolean;
  showyoutube: boolean;
  showlinkedin: boolean;
  isDeactivated: boolean;
  fanCompleted: boolean;
  phone: number;
  onboarding: string;
  otp: string;
  expireIn: string;
  createdAt: Date;
  updatedAt: Date;
  email: string;
  name: string;
  profilePicUrl: string;
  userSlug: string;
  firebaseSync: number;
  syncFirebase: boolean;
  refreshTokens: any[];
  country: string;
  isHiddenFromDiscovery: boolean;
  showSubscriberCount: boolean;
  isAssetsMigrated: boolean;
  currency: string;
  videoUploadEnabled: boolean;
  convenienceFee: number;
  host: string;
  mangoCreditsAvailable: number;
  drmEnabled: boolean;
}

export interface IMangoRoom {
  participants: ObjectId[];
  lastMessage: ObjectId[];
  blockedParticipants: ObjectId[];
  enableSubscriberMessaging: boolean;
  peerConversation: boolean;
  mango: ObjectId;
  creator: ObjectId;
  roomType: string;
  title: string;
  createdAt: Date;
  updatedAt: Date;
  lastMessageTime: Date;
}

export interface IDeveloperAccountAndroid {
  name: string;
  organizationalUnit: string;
  organization: string;
  city: string;
  state: string;
  countryCode: string;

  keyAlias: string;
  keyPassword: string;

  createdAt: Date;
}

export interface IDeveloperAccountIos {
  name: string;
  itcTeamId: string;
  teamId: string;
  teamName: string;
  applicationSpecificPassword: string;
  certificatesGithub: string;
  apnsKeyId: string;
  ascApiKeyId: string;
  ascApiKeyIssuer: string;
}

export enum AppFormStatus {
  IN_PROGRESS = "in-progress",
  IN_REVIEW = "in-review",
  APPROVED = "approved",
  REJECTED = "rejected",
  IN_STORE_REVIEW = "in-store-review",
  DEPLOYED = "deployed",
  UNPUBLISHED = "unpublished",
}

export interface IAppForm {
  host: ObjectId;

  logo: string;
  customOneSignalIcon: string;

  backgroundType: "color" | "gradient";
  backgroundStartColor: string;
  backgroundEndColor: string;
  backgroundGradientAngle: number;
  logoPadding: number;
  iosLogoPadding: number;

  androidStoreSettings: IAndroidStoreSettings;

  iosStoreSettings: IIosStoreSettings;
  iosInfoSettings: IIosInfoSettings;

  status: AppFormStatus;

  createdAt: Date;
  updatedAt: Date;
  submittedAt?: Date; // timestamp when the form was move to in-review status, gets changed when the form is resubmitted
  approvedAt?: Date; // timestamp when the form was approved

  isFormSubmitted?: boolean;

  showAppsLiveBannerToCreator?: boolean;

  rejectionDetails?: {
    date: Date;
    reviewer: ObjectId;
    reason: string;
    errors: Record<string, string>;
  };

  parentForm?: ObjectId;
}

export const DeploymentRequestStatus = {
  PENDING: "pending",
  PROCESSING: "processing",
  SUCCESS: "success",
  FAILED: "failed",
} as const;

export const DeploymentRequestStatusValues = Object.values(
  DeploymentRequestStatus,
);

export type DeploymentRequestStatus =
  (typeof DeploymentRequestStatus)[keyof typeof DeploymentRequestStatus];

export interface IPlatformDeploymentRequest {
  status: DeploymentRequestStatus;
}

export interface IDeploymentRequest {
  _id?: ObjectId;
  host: ObjectId;
  android?: IPlatformDeploymentRequest;
  ios?: IPlatformDeploymentRequest;
  createdAt: Date;
  updatedAt: Date;
}

export interface IAppReleaseVersions {
  _id?: ObjectId;
  versionName: string;
  buildNumber: number;
  releaseNotes: string;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Bulk "Submit for Review" on App Store Connect (redeployments only).
 * A run is either a read-only scan of one developer account, or a submit of
 * the selected apps. Every app checked in a run gets an IIosReviewApp row.
 */
export const IosReviewAppStatus = {
  /** live version + draft version + valid build, nothing open: can be submitted */
  ELIGIBLE: "eligible",
  SUBMITTED: "submitted",
  /** no version live yet: first deployment, needs IAPs etc. done manually */
  NEW_DEPLOYMENT: "new-deployment",
  BUILD_MISSING: "build-missing",
  BUILD_PROCESSING: "build-processing",
  BUILD_INVALID: "build-invalid",
  /** a submission is already waiting for review / in review */
  IN_REVIEW: "in-review",
  /** a submission has unresolved issues (Apple rejected it) */
  REJECTED: "rejected",
  /** no version in Prepare for Submission / Ready for Review anymore */
  NO_DRAFT: "no-draft",
  /** app exists in App Store Connect but not in our metadata */
  NOT_IN_DASHBOARD: "not-in-dashboard",
  /** host is platform-suspended or its iOS deployment is blocked */
  BLOCKED: "blocked",
  ERROR: "error",
} as const;

export type IosReviewAppStatus =
  (typeof IosReviewAppStatus)[keyof typeof IosReviewAppStatus];

export type IosReviewRunType = "scan" | "submit";

export interface IIosReviewRun {
  developerAccount: ObjectId;
  type: IosReviewRunType;
  status: Exclude<Status, "pending" | "cancelled" | "warning">;
  user: ObjectId;
  /** submit runs: the App Store Connect app ids that were selected */
  appleIds?: string[];
  total: number;
  processed: number;
  counts: Partial<Record<IosReviewAppStatus, number>>;
  error?: string;
  /** bumped while the run makes progress; a stale one means the process died */
  heartbeatAt: Date;
  createdAt: Date;
  updatedAt: Date;
  finishedAt?: Date;
}

export interface IIosReviewApp {
  run: ObjectId;
  runType: IosReviewRunType;
  developerAccount: ObjectId;
  appleId: string;
  bundleId: string;
  appName: string;
  host: ObjectId | null;
  hostName: string;
  liveVersion: string;
  draftVersion: string;
  build: string;
  releaseType: string;
  status: IosReviewAppStatus;
  note: string;
  createdAt: Date;
}

/** one reading of the build machine, written by src/machineHealth/sampler.ts */
export interface IMachineHealthSample {
  t: Date;
  /** "fast" every 30s (CPU, memory, disk free, I/O); "slow" every 30 min (folder sizes, leftovers) */
  kind: "fast" | "slow";
  fast?: {
    load: [number, number, number];
    cores: number;
    /** % of the whole machine (all cores), from top */
    cpu: { user: number; sys: number; idle: number };
    mem: { totalGb: number; usedGb: number; appGb: number; wiredGb: number; compressedGb: number };
    /** kern.memorystatus_vm_pressure_level: 1 normal, 2 warn, 4 critical */
    pressure: number;
    swapGb: number;
    /** pages paged/swapped out since the previous sample */
    pageouts: number;
    swapouts: number;
    disk: { freeGb: number; totalGb: number };
    io: { mbps: number; tps: number };
    /** CPU per process group, in cores (1 = one core busy) */
    groups: Record<string, number>;
    top: [string, number][];
  };
  slow?: {
    /** GB per watched folder */
    folders: Record<string, number>;
    bootedSimulators: string[];
    gradleDaemons: number;
    pm2: { name: string; status: string; restarts: number; memMb: number; cpu: number; uptimeMin: number }[];
    /** ms the folder scan took */
    scanMs: number;
  };
}

/**
 * One Play Store version check, written by the Play Store status cron
 * (src/schedules/play-store-status.ts) for debugging; kept 60 days.
 */
export interface IPlayVersionObservation {
  runId: string;
  /** "puppeteer" rows are from the old scraper, before wl-api#73's switch */
  source: "puppeteer" | "gps";
  host: ObjectId;
  bundleId: string;
  /** raw version string as scraped, null when none was found */
  version: string | null;
  /** gps only: Play's "updated" timestamp for the listing */
  storeUpdatedAt?: Date | null;
  outcome: "ok" | "not_found" | "no_version" | "error" | "throttled";
  httpStatus?: number;
  error?: string;
  /** appreleaseversions.versionName at check time */
  targetVersion: string | null;
  /** metadata playStore.versionName at check time */
  storedVersion: string | null;
  /** gps only: host already on the target, checked to catch wrong reads */
  control?: boolean;
  durationMs: number;
  checkedAt: Date;
}

/** audit trail of customhosts.storeReviewVersions changes (utils/storeReview) */
export interface IStoreReviewEvent {
  host: ObjectId;
  platform: StoreReviewPlatform;
  version: string;
  action: "add" | "remove";
  /** dashboard: by an admin user; scraper: the store showed it live */
  source: "dashboard" | "scraper";
  by?: ObjectId | null;
  /** scraper removals: the live store version that covered it */
  liveVersion?: string;
  at: Date;
}
