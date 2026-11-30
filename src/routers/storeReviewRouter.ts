import { Hono } from "hono";

import {
  listStoreReviewHandler,
  updateStoreReviewVersionHandler,
} from "../controllers/storeReview";

const router = new Hono();

// Apps with versions in store review (all=true: every app, to add one)
router.get("/", ...listStoreReviewHandler);

// Add or remove one version for an app (id = customhost id)
router.patch("/:id", ...updateStoreReviewVersionHandler);

export default router;
