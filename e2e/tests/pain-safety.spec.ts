import { expect, test } from "@playwright/test";
import {
  answerRecovery,
  isoDaysAgo,
  openGroup,
  registerUser,
  saveExercise,
} from "./helpers";

test.describe("pain safety", () => {
  test("painful feedback warns the user and pauses progression", async ({
    page,
  }) => {
    await registerUser(page, "pain");

    const workoutDate = isoDaysAgo(1);
    await openGroup(page, "chest", workoutDate);
    await saveExercise(page, "Barbell Bench Press", {
      weightKg: 50,
      reps: 8,
      notes: "Felt sharp discomfort at the shoulder.",
    });

    await page.goto("/");
    await answerRecovery(page, "Painful");

    await expect(
      page.getByRole("alert").filter({ hasText: "Recovery safety notice" }),
    ).toBeVisible();
    await expect(
      page
        .getByRole("status")
        .filter({ hasText: /Recovery saved/ })
        .last(),
    ).toBeVisible();

    // The linked session now shows the saved painful check-in.
    await page.goto(`/groups/chest?date=${workoutDate}`);
    await expect(page.getByText("Painful", { exact: true })).toBeVisible();
    await expect(page.getByText("Logged", { exact: true })).toBeVisible();

    // Progression stays paused instead of recommending more weight.
    await expect(
      page.getByText(/Pain reported in your latest recovery check-in/),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Progression review ready" }),
    ).toHaveCount(0);
    await expect(page.getByText("Progression is paused")).toHaveCount(0);

    await page.goto("/");
    await expect(
      page.getByRole("heading", { name: "Recovery check-ins" }),
    ).toHaveCount(0);
  });
});
