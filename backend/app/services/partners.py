from __future__ import annotations

import secrets
from collections import defaultdict
from datetime import UTC, date, datetime, timedelta
from decimal import Decimal
from uuid import UUID

from sqlalchemy import exists, func, or_, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload, selectinload

from app.errors import ApiError, not_found
from app.models import (
    Exercise,
    InvitationCode,
    MuscleGroup,
    SharingPreference,
    TrainingPartner,
    User,
    WorkoutEntry,
    WorkoutSession,
)
from app.schemas.common import MuscleGroupBrief
from app.schemas.partners import (
    ComparisonPoint,
    ComparisonSharingState,
    ComparisonTotals,
    ComparisonWeek,
    ExerciseComparison,
    ExerciseComparisonSide,
    InvitationAcceptOut,
    InvitationOut,
    PartnerComparisonOut,
    PartnerDetailOut,
    PartnerProfile,
    PartnerSummary,
    PartnersOverview,
    SharedActivityItem,
    SharedCalendarDay,
)
from app.serializers import group_brief, round2
from app.services.dashboard import current_streak
from app.timeutils import iso_week_label, today_local, week_start

INVITATION_TTL_DAYS = 7
INVITATION_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
INVITATION_GROUPS = 4
INVITATION_GROUP_SIZE = 4
MAX_ACTIVITY_DAYS = 365
MAX_SHARED_ACTIVITY_ITEMS = 20


def _now_utc() -> datetime:
    return datetime.now(tz=UTC)


def _canonical_pair(first: UUID, second: UUID) -> tuple[UUID, UUID]:
    return (first, second) if first < second else (second, first)


def _public_profile(user: User) -> PartnerProfile:
    return PartnerProfile(
        id=str(user.id),
        display_name=user.display_name,
        member_since=user.created_at.date(),
    )


def _invitation_out(invitation: InvitationCode) -> InvitationOut:
    return InvitationOut(
        id=str(invitation.id),
        code=invitation.code,
        status=invitation.status,
        inviter=_public_profile(invitation.inviter),
        invitee=_public_profile(invitation.invitee),
        expires_at=invitation.expires_at,
        created_at=invitation.created_at,
        responded_at=invitation.responded_at,
    )


def _generate_code() -> str:
    groups = [
        "".join(secrets.choice(INVITATION_ALPHABET) for _ in range(INVITATION_GROUP_SIZE))
        for _ in range(INVITATION_GROUPS)
    ]
    return "RPLG-" + "-".join(groups)


def expire_stale_invitations(db: Session) -> None:
    """Move overdue pending invitations to an explicit, persisted expired state."""
    db.execute(
        update(InvitationCode)
        .where(
            InvitationCode.status == "pending",
            InvitationCode.expires_at <= _now_utc(),
        )
        .values(status="expired")
        .execution_options(synchronize_session=False)
    )
    # Persist expiry even when the caller subsequently raises (for example,
    # when an invitee tries to accept an already-expired invitation).
    db.commit()


def _find_partner_row(
    db: Session, first: UUID, second: UUID, *, lock: bool = False
) -> TrainingPartner | None:
    user_a_id, user_b_id = _canonical_pair(first, second)
    stmt = select(TrainingPartner).where(
        TrainingPartner.user_a_id == user_a_id,
        TrainingPartner.user_b_id == user_b_id,
    )
    if lock:
        stmt = stmt.with_for_update()
    return db.scalar(stmt)


def require_partner_row(
    db: Session, current_user_id: UUID, partner_user_id: UUID
) -> TrainingPartner:
    if current_user_id == partner_user_id:
        raise not_found("Training partner not found")
    partner = _find_partner_row(db, current_user_id, partner_user_id)
    if not partner:
        raise not_found("Training partner not found")
    return partner


def _partner_user(row: TrainingPartner, current_user_id: UUID) -> User:
    return row.user_b if row.user_a_id == current_user_id else row.user_a


