import { z } from "zod";

import { STORE_VERSION_PATTERN } from "../utils/storeReview";

export const updateStoreReviewVersionSchema = z.object({
  platform: z.enum(["ios", "android"]),
  version: z
    .string()
    .trim()
    .regex(STORE_VERSION_PATTERN, "Version must look like 10.0.3"),
  action: z.enum(["add", "remove"]),
});
