import { expect, test } from "@playwright/test";
import { isoDaysAgo, openGroup, registerUser, todayISO } from "./helpers";

test.describe("access control", () => {
  test("protects private logs and normalizes future workout dates", async ({
    page,
  }) => {
    await page.goto("/groups/back");
    await expect(page).toHaveURL(/\/login$/);

    const unauthenticated = await page.evaluate(async () => {
      const response = await fetch("/api/auth/me");
      return response.status;
    });
    expect(unauthenticated).toBe(401);

    await registerUser(page, "guard");

    // Future dates are rejected by normalizing the URL/calendar to today.
    await page.goto("/groups/back?date=2999-01-01");
    await expect(page).toHaveURL(new RegExp(`date=${todayISO()}`));
    await expect(page.getByLabel("Select workout date")).toHaveValue(
      todayISO(),
    );

    await openGroup(page, "legs");
    await expect(page.getByRole("button", { name: "Next day" })).toBeDisabled();
    await page.getByRole("button", { name: "Previous day" }).click();
    await expect(page).toHaveURL(new RegExp(`date=${isoDaysAgo(1)}`));
    await page.getByRole("button", { name: "Next day" }).click();
    await expect(page).toHaveURL(new RegExp(`date=${todayISO()}`));
  });
});
