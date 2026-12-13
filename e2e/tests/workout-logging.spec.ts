import { expect, test } from "@playwright/test";
import {
  fillSet,
  openGroup,
  registerUser,
  saveExercise,
  todayISO,
  workoutForm,
} from "./helpers";

test.describe("workout logging", () => {
  test("logs five exercises, enforces three sets, caps the day and feeds the heatmap", async ({
    page,
  }) => {
    await registerUser(page, "cap");

    await openGroup(page, "chest");
    await expect(page.getByRole("heading", { name: "Chest" })).toBeVisible();

    const form = workoutForm(page);
    await expect(
      form.getByLabel(/^Set \d weight in kilograms$/),
    ).toHaveCount(3);

    // Three sets are mandatory: leave set 3's weight empty and submit.
    await form.getByLabel("Exercise name").fill("Incline Press");
    await fillSet(page, 1, 20, 10);
    await fillSet(page, 2, 20, 10);
    await fillSet(page, 3, "", 10);
    await form.getByRole("button", { name: "Save exercise" }).click();

    await expect(form.getByText("Weight is required")).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Incline Press" }),
    ).toHaveCount(0);

    await fillSet(page, 3, 20, 10);
    await form.getByRole("button", { name: "Save exercise" }).click();
    await expect(form.getByLabel("Exercise name")).toHaveValue("");
    await expect(
      page.getByRole("heading", { name: "Incline Press" }),
    ).toBeVisible();

    for (const name of [
      "Cable Fly",
      "Dumbbell Press",
      "Push-Up",
      "Chest Dip",
    ]) {
      await saveExercise(page, name, { weightKg: 20, reps: 10 });
    }

    await expect(
      page.getByText("5 of 5 exercises saved · 15 sets"),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Daily exercise limit reached" }),
    ).toBeVisible();
    await expect(
      page.getByText(
        "You have logged all 5 exercises for this muscle group on this date.",
      ),
    ).toBeVisible();
    await expect(workoutForm(page)).toHaveCount(0);

    // Today's session cannot ask for next-day feedback yet.
    await expect(page.getByText("Check-in unlocks tomorrow")).toBeVisible();

    await page.goto("/");
    await expect(
      page.getByRole("heading", { name: /Welcome back, E2E/ }),
    ).toBeVisible();

    const heatmap = page.locator('section[aria-labelledby="heatmap-heading"]');
    await expect(heatmap).toContainText(/1\s*active day/);

    const chestCard = page.getByRole("link", {
      name: "Open Chest training",
    });
    await expect(chestCard).toContainText("5 exercises");

    const todayCell = page.locator(`button[data-date="${todayISO()}"]`);
    await expect(todayCell).toHaveAttribute("data-level", "4");
    await todayCell.click();

    const dialog = page.getByRole("dialog");
    await expect(dialog).toContainText("1 session");
    await expect(dialog).toContainText("5 exercises");
    await expect(dialog).toContainText("Chest");
  });
});
