# FlatMate — Shared Living Discovery Platform (Pune Pilot MVP)

Full-stack prototype built with **Python + FastAPI** (backend) and **Next.js + TypeScript + Tailwind CSS** (frontend).

## Key Features Implemented

### Core Platform Modules
1. **3-Journey Onboarding & Lifestyle Quiz** (`LOOKING_FOR_ROOM`, `LOOKING_FOR_FLATMATE`, `CREATE_GROUP`) with question-skipping tolerance and hard dealbreakers.
2. **Tinder-Style Flatmate Discovery + Mutual Matching** with filters (locality, journey type, verified-only) and consent-first mutual-match unlock.
3. **8-Factor Smart Compatibility Engine** (`budget 20%`, `routine 20%`, `cleanliness 15%`, `food 10%`, `work_style 10%`, `social_lifestyle 10%`, `smoking_pets 10%`, `hobbies 5%`) with **Quiz Confidence %**, **Factor Breakdown**, and plain-English similarity/friction explanations.
4. **Rooms, Flats & PGs Marketplace** with **True Monthly Cost Calculator** (rent + electricity + Wi-Fi + maintenance + maid + move-in estimate), **Household Compatibility Score** (calculated against existing residents), **Safe Visit Scheduler**, and anti-scam warnings.
5. **Real-Time Mutual Match Chat** (WebSocket + REST fallback), one-click **Roommate Conversation Starters**, in-chat **Property Listing Sharing**, and **Report & Block**.

### New Differentiator Features Added
- **Roommate Squad Builder (Journey C)**: Form 2–4 person roommate squads, view live **Squad Synergy Score**, **Pooled Flat Budget**, and shortlist apartments together.
- **Shared Living Pact Generator**: Customizable pre-move-in house rules agreement (quiet hours, guest policy, cleaning schedule, notice period).
- **Shared Household Expense Ledger**: Track Wi-Fi, maid, electricity, and grocery splits per person with settle/unsettled state.
- **Pune Campus & Tech-Park Communities + Locality Radar**: Verified communities (Infosys/TCS Hinjawadi, COEP/PICT, Baner Startups, EON Kharadi, Symbiosis) plus Pune neighborhood rent benchmarks and commute estimates.
- **Progressive Trust & Privacy Controls**: Granular badges (Phone OTP, Work/College domain, Govt ID demo), privacy toggle to hide org name, and Safety Moderation Queue.

## Running Locally

### 1. Start the FastAPI Backend (port 8000)
```bash
cd backend
./.venv/bin/uvicorn app.main:app --reload --port 8000
```
The SQLite database (`backend/flatmate.db`) is auto-created and seeded with 8 Pune pilot personas, 6 flats/PGs, 2 roommate squads, pre-seeded matches, chats, living pact, and expenses on first startup.

API docs: http://127.0.0.1:8000/docs

### 2. Start the Next.js Frontend (port 3000)
```bash
cd frontend
npm run dev
```
Open http://localhost:3000 and pick any **Quick Demo Persona** (e.g. `Aarav Deshmukh` or `Rahul Kulkarni`) or register a brand-new user.

### One-Command Dev Runner
```bash
./start-dev.sh
```
