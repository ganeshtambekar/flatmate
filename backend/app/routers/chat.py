from typing import Dict, List
from fastapi import APIRouter, Depends, HTTPException, WebSocket, WebSocketDisconnect
from sqlalchemy.orm import Session

from ..config import CONVERSATION_STARTERS
from ..database import get_db
from ..models import Block, Conversation, Message, PropertyListing, User
from ..schemas import MessageCreateRequest
from ..security import decode_access_token, get_current_user
from .auth import serialize_user_summary

router = APIRouter(prefix="/api/chat", tags=["chat"])


class ConnectionManager:
    def __init__(self):
        self.active: Dict[int, List[WebSocket]] = {}

    async def connect(self, conv_id: int, ws: WebSocket):
        await ws.accept()
        self.active.setdefault(conv_id, []).append(ws)

    def disconnect(self, conv_id: int, ws: WebSocket):
        if conv_id in self.active and ws in self.active[conv_id]:
            self.active[conv_id].remove(ws)

    async def broadcast(self, conv_id: int, payload: dict):
        for ws in list(self.active.get(conv_id, [])):
            try:
                await ws.send_json(payload)
            except Exception:
                self.disconnect(conv_id, ws)


manager = ConnectionManager()


def _verify_access(conv: Conversation, user_id: int, db: Session):
    if conv.user_a_id != user_id and conv.user_b_id != user_id:
        raise HTTPException(status_code=403, detail="Not part of this conversation")
    other_id = conv.user_b_id if conv.user_a_id == user_id else conv.user_a_id
    blocked = (
        db.query(Block)
        .filter(
            ((Block.blocker_id == user_id) & (Block.blocked_id == other_id))
            | ((Block.blocker_id == other_id) & (Block.blocked_id == user_id))
        )
        .first()
    )
    if blocked:
        raise HTTPException(status_code=403, detail="Conversation unavailable due to block")


@router.get("/starters")
def get_starters():
    return {"starters": CONVERSATION_STARTERS}


@router.get("/conversations")
def list_conversations(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    convs = (
        db.query(Conversation)
        .filter((Conversation.user_a_id == current_user.id) | (Conversation.user_b_id == current_user.id))
        .order_by(Conversation.created_at.desc())
        .all()
    )
    output = []
    for c in convs:
        other_id = c.user_b_id if c.user_a_id == current_user.id else c.user_a_id
        blocked = (
            db.query(Block)
            .filter(
                ((Block.blocker_id == current_user.id) & (Block.blocked_id == other_id))
                | ((Block.blocker_id == other_id) & (Block.blocked_id == current_user.id))
            )
            .first()
        )
        if blocked:
            continue
        other = db.query(User).filter(User.id == other_id).first()
        last_msg = (
            db.query(Message)
            .filter(Message.conversation_id == c.id)
            .order_by(Message.created_at.desc())
            .first()
        )
        output.append(
            {
                "id": c.id,
                "match_id": c.match_id,
                "other_user": serialize_user_summary(other, include_private=False) if other else None,
                "last_message": {
                    "content": last_msg.content,
                    "sender_id": last_msg.sender_id,
                    "created_at": last_msg.created_at.isoformat() if last_msg.created_at else None,
                }
                if last_msg
                else None,
            }
        )
    return {"conversations": output}


@router.get("/conversations/{conv_id}/messages")
def get_messages(conv_id: int, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    conv = db.query(Conversation).filter(Conversation.id == conv_id).first()
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found")
    _verify_access(conv, current_user.id, db)

    msgs = (
        db.query(Message)
        .filter(Message.conversation_id == conv_id)
        .order_by(Message.created_at.asc())
        .all()
    )
    out = []
    for m in msgs:
        shared = None
        if m.shared_listing_id:
            lst = db.query(PropertyListing).filter(PropertyListing.id == m.shared_listing_id).first()
            if lst:
                shared = {
                    "id": lst.id,
                    "title": lst.title,
                    "locality": lst.locality,
                    "rent_monthly": lst.rent_monthly,
                    "bhk_type": lst.bhk_type,
                }
        out.append(
            {
                "id": m.id,
                "conversation_id": m.conversation_id,
                "sender_id": m.sender_id,
                "content": m.content,
                "shared_listing": shared,
                "created_at": m.created_at.isoformat() if m.created_at else None,
            }
        )
    return {"messages": out}


@router.post("/conversations/{conv_id}/messages")
async def send_message(
    conv_id: int,
    payload: MessageCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    conv = db.query(Conversation).filter(Conversation.id == conv_id).first()
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found")
    _verify_access(conv, current_user.id, db)

    if not payload.content.strip():
        raise HTTPException(status_code=400, detail="Message cannot be empty")

    msg = Message(
        conversation_id=conv_id,
        sender_id=current_user.id,
        content=payload.content.strip(),
        shared_listing_id=payload.shared_listing_id,
    )
    db.add(msg)
    db.commit()
    db.refresh(msg)

    shared = None
    if msg.shared_listing_id:
        lst = db.query(PropertyListing).filter(PropertyListing.id == msg.shared_listing_id).first()
        if lst:
            shared = {
                "id": lst.id,
                "title": lst.title,
                "locality": lst.locality,
                "rent_monthly": lst.rent_monthly,
                "bhk_type": lst.bhk_type,
            }

    serialized = {
        "id": msg.id,
        "conversation_id": msg.conversation_id,
        "sender_id": msg.sender_id,
        "content": msg.content,
        "shared_listing": shared,
        "created_at": msg.created_at.isoformat() if msg.created_at else None,
    }
    await manager.broadcast(conv_id, serialized)
    return serialized


@router.websocket("/ws/{conv_id}")
async def chat_websocket(websocket: WebSocket, conv_id: int, token: str, db: Session = Depends(get_db)):
    user_id = decode_access_token(token)
    if not user_id:
        await websocket.close(code=4001)
        return
    conv = db.query(Conversation).filter(Conversation.id == conv_id).first()
    if not conv or (conv.user_a_id != user_id and conv.user_b_id != user_id):
        await websocket.close(code=4003)
        return
    await manager.connect(conv_id, websocket)
    try:
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        manager.disconnect(conv_id, websocket)
