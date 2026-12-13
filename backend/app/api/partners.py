from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import CurrentUser
from app.schemas.partners import (
    ComparisonPreferenceUpdate,
    ComparisonSharingState,
    InvitationAcceptOut,
    InvitationCreate,
    InvitationOut,
    InvitationRedeem,
    PartnerComparisonOut,
    PartnerDetailOut,
    PartnersOverview,
)
from app.services.partners import (
    accept_invitation,
    cancel_invitation,
    create_invitation,
    disconnect_partner,
    partner_comparison,
    partner_detail,
    partners_overview,
    redeem_invitation,
    reject_invitation,
    set_comparison_preference,
)

router = APIRouter(prefix="/partners", tags=["Training partners"])


@router.get("", response_model=PartnersOverview)
def get_partners(
    current_user: CurrentUser,
    db: Annotated[Session, Depends(get_db)],
) -> PartnersOverview:
    return partners_overview(db, current_user)


@router.post(
    "/invitations",
    response_model=InvitationOut,
    status_code=status.HTTP_201_CREATED,
)
def invite_partner(
    payload: InvitationCreate,
    current_user: CurrentUser,
    db: Annotated[Session, Depends(get_db)],
) -> InvitationOut:
    return create_invitation(db, current_user, str(payload.email))


@router.post("/invitations/redeem", response_model=InvitationAcceptOut)
def redeem_code(
    payload: InvitationRedeem,
    current_user: CurrentUser,
    db: Annotated[Session, Depends(get_db)],
) -> InvitationAcceptOut:
    return redeem_invitation(db, current_user, payload.code)


@router.post(
    "/invitations/{invitation_id}/accept", response_model=InvitationAcceptOut
)
def accept(
    invitation_id: UUID,
    current_user: CurrentUser,
    db: Annotated[Session, Depends(get_db)],
) -> InvitationAcceptOut:
    return accept_invitation(db, current_user, invitation_id)


@router.post(
    "/invitations/{invitation_id}/reject",
    status_code=status.HTTP_204_NO_CONTENT,
)
def reject(
    invitation_id: UUID,
    current_user: CurrentUser,
    db: Annotated[Session, Depends(get_db)],
) -> Response:
    reject_invitation(db, current_user, invitation_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.delete(
    "/invitations/{invitation_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
def cancel(
    invitation_id: UUID,
    current_user: CurrentUser,
    db: Annotated[Session, Depends(get_db)],
) -> Response:
    cancel_invitation(db, current_user, invitation_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.delete("/{partner_user_id}", status_code=status.HTTP_204_NO_CONTENT)
def disconnect(
    partner_user_id: UUID,
    current_user: CurrentUser,
    db: Annotated[Session, Depends(get_db)],
) -> Response:
    disconnect_partner(db, current_user, partner_user_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/{partner_user_id}", response_model=PartnerDetailOut)
def get_partner(
    partner_user_id: UUID,
    current_user: CurrentUser,
    db: Annotated[Session, Depends(get_db)],
    days: int = Query(default=90, ge=7, le=365),
) -> PartnerDetailOut:
    return partner_detail(db, current_user, partner_user_id, days=days)


@router.put(
    "/{partner_user_id}/comparison", response_model=ComparisonSharingState
)
def update_comparison(
    partner_user_id: UUID,
    payload: ComparisonPreferenceUpdate,
    current_user: CurrentUser,
    db: Annotated[Session, Depends(get_db)],
) -> ComparisonSharingState:
    return set_comparison_preference(
        db, current_user, partner_user_id, payload.enabled
    )


@router.get(
    "/{partner_user_id}/comparison", response_model=PartnerComparisonOut
)
def get_comparison(
    partner_user_id: UUID,
    current_user: CurrentUser,
    db: Annotated[Session, Depends(get_db)],
    days: int = Query(default=90, ge=7, le=365),
) -> PartnerComparisonOut:
    return partner_comparison(db, current_user, partner_user_id, days=days)
