import { expect, test } from "@playwright/test";
import {
  answerRecovery,
  isoDaysAgo,
  openGroup,
  registerUser,
  saveExercise,
} from "./helpers";

test.describe("recovery and progression", () => {
  test("opens a review after three no-soreness check-ins and requires an explicit acknowledgement", async ({
    page,
  }) => {
    await registerUser(page, "progression");

    // A new account only sees its own records, never data from other tests.
    const heatmap = page.locator('section[aria-labelledby="heatmap-heading"]');
    await expect(heatmap).toContainText(/0\s*active days/);

    const dates = [isoDaysAgo(6), isoDaysAgo(5), isoDaysAgo(4)];

    for (let index = 0; index < dates.length; index += 1) {
      await openGroup(page, "chest", dates[index]);
      await saveExercise(page, "Bench Press", { weightKg: 40, reps: 12 });

      await page.goto("/");
      await expect(
        page.getByRole("heading", { name: "Recovery check-ins" }),
      ).toBeVisible();
      await answerRecovery(page, "Doesn't feel anything");
      await expect(
        page
          .getByRole("status")
          .filter({ hasText: "Recovery check-in saved" })
          .last(),
      ).toBeVisible();

      if (index === 1) {
        // Two check-ins in a row are counted but do not open a review.
        await page.goto("/groups/chest");
        const summary = page.locator(
          'section[aria-labelledby="progression-status-heading"]',
        );
        await expect(summary).toContainText("2 consecutive");
        await expect(
          page.getByRole("heading", { name: "Progression review ready" }),
        ).toHaveCount(0);
      }
    }

    // The third check-in opens the review, surfaced on the dashboard first.
    const chestCard = page.getByRole("link", {
      name: "Open Chest training",
    });
    await expect(chestCard).toContainText("Review");

    await page.goto("/groups/chest");
    await expect(
      page.getByRole("heading", { name: "Progression review ready" }),
    ).toBeVisible();
    await expect(
      page.getByText("3 no-soreness check-ins", { exact: true }),
    ).toBeVisible();

    const recommendation = page
      .locator('[aria-labelledby="progression-heading"]')
      .getByText("Bench Press")
      .locator("..")
      .locator("..");
    await expect(
      page.getByText("Increase supported", { exact: true }),
    ).toBeVisible();
    await expect(page.getByText("Current 40 kg")).toBeVisible();
    await expect(page.getByText("Suggested 42.5 kg")).toBeVisible();
    await expect(recommendation).toContainText("All three sets reached 10+ reps");

    // Acknowledging is explicit and closes the review without changing weights.
    await page
      .getByRole("button", { name: "Acknowledge review" })
      .click();
    await expect(
      page.getByRole("heading", { name: "Progression review ready" }),
    ).toHaveCount(0);

    const summary = page.locator(
      'section[aria-labelledby="progression-status-heading"]',
    );
    await expect(summary).toContainText("0 consecutive");
    await expect(summary).toContainText("Review acknowledged");
    await expect(summary).toContainText("Review triggered");

    // Stored sets were not modified by the suggestion.
    await page.goto(`/groups/chest?date=${dates[2]}`);
    await expect(
      page.getByRole("heading", { name: "Bench Press" }),
    ).toBeVisible();
    await expect(page.getByText("42.5 kg")).toHaveCount(0);
    await expect(page.getByText("40 kg").first()).toBeVisible();

    // Progression state is independent for every muscle group.
    await page.goto("/groups/back");
    await expect(page.getByText("Monitoring", { exact: true })).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Progression review ready" }),
    ).toHaveCount(0);
  });
});
