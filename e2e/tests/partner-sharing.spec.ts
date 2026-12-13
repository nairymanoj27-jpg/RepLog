import { expect, test } from "@playwright/test";
import { openGroup, registerUser, saveExercise, todayISO } from "./helpers";

test.describe("training partners", () => {
  test("invites a registered lifter, shares activity privately and enables mutual comparison", async ({
    page,
    browser,
  }) => {
    const alice = await registerUser(page, "partner-a");
    await openGroup(page, "chest", todayISO());
    await saveExercise(page, "Bench Press", { weightKg: 82.5, reps: 8 });

    const bobContext = await browser.newContext();
    const bobPage = await bobContext.newPage();
    const bob = await registerUser(bobPage, "partner-b");
    await openGroup(bobPage, "chest", todayISO());
    await saveExercise(bobPage, "Bench Press", { weightKg: 60, reps: 10 });

    try {
      // Alice invites Bob by the email on his registered account.
      await page.goto("/partners");
      await expect(
        page.getByRole("heading", { name: "Training partners", exact: true }),
      ).toBeVisible();
      await page.getByRole("button", { name: "Invite partner" }).click();
      const dialog = page.getByRole("dialog");
      await dialog.getByLabel(/partner's email/i).fill(bob.email);
      await dialog.getByRole("button", { name: "Create invitation" }).click();

      await expect(
        dialog.getByRole("heading", { name: "Invitation ready" }),
      ).toBeVisible();
      const code = await dialog.locator("code").innerText();
      expect(code).toMatch(/^RPLG(?:-[A-Z2-9]{4}){4}$/);
      await dialog.getByRole("button", { name: "Done" }).click();

      // The invitee sees the pending invitation and accepts it.
      await bobPage.goto("/partners");
      await expect(
        bobPage.getByRole("heading", { name: "Pending invitations" }),
      ).toBeVisible();
      await expect(bobPage.getByText(alice.displayName)).toBeVisible();
      await bobPage.getByRole("button", { name: "Accept" }).click();
      await expect(
        bobPage
          .getByRole("article")
          .filter({ hasText: alice.displayName }),
      ).toBeVisible();
      await expect(
        bobPage.getByRole("heading", { name: "Connected partners" }),
      ).toBeVisible();

      await page.reload();
      const partnerCard = page
        .getByRole("article")
        .filter({ hasText: bob.displayName });
      await expect(partnerCard).toBeVisible();
      await expect(partnerCard).toContainText("Private by default");

      // Shared activity exposes dates, muscle groups and counts only.
      await partnerCard.getByRole("link", { name: /shared activity/i }).click();
      await expect(
        page.getByRole("heading", { name: bob.displayName }),
      ).toBeVisible();
      await expect(
        page.getByRole("heading", { name: "Shared training calendar" }),
      ).toBeVisible();
      await expect(
        page.getByRole("heading", { name: "Recent shared activity" }),
      ).toBeVisible();
      await expect(page.getByText("Chest").first()).toBeVisible();
      await expect(page.getByText("Bench Press")).toHaveCount(0);
      await expect(page.getByText("82.5 kg")).toHaveCount(0);
      await expect(
        page.getByText(
          /Exercise names, weights, reps, notes and recovery feedback are never/i,
        ),
      ).toBeVisible();

      // Comparison is gated until both users explicitly opt in.
      await page.getByRole("link", { name: /comparison settings/i }).click();
      await expect(
        page.getByRole("heading", { name: "Comparison is locked" }),
      ).toBeVisible();
      await page.getByRole("button", { name: "Share my progress" }).click();
      await expect(
        page.getByRole("status").filter({ hasText: "Progress sharing enabled" }).last(),
      ).toBeVisible();
      await expect(
        page.getByText(new RegExp(`${bob.displayName} must also opt in`, "i")),
      ).toBeVisible();

      await bobPage.goto("/partners");
      await bobPage
        .getByRole("article")
        .filter({ hasText: alice.displayName })
        .getByRole("link", { name: "Comparison", exact: true })
        .click();
      await expect(
        bobPage.getByRole("heading", { name: "Comparison is locked" }),
      ).toBeVisible();
      await bobPage.getByRole("button", { name: "Share my progress" }).click();
      await expect(bobPage.getByText("Mutual comparison active")).toBeVisible();

      await page.reload();
      await expect(page.getByText("Mutual comparison active")).toBeVisible();
      await expect(
        page.getByRole("heading", { name: "Training totals" }),
      ).toBeVisible();
      await expect(
        page.getByRole("heading", { name: "Weekly workout activity" }),
      ).toBeVisible();
      await expect(
        page.getByRole("heading", { name: "Matching exercises" }),
      ).toBeVisible();
      await expect(
        page.getByRole("heading", { name: "Bench Press" }),
      ).toBeVisible();
      await expect(page.getByText("82.5 kg").first()).toBeVisible();
      await expect(page.getByText("60 kg").first()).toBeVisible();

      // Revoking immediately hides comparison metrics again.
      await page
        .getByRole("button", { name: /revoke progress sharing/i })
        .click();
      await expect(
        page.getByRole("heading", { name: "Comparison is locked" }),
      ).toBeVisible();
      await expect(
        page.getByRole("heading", { name: "Bench Press" }),
      ).toHaveCount(0);

      // Disconnecting removes the shared activity connection.
      await page.goto("/partners");
      await page
        .getByRole("article")
        .filter({ hasText: bob.displayName })
        .getByRole("button", { name: "Disconnect" })
        .click();
      const confirm = page.getByRole("dialog");
      await confirm.getByRole("button", { name: "Disconnect" }).click();
      await expect(page.getByText("No training partners yet")).toBeVisible();
      await expect(
        page.getByRole("article").filter({ hasText: bob.displayName }),
      ).toHaveCount(0);
    } finally {
      await bobContext.close();
    }
  });
});
