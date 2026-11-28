from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import LivingPact, SharedExpense, User
from ..schemas import ExpenseCreateRequest, LivingPactRequest
from ..security import get_current_user

router = APIRouter(prefix="/api/living", tags=["living"])


@router.get("/pacts")
def list_pacts(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    pacts = db.query(LivingPact).filter(LivingPact.owner_id == current_user.id).order_by(LivingPact.updated_at.desc()).all()
    return {
        "pacts": [
            {
                "id": p.id,
                "title": p.title,
                "partner_name": p.partner_name,
                "quiet_hours": p.quiet_hours,
                "guest_policy": p.guest_policy,
                "cleaning_schedule": p.cleaning_schedule,
                "expense_split_rule": p.expense_split_rule,
                "grocery_rule": p.grocery_rule,
                "notice_period_days": p.notice_period_days,
                "custom_rules": p.custom_rules or [],
            }
            for p in pacts
        ]
    }


@router.post("/pacts")
def create_pact(
    payload: LivingPactRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    pact = LivingPact(owner_id=current_user.id, **payload.model_dump())
    db.add(pact)
    db.commit()
    db.refresh(pact)
    return {
        "id": pact.id,
        "title": pact.title,
        "partner_name": pact.partner_name,
        "quiet_hours": pact.quiet_hours,
        "guest_policy": pact.guest_policy,
        "cleaning_schedule": pact.cleaning_schedule,
        "expense_split_rule": pact.expense_split_rule,
        "grocery_rule": pact.grocery_rule,
        "notice_period_days": pact.notice_period_days,
        "custom_rules": pact.custom_rules or [],
    }


@router.get("/expenses")
def list_expenses(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    expenses = db.query(SharedExpense).filter(SharedExpense.creator_id == current_user.id).order_by(SharedExpense.created_at.desc()).all()
    total = sum(e.amount for e in expenses)
    unsettled_share = sum(round(e.amount / max(1, e.split_among)) for e in expenses if not e.settled)
    return {
        "expenses": [
            {
                "id": e.id,
                "title": e.title,
                "category": e.category,
                "amount": e.amount,
                "split_among": e.split_among,
                "per_person": round(e.amount / max(1, e.split_among)),
                "paid_by": e.paid_by,
                "settled": e.settled,
            }
            for e in expenses
        ],
        "summary": {
            "total_logged": total,
            "pending_per_person": unsettled_share,
        },
    }


@router.post("/expenses")
def create_expense(
    payload: ExpenseCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    exp = SharedExpense(creator_id=current_user.id, **payload.model_dump())
    db.add(exp)
    db.commit()
    db.refresh(exp)
    return {
        "id": exp.id,
        "title": exp.title,
        "category": exp.category,
        "amount": exp.amount,
        "split_among": exp.split_among,
        "per_person": round(exp.amount / max(1, exp.split_among)),
        "paid_by": exp.paid_by,
        "settled": exp.settled,
    }


@router.post("/expenses/{expense_id}/toggle-settled")
def toggle_expense(expense_id: int, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    exp = db.query(SharedExpense).filter(SharedExpense.id == expense_id, SharedExpense.creator_id == current_user.id).first()
    if not exp:
        raise HTTPException(status_code=404, detail="Expense not found")
    exp.settled = not exp.settled
    db.commit()
    return {"id": exp.id, "settled": exp.settled}