def _preferences(
    db: Session, partner_id: UUID
) -> dict[UUID, SharingPreference]:
    rows = db.scalars(
        select(SharingPreference).where(
            SharingPreference.training_partner_id == partner_id
        )
    ).all()
    return {row.user_id: row for row in rows}


def _sharing_state(
    db: Session, row: TrainingPartner, current_user_id: UUID, partner_user_id: UUID
) -> ComparisonSharingState:
    preferences = _preferences(db, row.id)
    you_share = bool(
        preferences.get(current_user_id)
        and preferences[current_user_id].comparison_enabled
    )
    partner_shares = bool(
        preferences.get(partner_user_id)
        and preferences[partner_user_id].comparison_enabled
    )
    return ComparisonSharingState(
        you_share=you_share,
        partner_shares=partner_shares,
        enabled=you_share and partner_shares,
    )


def _partner_summary(
    db: Session, row: TrainingPartner, current_user_id: UUID
) -> PartnerSummary:
    partner_user = _partner_user(row, current_user_id)
    sharing = _sharing_state(db, row, current_user_id, partner_user.id)
    return PartnerSummary(
        id=str(partner_user.id),
        display_name=partner_user.display_name,
        member_since=partner_user.created_at.date(),
        connected_since=row.created_at,
        you_share_comparison=sharing.you_share,
        partner_shares_comparison=sharing.partner_shares,
        comparison_enabled=sharing.enabled,
    )


def _pending_invitation_between(
    db: Session, first: UUID, second: UUID
) -> InvitationCode | None:
    return db.scalar(
        select(InvitationCode).where(
            InvitationCode.status == "pending",
            or_(
                (InvitationCode.inviter_id == first)
                & (InvitationCode.invitee_id == second),
                (InvitationCode.inviter_id == second)
                & (InvitationCode.invitee_id == first),
            ),
        )
    )


def partners_overview(db: Session, current_user: User) -> PartnersOverview:
    expire_stale_invitations(db)

    rows = list(
        db.scalars(
            select(TrainingPartner)
            .options(
                joinedload(TrainingPartner.user_a),
                joinedload(TrainingPartner.user_b),
            )
            .where(
                or_(
                    TrainingPartner.user_a_id == current_user.id,
                    TrainingPartner.user_b_id == current_user.id,
                )
            )
            .order_by(TrainingPartner.created_at.desc())
        ).all()
    )

    invitations = list(
        db.scalars(
            select(InvitationCode)
            .options(
                joinedload(InvitationCode.inviter),
                joinedload(InvitationCode.invitee),
            )
            .where(
                InvitationCode.status == "pending",
                or_(
                    InvitationCode.inviter_id == current_user.id,
                    InvitationCode.invitee_id == current_user.id,
                ),
            )
            .order_by(InvitationCode.created_at.desc())
        ).unique().all()
    )

    db.commit()

    return PartnersOverview(
        partners=[_partner_summary(db, row, current_user.id) for row in rows],
        incoming_invitations=[
            _invitation_out(item)
            for item in invitations
            if item.invitee_id == current_user.id
        ],
        outgoing_invitations=[
            _invitation_out(item)
            for item in invitations
            if item.inviter_id == current_user.id
        ],
    )


def create_invitation(db: Session, inviter: User, email: str) -> InvitationOut:
    expire_stale_invitations(db)
    invitee = db.scalar(
        select(User).where(func.lower(User.email) == email.strip().lower())
    )
    if not invitee:
        raise ApiError(
            404,
            "invitee_not_found",
            "No REPLOG account uses that email address.",
        )
    if invitee.id == inviter.id:
        raise ApiError(400, "self_invitation", "You cannot invite yourself.")

    if _find_partner_row(db, inviter.id, invitee.id):
        raise ApiError(
            409,
            "already_partners",
            "You are already training partners with this person.",
        )
    if _pending_invitation_between(db, inviter.id, invitee.id):
        raise ApiError(
            409,
            "invitation_pending",
            "An invitation between you and this person is already pending.",
        )

    for _ in range(5):
        invitation = InvitationCode(
            inviter_id=inviter.id,
            invitee_id=invitee.id,
            code=_generate_code(),
            status="pending",
            expires_at=_now_utc() + timedelta(days=INVITATION_TTL_DAYS),
        )
        db.add(invitation)
        try:
            db.commit()
        except IntegrityError as exc:
            db.rollback()
            message = str(exc.orig)
            if "uq_invitation_pending_pair" in message:
                raise ApiError(
                    409,
                    "invitation_pending",
                    "An invitation between you and this person is already pending.",
                ) from exc
            continue

        invitation = db.scalar(
            select(InvitationCode)
            .options(
                joinedload(InvitationCode.inviter),
                joinedload(InvitationCode.invitee),
            )
            .where(InvitationCode.id == invitation.id)
        )
        assert invitation is not None
        return _invitation_out(invitation)

    raise ApiError(
        409,
        "invitation_conflict",
        "Could not create a unique invitation. Please try again.",
    )


