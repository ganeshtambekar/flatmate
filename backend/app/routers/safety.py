from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import Block, PropertyListing, Report, User
from ..schemas import BlockCreateRequest, ReportCreateRequest
from ..security import get_current_user

router = APIRouter(prefix="/api/safety", tags=["safety"])


@router.post("/report")
def create_report(
    payload: ReportCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not payload.target_user_id and not payload.target_listing_id:
        raise HTTPException(status_code=400, detail="Must specify target_user_id or target_listing_id")
    report = Report(
        reporter_id=current_user.id,
        target_user_id=payload.target_user_id,
        target_listing_id=payload.target_listing_id,
        reason=payload.reason,
        details=payload.details,
    )
    db.add(report)
    db.commit()
    db.refresh(report)
    return {"id": report.id, "status": report.status, "message": "Report submitted to Pune Safety Moderation Queue."}


@router.post("/block")
def block_user(
    payload: BlockCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if payload.target_user_id == current_user.id:
        raise HTTPException(status_code=400, detail="Cannot block yourself")
    existing = (
        db.query(Block)
        .filter(Block.blocker_id == current_user.id, Block.blocked_id == payload.target_user_id)
        .first()
    )
    if not existing:
        db.add(Block(blocker_id=current_user.id, blocked_id=payload.target_user_id))
        db.commit()
    return {"status": "blocked", "target_user_id": payload.target_user_id}


@router.get("/blocks")
def my_blocks(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    blocks = db.query(Block).filter(Block.blocker_id == current_user.id).all()
    out = []
    for b in blocks:
        u = db.query(User).filter(User.id == b.blocked_id).first()
        out.append({"user_id": b.blocked_id, "name": u.profile.name if (u and u.profile) else "User"})
    return {"blocks": out}


@router.delete("/blocks/{target_user_id}")
def unblock_user(target_user_id: int, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    db.query(Block).filter(Block.blocker_id == current_user.id, Block.blocked_id == target_user_id).delete()
    db.commit()
    return {"status": "unblocked", "user_id": target_user_id}


@router.get("/moderation")
def moderation_queue(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    reports = db.query(Report).order_by(Report.created_at.desc()).all()
    items = []
    for r in reports:
        target_user = db.query(User).filter(User.id == r.target_user_id).first() if r.target_user_id else None
        target_listing = db.query(PropertyListing).filter(PropertyListing.id == r.target_listing_id).first() if r.target_listing_id else None
        items.append(
            {
                "id": r.id,
                "reason": r.reason,
                "details": r.details,
                "status": r.status,
                "target_user_name": target_user.profile.name if (target_user and target_user.profile) else None,
                "target_listing_title": target_listing.title if target_listing else None,
                "created_at": r.created_at.isoformat() if r.created_at else None,
            }
        )
    return {"reports": items}


@router.post("/moderation/{report_id}/resolve")
def resolve_report(report_id: int, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    r = db.query(Report).filter(Report.id == report_id).first()
    if not r:
        raise HTTPException(status_code=404, detail="Report not found")
    r.status = "reviewed"
    db.commit()
    return {"id": r.id, "status": r.status}
