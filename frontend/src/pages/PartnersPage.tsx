import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  Check,
  Clock3,
  Copy,
  Link2,
  ShieldCheck,
  UserPlus,
  UsersRound,
  X,
} from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { EmptyState } from "@/components/EmptyState";
import { ErrorState } from "@/components/ErrorState";
import { PageLoading, Spinner } from "@/components/LoadingState";
import { Modal } from "@/components/Modal";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { partnerService } from "@/services/partnerService";
import { useApi } from "@/lib/useApi";
import { useToast } from "@/contexts/ToastContext";
import { formatISODate } from "@/lib/dates";
import { cn } from "@/lib/cn";
import type { Invitation, PartnerSummary, PartnersOverview } from "@/types";

function formatDateTime(value: string): string {
  return new Date(value).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

function ComparisonBadge({ partner }: { partner: PartnerSummary }) {
  if (partner.comparison_enabled) {
    return (
      <span className="badge border-accent/25 bg-accent/10 text-accent">
        <Check className="h-3 w-3" />
        Mutual comparison
      </span>
    );
  }
  if (partner.you_share_comparison) {
    return (
      <span className="badge border-warning/25 bg-warning/10 text-warning">
        <Clock3 className="h-3 w-3" />
        Waiting for partner
      </span>
    );
  }
  if (partner.partner_shares_comparison) {
    return (
      <span className="badge border-accent/20 bg-accent/[0.07] text-accent">
        <Link2 className="h-3 w-3" />
        They opted in
      </span>
    );
  }
  return (
    <span className="badge border-line bg-elevated text-ink-muted">
      <ShieldCheck className="h-3 w-3" />
      Private by default
    </span>
  );
}

export function PartnersPage() {
  const { toast } = useToast();
  const { data, loading, error, reload } = useApi<PartnersOverview>(
    partnerService.getOverview,
    [],
  );

  const [inviteOpen, setInviteOpen] = useState(false);
  const [redeemOpen, setRedeemOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [inviting, setInviting] = useState(false);
  const [created, setCreated] = useState<Invitation | null>(null);
  const [code, setCode] = useState("");
  const [redeemError, setRedeemError] = useState<string | null>(null);
  const [redeeming, setRedeeming] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [disconnectTarget, setDisconnectTarget] = useState<PartnerSummary | null>(
    null,
  );
  const [disconnecting, setDisconnecting] = useState(false);

  const openInvite = () => {
    setEmail("");
    setInviteError(null);
    setCreated(null);
    setInviteOpen(true);
  };

  const openRedeem = () => {
    setCode("");
    setRedeemError(null);
    setRedeemOpen(true);
  };

  const handleInvite = async (event: FormEvent) => {
    event.preventDefault();
    setInviting(true);
    setInviteError(null);
    try {
      const invitation = await partnerService.invite(email);
      setCreated(invitation);
      setEmail("");
      toast({
        title: "Invitation created",
        description: `Share the code with ${invitation.invitee.display_name}.`,
        variant: "success",
      });
      await reload();
    } catch (err) {
      setInviteError(err instanceof Error ? err.message : "Please try again.");
    } finally {
      setInviting(false);
    }
  };

  const handleRedeem = async (event: FormEvent) => {
    event.preventDefault();
    setRedeeming(true);
    setRedeemError(null);
    try {
      const result = await partnerService.redeem(code);
      toast({
        title: "Training partner connected",
        description: `You and ${result.partner.display_name} now share training activity.`,
        variant: "success",
      });
      setRedeemOpen(false);
      await reload();
    } catch (err) {
      setRedeemError(err instanceof Error ? err.message : "Please try again.");
    } finally {
      setRedeeming(false);
    }
  };

  const copyCode = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      toast({
        title: "Code copied",
        description: "Send it to your training partner privately.",
        variant: "success",
      });
    } catch {
      toast({
        title: "Could not copy the code",
        description: "Select the code and copy it manually.",
        variant: "error",
      });
    }
  };

  const handleAccept = async (invitation: Invitation) => {
    setBusyId(invitation.id);
    try {
      const result = await partnerService.accept(invitation.id);
      toast({
        title: "Invitation accepted",
        description: `You and ${result.partner.display_name} are training partners.`,
        variant: "success",
      });
      await reload();
    } catch (err) {
      toast({
        title: "Could not accept the invitation",
        description: err instanceof Error ? err.message : "Please try again.",
        variant: "error",
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleReject = async (invitation: Invitation) => {
    setBusyId(invitation.id);
    try {
      await partnerService.reject(invitation.id);
      toast({
        title: "Invitation declined",
        description: "No training data was shared.",
        variant: "success",
      });
      await reload();
    } catch (err) {
      toast({
        title: "Could not decline the invitation",
        description: err instanceof Error ? err.message : "Please try again.",
        variant: "error",
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleCancel = async (invitation: Invitation) => {
    setBusyId(invitation.id);
    try {
      await partnerService.cancel(invitation.id);
      toast({
        title: "Invitation cancelled",
        description: `${invitation.invitee.display_name} can no longer accept it.`,
        variant: "success",
      });
      await reload();
    } catch (err) {
      toast({
        title: "Could not cancel the invitation",
        description: err instanceof Error ? err.message : "Please try again.",
        variant: "error",
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleDisconnect = async () => {
    if (!disconnectTarget) return;
    setDisconnecting(true);
    try {
      await partnerService.disconnect(disconnectTarget.id);
      toast({
        title: "Partner disconnected",
        description: `Shared activity with ${disconnectTarget.display_name} is no longer available.`,
        variant: "success",
      });
      setDisconnectTarget(null);
      await reload();
    } catch (err) {
      toast({
        title: "Could not disconnect",
        description: err instanceof Error ? err.message : "Please try again.",
        variant: "error",
      });
    } finally {
      setDisconnecting(false);
    }
  };

  if (loading && !data) return <PageLoading label="Loading training partners" />;
  if (error && !data) {
    return (
      <div className="space-y-4">
        <PageHeader
          eyebrow="Community"
          title="Training partners"
          description="Invite someone you train with and compare progress only when you both opt in."
        />
        <ErrorState message={error} onRetry={() => void reload()} />
      </div>
    );
  }
  if (!data) return null;

  const pendingCount =
    data.incoming_invitations.length + data.outgoing_invitations.length;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Community"
        title="Training partners"
        description="Connect with other REPLOG lifters. Share training dates and muscle groups, and compare exact exercises only when you both choose to."
        actions={
          <>
            <button
              type="button"
              onClick={openRedeem}
              className="btn-secondary"
            >
              <Link2 className="h-4 w-4" />
              Enter a code
            </button>
            <button type="button" onClick={openInvite} className="btn-primary">
              <UserPlus className="h-4 w-4" />
              Invite partner
            </button>
          </>
        }
      />

      <div className="flex flex-col gap-2 rounded-xl border border-line bg-[#141915] px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-2.5">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
          <p className="text-[11px] leading-5 text-ink-muted">
            Shared activity shows dates, muscle groups and exercise counts. Weights,
            reps, notes and recovery feedback stay private unless you both opt in to
            comparison.
          </p>
        </div>
        {loading && <Spinner className="h-3.5 w-3.5 shrink-0 text-accent" />}
      </div>

      {pendingCount > 0 && (
        <section className="space-y-3" aria-labelledby="pending-invitations-heading">
          <div className="flex items-end justify-between gap-3">
            <div>
              <h2
                id="pending-invitations-heading"
                className="text-sm font-semibold text-ink"
              >
                Pending invitations
              </h2>
              <p className="mt-1 text-xs text-ink-muted">
                Invitations expire automatically after 7 days.
              </p>
            </div>
            <span className="badge border-warning/25 bg-warning/10 text-warning">
              <Clock3 className="h-3 w-3" />
              {pendingCount} pending
            </span>
          </div>

          <div className="grid gap-3 xl:grid-cols-2">
            {data.incoming_invitations.map((invitation) => (
              <article
                key={invitation.id}
                className="app-card p-4"
                aria-label={`Invitation from ${invitation.inviter.display_name}`}
              >
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-accent/20 bg-accent/10 text-xs font-semibold text-accent">
                    {initials(invitation.inviter.display_name)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-ink">
                      {invitation.inviter.display_name}
                    </p>
                    <p className="mt-0.5 text-[11px] leading-5 text-ink-muted">
                      Invited you to train together · expires{" "}
                      {formatISODate(invitation.expires_at.slice(0, 10))}
                    </p>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    className="btn-primary min-h-9 px-3 text-xs"
                    disabled={busyId === invitation.id}
                    onClick={() => void handleAccept(invitation)}
                  >
                    {busyId === invitation.id ? (
                      <Spinner className="h-3.5 w-3.5" />
                    ) : (
                      <Check className="h-3.5 w-3.5" />
                    )}
                    Accept
                  </button>
                  <button
                    type="button"
                    className="btn-secondary min-h-9 px-3 text-xs"
                    disabled={busyId === invitation.id}
                    onClick={() => void handleReject(invitation)}
                  >
                    <X className="h-3.5 w-3.5" />
                    Decline
                  </button>
                </div>
              </article>
            ))}

            {data.outgoing_invitations.map((invitation) => (
              <article
                key={invitation.id}
                className="app-card p-4"
                aria-label={`Invitation sent to ${invitation.invitee.display_name}`}
              >
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-line bg-elevated text-xs font-semibold text-ink-muted">
                    {initials(invitation.invitee.display_name)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-ink">
                      {invitation.invitee.display_name}
                    </p>
                    <p className="mt-0.5 text-[11px] leading-5 text-ink-muted">
                      Waiting for them to accept · expires{" "}
                      {formatISODate(invitation.expires_at.slice(0, 10))}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCancel(invitation)}
                    disabled={busyId === invitation.id}
                    className="btn-icon h-8 w-8 shrink-0"
                    aria-label={`Cancel invitation to ${invitation.invitee.display_name}`}
                    title="Cancel invitation"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="mt-3 flex items-center gap-2 rounded-lg border border-line bg-[#121714] px-3 py-2">
                  <code className="min-w-0 flex-1 truncate font-mono text-[11px] tracking-[0.08em] text-ink">
                    {invitation.code}
                  </code>
                  <button
                    type="button"
                    onClick={() => void copyCode(invitation.code)}
                    className="btn-icon h-7 w-7 shrink-0"
                    aria-label="Copy invitation code"
                    title="Copy invitation code"
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      <section className="space-y-3" aria-labelledby="connected-partners-heading">
        <div className="flex items-end justify-between gap-3">
          <div>
            <h2
              id="connected-partners-heading"
              className="text-sm font-semibold text-ink"
            >
              Connected partners
            </h2>
            <p className="mt-1 text-xs text-ink-muted">
              Open a partner to see shared training days and recent activity.
            </p>
          </div>
          <span className="text-[10px] text-ink-faint">
            {data.partners.length} connected
          </span>
        </div>

        {data.partners.length === 0 ? (
          <EmptyState
            icon={UsersRound}
            title="No training partners yet"
            description="Invite a registered REPLOG user by email. You can also accept a pending invitation or enter the code they shared with you."
            action={
              <button type="button" onClick={openInvite} className="btn-primary">
                <UserPlus className="h-4 w-4" />
                Invite your first partner
              </button>
            }
          />
        ) : (
          <div className="grid gap-3 lg:grid-cols-2">
            {data.partners.map((partner) => (
              <article key={partner.id} className="app-card p-4 sm:p-5">
                <div className="flex items-start gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-accent/20 bg-accent/10 text-sm font-semibold text-accent">
                    {initials(partner.display_name)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="truncate text-sm font-semibold text-ink">
                        {partner.display_name}
                      </h3>
                      <ComparisonBadge partner={partner} />
                    </div>
                    <p className="mt-1 text-[10px] leading-5 text-ink-faint">
                      Member since {formatISODate(partner.member_since)} · Connected{" "}
                      {formatDateTime(partner.connected_since)}
                    </p>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <Link
                    to={`/partners/${partner.id}`}
                    className="btn-secondary min-h-9 flex-1 px-3 text-xs sm:flex-none"
                  >
                    Shared activity
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                  <Link
                    to={`/partners/${partner.id}/comparison`}
                    className={cn(
                      "min-h-9 px-3 text-xs",
                      partner.comparison_enabled
                        ? "btn-primary"
                        : "btn-secondary",
                    )}
                  >
                    {partner.comparison_enabled ? "Compare progress" : "Comparison"}
                  </Link>
                  <button
                    type="button"
                    onClick={() => setDisconnectTarget(partner)}
                    className="btn-ghost ml-auto min-h-9 px-3 text-xs text-ink-faint hover:text-danger"
                  >
                    Disconnect
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <Modal
        open={inviteOpen}
        onClose={() => {
          if (inviting) return;
          setInviteOpen(false);
        }}
        title={created ? "Invitation ready" : "Invite a training partner"}
        description={
          created
            ? "Share this one-time code privately. The invitation expires in 7 days."
            : "They need an existing REPLOG account. The invitation expires after 7 days and never shares private workout data."
        }
        size="sm"
        footer={
          created ? (
            <button
              type="button"
              className="btn-primary"
              onClick={() => setInviteOpen(false)}
            >
              Done
            </button>
          ) : (
            <>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setInviteOpen(false)}
                disabled={inviting}
              >
                Cancel
              </button>
              <button
                type="submit"
                form="invite-partner-form"
                className="btn-primary"
                disabled={inviting || email.trim().length === 0}
              >
                {inviting ? <Spinner className="h-4 w-4" /> : <UserPlus className="h-4 w-4" />}
                Create invitation
              </button>
            </>
          )
        }
      >
        {created ? (
          <div className="space-y-4">
            <div className="flex items-start gap-3 rounded-xl border border-accent/25 bg-accent/[0.06] px-4 py-3">
              <Check className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
              <p className="text-xs leading-5 text-ink-muted">
                Invitation sent to{" "}
                <span className="font-medium text-ink">
                  {created.invitee.display_name}
                </span>
                . They can accept it from their Pending invitations, or redeem the
                code below.
              </p>
            </div>
            <div>
              <p className="field-label">Invitation code</p>
              <div className="flex items-center gap-2 rounded-lg border border-line bg-[#121714] px-3 py-2.5">
                <code className="min-w-0 flex-1 break-all font-mono text-sm tracking-[0.08em] text-accent">
                  {created.code}
                </code>
                <button
                  type="button"
                  onClick={() => void copyCode(created.code)}
                  className="btn-icon h-8 w-8 shrink-0"
                  aria-label="Copy invitation code"
                >
                  <Copy className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>
        ) : (
          <form id="invite-partner-form" onSubmit={handleInvite} className="space-y-3">
            <div>
              <label htmlFor="partner-email" className="field-label">
                Partner&apos;s email
              </label>
              <input
                id="partner-email"
                type="email"
                autoFocus
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="partner@example.com"
                className="input-field"
                required
              />
              {inviteError && (
                <p role="alert" className="field-error">
                  {inviteError}
                </p>
              )}
            </div>
            <p className="text-[10px] leading-5 text-ink-faint">
              The email must belong to an existing REPLOG account. Invitations are
              visible only to the two people involved and expire after 7 days.
            </p>
          </form>
        )}
      </Modal>

      <Modal
        open={redeemOpen}
        onClose={() => {
          if (!redeeming) setRedeemOpen(false);
        }}
        title="Enter an invitation code"
        description="Use the code your training partner shared with you. Codes are single-use and expire after 7 days."
        size="sm"
        footer={
          <>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => setRedeemOpen(false)}
              disabled={redeeming}
            >
              Cancel
            </button>
            <button
              type="submit"
              form="redeem-invitation-form"
              className="btn-primary"
              disabled={redeeming || code.trim().length === 0}
            >
              {redeeming ? <Spinner className="h-4 w-4" /> : <Link2 className="h-4 w-4" />}
              Connect
            </button>
          </>
        }
      >
        <form id="redeem-invitation-form" onSubmit={handleRedeem} className="space-y-3">
          <div>
            <label htmlFor="invitation-code" className="field-label">
              Invitation code
            </label>
            <input
              id="invitation-code"
              autoFocus
              autoComplete="off"
              spellCheck={false}
              value={code}
              onChange={(event) => setCode(event.target.value.toUpperCase())}
              placeholder="RPLG-XXXX-XXXX-XXXX-XXXX"
              className="input-field font-mono tracking-[0.08em]"
              required
            />
            {redeemError && (
              <p role="alert" className="field-error">
                {redeemError}
              </p>
            )}
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={disconnectTarget !== null}
        title="Disconnect this training partner?"
        description={
          disconnectTarget
            ? `You and ${disconnectTarget.display_name} will no longer see each other's shared activity or comparison. Your personal workout history stays intact.`
            : ""
        }
        confirmLabel="Disconnect"
        loading={disconnecting}
        onConfirm={() => void handleDisconnect()}
        onCancel={() => setDisconnectTarget(null)}
      />
    </div>
  );
}