def _invitation_for_invitee(
    db: Session, current_user: User, invitation_id: UUID
) -> InvitationCode:
    invitation = db.scalar(
        select(InvitationCode)
        .where(
            InvitationCode.id == invitation_id,
            InvitationCode.invitee_id == current_user.id,
        )
        .with_for_update()
    )
    if not invitation:
        raise not_found("Invitation not found")
    return invitation


def _ensure_pending(invitation: InvitationCode) -> None:
    if invitation.status == "expired" or invitation.expires_at <= _now_utc():
        invitation.status = "expired"
        raise ApiError(409, "invitation_expired", "This invitation has expired.")
    if invitation.status != "pending":
        raise ApiError(
            409,
            "invitation_not_pending",
            "This invitation is no longer pending.",
        )


def _accept_invitation(
    db: Session, current_user: User, invitation: InvitationCode
) -> InvitationAcceptOut:
    _ensure_pending(invitation)
    if _find_partner_row(db, invitation.inviter_id, invitation.invitee_id):
        raise ApiError(
            409,
            "already_partners",
            "You are already training partners with this person.",
        )

    user_a_id, user_b_id = _canonical_pair(invitation.inviter_id, invitation.invitee_id)
    row = TrainingPartner(user_a_id=user_a_id, user_b_id=user_b_id)
    invitation.status = "accepted"
    invitation.responded_at = _now_utc()
    db.add(row)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise ApiError(
            409,
            "already_partners",
            "You are already training partners with this person.",
        ) from exc

    row = db.scalar(
        select(TrainingPartner)
        .options(
            joinedload(TrainingPartner.user_a),
            joinedload(TrainingPartner.user_b),
        )
        .where(TrainingPartner.id == row.id)
    )
    assert row is not None
    return InvitationAcceptOut(
        partner=_partner_summary(db, row, current_user.id),
        message="Training partner connected.",
    )


def accept_invitation(
    db: Session, current_user: User, invitation_id: UUID
) -> InvitationAcceptOut:
    expire_stale_invitations(db)
    invitation = _invitation_for_invitee(db, current_user, invitation_id)
    return _accept_invitation(db, current_user, invitation)


def redeem_invitation(
    db: Session, current_user: User, code: str
) -> InvitationAcceptOut:
    expire_stale_invitations(db)
    normalized = "".join(code.split()).upper()
    invitation = db.scalar(
        select(InvitationCode)
        .where(
            InvitationCode.code == normalized,
            InvitationCode.invitee_id == current_user.id,
        )
        .with_for_update()
    )
    if not invitation:
        raise not_found("Invitation not found for this code")
    return _accept_invitation(db, current_user, invitation)


def reject_invitation(db: Session, current_user: User, invitation_id: UUID) -> None:
    expire_stale_invitations(db)
    invitation = _invitation_for_invitee(db, current_user, invitation_id)
    _ensure_pending(invitation)
    invitation.status = "rejected"
    invitation.responded_at = _now_utc()
    db.commit()


