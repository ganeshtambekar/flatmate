import os
from pathlib import Path
from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parent.parent / ".env")

SECRET_KEY = os.getenv("FLATMATE_SECRET_KEY", "flatmate-pune-pilot-dev-secret-2026")
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 60 * 24 * 7  # 7 days
IS_VERCEL = bool(os.getenv("VERCEL"))
_DEFAULT_SQLITE = "sqlite:////tmp/flatmate.db" if IS_VERCEL else "sqlite:///./flatmate.db"
_raw_db_url = (os.getenv("DATABASE_URL") or "").strip().strip('"').strip("'")
if _raw_db_url.startswith("postgres://"):
    _raw_db_url = "postgresql://" + _raw_db_url[len("postgres://"):]
DATABASE_URL = _raw_db_url or _DEFAULT_SQLITE

PUNE_LOCALITIES = [
    {"name": "Hinjawadi", "zone": "West IT Corridor", "avg_room_rent": 11500, "avg_2bhk": 24000, "avg_3bhk": 33000},
    {"name": "Wakad", "zone": "West Residential", "avg_room_rent": 11000, "avg_2bhk": 23000, "avg_3bhk": 32000},
    {"name": "Baner", "zone": "West Lifestyle Hub", "avg_room_rent": 13500, "avg_2bhk": 28000, "avg_3bhk": 39000},
    {"name": "Balewadi", "zone": "West High Street", "avg_room_rent": 13000, "avg_2bhk": 27000, "avg_3bhk": 37000},
    {"name": "Kothrud", "zone": "Central Student Hub", "avg_room_rent": 9500, "avg_2bhk": 20000, "avg_3bhk": 28000},
    {"name": "Viman Nagar", "zone": "East Airport & Campus", "avg_room_rent": 12500, "avg_2bhk": 26000, "avg_3bhk": 36000},
    {"name": "Kharadi", "zone": "East IT Hub", "avg_room_rent": 12000, "avg_2bhk": 25000, "avg_3bhk": 35000},
    {"name": "Magarpatta", "zone": "South-East Cybercity", "avg_room_rent": 12000, "avg_2bhk": 25500, "avg_3bhk": 35000},
]

PUNE_HUBS = [
    {"id": "hinjawadi-it", "name": "Hinjawadi IT Park (Phase 1-3)", "type": "Tech Park", "near": ["Hinjawadi", "Wakad", "Baner", "Balewadi"]},
    {"id": "eon-kharadi", "name": "EON IT Park & WTC Kharadi", "type": "Tech Park", "near": ["Kharadi", "Viman Nagar", "Magarpatta"]},
    {"id": "magarpatta", "name": "Magarpatta Cybercity", "type": "Tech Park", "near": ["Magarpatta", "Kharadi", "Viman Nagar"]},
    {"id": "coep", "name": "COEP Technological University", "type": "College", "near": ["Kothrud", "Baner", "Viman Nagar"]},
    {"id": "pict", "name": "PICT Pune (Dhankawadi)", "type": "College", "near": ["Kothrud", "Magarpatta"]},
    {"id": "symbiosis", "name": "Symbiosis Viman Nagar", "type": "College", "near": ["Viman Nagar", "Kharadi"]},
]

# Simple locality-to-hub commute matrix (minutes in peak Pune traffic)
COMMUTE_MINUTES = {
    ("Hinjawadi", "hinjawadi-it"): 12, ("Wakad", "hinjawadi-it"): 18, ("Baner", "hinjawadi-it"): 25, ("Balewadi", "hinjawadi-it"): 20,
    ("Kothrud", "hinjawadi-it"): 42, ("Viman Nagar", "hinjawadi-it"): 55, ("Kharadi", "hinjawadi-it"): 60, ("Magarpatta", "hinjawadi-it"): 58,
    ("Kharadi", "eon-kharadi"): 10, ("Viman Nagar", "eon-kharadi"): 16, ("Magarpatta", "eon-kharadi"): 18, ("Baner", "eon-kharadi"): 48,
    ("Magarpatta", "magarpatta"): 8, ("Kharadi", "magarpatta"): 16, ("Viman Nagar", "magarpatta"): 22, ("Kothrud", "magarpatta"): 38,
    ("Kothrud", "coep"): 18, ("Baner", "coep"): 26, ("Balewadi", "coep"): 28, ("Viman Nagar", "coep"): 30,
    ("Kothrud", "pict"): 22, ("Magarpatta", "pict"): 32, ("Wakad", "pict"): 45,
    ("Viman Nagar", "symbiosis"): 8, ("Kharadi", "symbiosis"): 15, ("Magarpatta", "symbiosis"): 22,
}

COMMUNITIES = [
    {"slug": "infosys-tcs-hinjawadi", "name": "Infosys & TCS Hinjawadi", "category": "Corporate", "city": "Pune", "locality": "Hinjawadi", "domain_hint": "infosys.com / tcs.com", "description": "Verified IT engineers & analysts around Phase 1, 2 & 3."},
    {"slug": "baner-startups", "name": "Baner-Balewadi Startup Circle", "category": "Corporate", "city": "Pune", "locality": "Baner", "domain_hint": "startup / product teams", "description": "Product, design, and startup folks seeking modern 2/3BHKs."},
    {"slug": "coep-pict-students", "name": "COEP & PICT Student Hub", "category": "Campus", "city": "Pune", "locality": "Kothrud", "domain_hint": "coep.ac.in / pict.edu", "description": "Engineering undergrads & postgrads looking for quiet study-friendly flats."},
    {"slug": "viman-symbiosis", "name": "Viman Nagar & Symbiosis Network", "category": "Campus", "city": "Pune", "locality": "Viman Nagar", "domain_hint": "siu.edu.in / campus", "description": "Students and aviation/IT professionals near Airport Road & Symbiosis."},
    {"slug": "kharadi-eon-tech", "name": "EON Kharadi & Magarpatta Techies", "category": "Corporate", "city": "Pune", "locality": "Kharadi", "domain_hint": "eon / cybercity", "description": "East Pune tech workforce sharing gated society apartments."},
]

CONVERSATION_STARTERS = [
    "What is your usual sleep schedule on weekdays vs weekends?",
    "How do you prefer dividing maid, Wi-Fi, and electricity bills?",
    "Are overnight guests or friends visiting over the weekend okay with you?",
    "Do you cook at home regularly, or share a cook/tiffin?",
    "How do you handle cleaning common areas like the kitchen and hall?",
]