def cancel_invitation(db: Session, current_user: User, invitation_id: UUID) -> None:
    expire_stale_invitations(db)
    invitation = db.scalar(
        select(InvitationCode)
        .where(
            InvitationCode.id == invitation_id,
            InvitationCode.inviter_id == current_user.id,
        )
        .with_for_update()
    )
    if not invitation:
        raise not_found("Invitation not found")
    _ensure_pending(invitation)
    invitation.status = "cancelled"
    invitation.responded_at = _now_utc()
    db.commit()


def disconnect_partner(
    db: Session, current_user: User, partner_user_id: UUID
) -> None:
    row = require_partner_row(db, current_user.id, partner_user_id)
    db.delete(row)
    db.flush()
    db.execute(
        update(InvitationCode)
        .where(
            InvitationCode.status == "pending",
            or_(
                (InvitationCode.inviter_id == current_user.id)
                & (InvitationCode.invitee_id == partner_user_id),
                (InvitationCode.inviter_id == partner_user_id)
                & (InvitationCode.invitee_id == current_user.id),
            ),
        )
        .values(status="cancelled", responded_at=_now_utc())
        .execution_options(synchronize_session=False)
    )
    db.commit()


def _activity_sessions(
    db: Session, user_id: UUID, start: date, end: date
) -> list[WorkoutSession]:
    has_entries = exists().where(WorkoutEntry.session_id == WorkoutSession.id)
    return list(
        db.scalars(
            select(WorkoutSession)
            .options(
                joinedload(WorkoutSession.muscle_group),
                selectinload(WorkoutSession.entries),
            )
            .where(
                WorkoutSession.user_id == user_id,
                WorkoutSession.workout_date >= start,
                WorkoutSession.workout_date <= end,
                has_entries,
            )
            .order_by(
                WorkoutSession.workout_date.desc(),
                WorkoutSession.created_at.desc(),
            )
        ).unique().all()
    )


def partner_detail(
    db: Session,
    current_user: User,
    partner_user_id: UUID,
    *,
    days: int = 90,
) -> PartnerDetailOut:
    days = max(7, min(days, MAX_ACTIVITY_DAYS))
    row = require_partner_row(db, current_user.id, partner_user_id)
    partner_user = _partner_user(row, current_user.id)
    today = today_local()
    start = today - timedelta(days=days - 1)

    your_sessions = _activity_sessions(db, current_user.id, start, today)
    partner_sessions = _activity_sessions(db, partner_user.id, start, today)

    def by_day(
        sessions: list[WorkoutSession],
    ) -> dict[date, dict[UUID, MuscleGroup]]:
        days_map: dict[date, dict[UUID, MuscleGroup]] = defaultdict(dict)
        for session in sessions:
            days_map[session.workout_date][session.muscle_group_id] = (
                session.muscle_group
            )
        return days_map

    your_days = by_day(your_sessions)
    partner_days = by_day(partner_sessions)
    all_dates = sorted(set(your_days) | set(partner_days))

    calendar: list[SharedCalendarDay] = []
    co_training: list[SharedCalendarDay] = []
    for day in all_dates:
        you_groups = your_days.get(day, {})
        partner_groups = partner_days.get(day, {})
        shared_ids = set(you_groups) & set(partner_groups)
        item = SharedCalendarDay(
            date=day,
            you=[group_brief(group) for group in you_groups.values()],
            partner=[group_brief(group) for group in partner_groups.values()],
            shared=[group_brief(you_groups[group_id]) for group_id in shared_ids],
        )
        calendar.append(item)
        if shared_ids:
            co_training.append(item)

    your_group_ids = {
        group_id for groups in your_days.values() for group_id in groups
    }
    partner_group_ids = {
        group_id for groups in partner_days.values() for group_id in groups
    }
    shared_group_ids = your_group_ids & partner_group_ids
    group_lookup: dict[UUID, MuscleGroup] = {
        group.id: group
        for groups in list(your_days.values()) + list(partner_days.values())
        for group in groups.values()
    }

    recent: list[SharedActivityItem] = []
    for session in your_sessions + partner_sessions:
        is_you = session.user_id == current_user.id
        recent.append(
            SharedActivityItem(
                date=session.workout_date,
                user_id=str(session.user_id),
                display_name=(
                    current_user.display_name if is_you else partner_user.display_name
                ),
                is_you=is_you,
                muscle_group=group_brief(session.muscle_group),
                exercise_count=len(session.entries),
            )
        )
    recent.sort(key=lambda item: (item.date, item.is_you), reverse=True)

    return PartnerDetailOut(
        partner=_public_profile(partner_user),
        connected_since=row.created_at,
        sharing=_sharing_state(db, row, current_user.id, partner_user.id),
        window_days=days,
        start_date=start,
        end_date=today,
        shared_muscle_groups=[
            group_brief(group_lookup[group_id]) for group_id in shared_group_ids
        ],
        co_training_days=co_training,
        calendar=calendar,
        recent_activity=recent[:MAX_SHARED_ACTIVITY_ITEMS],
    )


def set_comparison_preference(
    db: Session,
    current_user: User,
    partner_user_id: UUID,
    enabled: bool,
) -> ComparisonSharingState:
    row = require_partner_row(db, current_user.id, partner_user_id)
    preference = db.scalar(
        select(SharingPreference).where(
            SharingPreference.training_partner_id == row.id,
            SharingPreference.user_id == current_user.id,
        )
    )
    if not preference:
        preference = SharingPreference(
            training_partner_id=row.id,
            user_id=current_user.id,
            comparison_enabled=enabled,
        )
        db.add(preference)
    else:
        preference.comparison_enabled = enabled
    db.commit()
    return _sharing_state(db, row, current_user.id, partner_user_id)


def _entry_top_set(entry: WorkoutEntry):
    return max(
        entry.sets,
        key=lambda item: (Decimal(str(item.weight_kg)), item.reps),
    )


def _entry_volume(entry: WorkoutEntry) -> Decimal:
    return sum(
        (Decimal(str(item.weight_kg)) * item.reps for item in entry.sets),
        Decimal(0),
    )


def _exercise_side(entries: list[WorkoutEntry]) -> ExerciseComparisonSide:
    points: list[ComparisonPoint] = []
    total_volume = Decimal(0)
    target_reps = entries[-1].exercise.target_reps if entries else 0

    for entry in sorted(entries, key=lambda item: item.session.workout_date):
        top_set = _entry_top_set(entry)
        volume = _entry_volume(entry)
        total_volume += volume
        points.append(
            ComparisonPoint(
                date=entry.session.workout_date,
                top_weight=round2(top_set.weight_kg),
                top_reps=top_set.reps,
                volume=round2(volume),
            )
        )

    first_weight = points[0].top_weight if points else 0.0
    latest_weight = points[-1].top_weight if points else 0.0
    return ExerciseComparisonSide(
        sessions=len(points),
        latest_top_weight=latest_weight,
        first_top_weight=first_weight,
        weight_change=round2(latest_weight - first_weight),
        total_volume=round2(total_volume),
        target_reps=target_reps,
        series=points,
    )


def _comparison_totals(
    entries: list[WorkoutEntry], start: date, end: date, window_days: int
) -> ComparisonTotals:
    sessions = {entry.session_id: entry.session for entry in entries}
    active_dates = {session.workout_date for session in sessions.values()}
    total_volume = sum((_entry_volume(entry) for entry in entries), Decimal(0))
    consistency = (
        round((len(active_dates) / window_days) * 100, 1) if window_days else 0.0
    )
    return ComparisonTotals(
        sessions=len(sessions),
        active_days=len(active_dates),
        total_volume=round2(total_volume),
        consistency_pct=consistency,
        current_streak=current_streak(active_dates, today_local()),
    )


def _weekly_comparison(
    your_entries: list[WorkoutEntry],
    partner_entries: list[WorkoutEntry],
    start: date,
    end: date,
) -> list[ComparisonWeek]:
    def facts(entries: list[WorkoutEntry]) -> dict[date, dict]:
        buckets: dict[date, dict] = defaultdict(
            lambda: {"sessions": set(), "days": set(), "volume": Decimal(0)}
        )
        for entry in entries:
            week = week_start(entry.session.workout_date)
            bucket = buckets[week]
            bucket["sessions"].add(entry.session_id)
            bucket["days"].add(entry.session.workout_date)
            bucket["volume"] += _entry_volume(entry)
        return buckets

    your_weeks = facts(your_entries)
    partner_weeks = facts(partner_entries)
    cursor = week_start(start)
    final_week = week_start(end)
    weeks: list[ComparisonWeek] = []
    while cursor <= final_week:
        you = your_weeks.get(cursor, {})
        partner = partner_weeks.get(cursor, {})
        weeks.append(
            ComparisonWeek(
                week_start=cursor,
                week_label=iso_week_label(cursor),
                you_sessions=len(you.get("sessions", set())),
                partner_sessions=len(partner.get("sessions", set())),
                you_active_days=len(you.get("days", set())),
                partner_active_days=len(partner.get("days", set())),
                you_volume=round2(you.get("volume", Decimal(0))),
                partner_volume=round2(partner.get("volume", Decimal(0))),
            )
        )
        cursor += timedelta(days=7)
    return weeks


def partner_comparison(
    db: Session,
    current_user: User,
    partner_user_id: UUID,
    *,
    days: int = 90,
) -> PartnerComparisonOut:
    days = max(7, min(days, MAX_ACTIVITY_DAYS))
    row = require_partner_row(db, current_user.id, partner_user_id)
    partner_user = _partner_user(row, current_user.id)
    sharing = _sharing_state(db, row, current_user.id, partner_user.id)
    today = today_local()
    start = today - timedelta(days=days - 1)

    response = PartnerComparisonOut(
        enabled=sharing.enabled,
        sharing=sharing,
        partner=_public_profile(partner_user),
        window_days=days,
        start_date=start,
        end_date=today,
    )
    if not sharing.enabled:
        return response

    entries = list(
        db.scalars(
            select(WorkoutEntry)
            .join(WorkoutSession, WorkoutSession.id == WorkoutEntry.session_id)
            .options(
                joinedload(WorkoutEntry.exercise).joinedload(Exercise.muscle_group),
                joinedload(WorkoutEntry.session).joinedload(
                    WorkoutSession.muscle_group
                ),
                selectinload(WorkoutEntry.sets),
            )
            .where(
                WorkoutSession.user_id.in_([current_user.id, partner_user.id]),
                WorkoutSession.workout_date >= start,
                WorkoutSession.workout_date <= today,
            )
            .order_by(WorkoutSession.workout_date.asc())
        ).unique().all()
    )

    grouped: dict[UUID, dict[tuple[UUID, str], list[WorkoutEntry]]] = {
        current_user.id: defaultdict(list),
        partner_user.id: defaultdict(list),
    }
    for entry in entries:
        exercise = entry.exercise
        key = (exercise.muscle_group_id, exercise.normalized_name)
        grouped[entry.session.user_id][key].append(entry)

    common_keys = set(grouped[current_user.id]) & set(grouped[partner_user.id])
    common_exercises: list[ExerciseComparison] = []
    for key in common_keys:
        yours = grouped[current_user.id][key]
        partners = grouped[partner_user.id][key]
        exercise = yours[0].exercise
        common_exercises.append(
            ExerciseComparison(
                exercise_name=exercise.name,
                muscle_group=group_brief(exercise.muscle_group),
                you=_exercise_side(yours),
                partner=_exercise_side(partners),
            )
        )
    common_exercises.sort(
        key=lambda item: (
            item.muscle_group.name.lower(),
            item.exercise_name.lower(),
        )
    )

    your_entries = [entry for entry in entries if entry.session.user_id == current_user.id]
    partner_entries = [
        entry for entry in entries if entry.session.user_id == partner_user.id
    ]

    response.you_totals = _comparison_totals(your_entries, start, today, days)
    response.partner_totals = _comparison_totals(partner_entries, start, today, days)
    response.weekly = _weekly_comparison(your_entries, partner_entries, start, today)
    response.common_exercises = common_exercises
    return response
