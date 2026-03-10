"""
Smart Canteen - MongoDB Seed Script
Populates the database with 6 months of realistic historical data.
Run: python seed_db.py
"""

from pymongo import MongoClient
from datetime import datetime, timedelta
import random
import os

MONGO_URI = os.getenv("MONGO_URI", "mongodb://localhost:27017/")
client = MongoClient(MONGO_URI)
db = client["canteen_db"]
col = db["historical_data"]

days     = ["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"]
meals    = ["Breakfast","Lunch","Dinner"]
weathers = ["Sunny","Cloudy","Rainy","Cold","Hot"]
events   = ["None","None","None","None","None","Holiday","Sports Day","Exam Week","Fest"]

base = {
    ("Breakfast","Monday"):130, ("Breakfast","Friday"):140, ("Breakfast","Saturday"):75,
    ("Lunch","Monday"):280,    ("Lunch","Friday"):320,     ("Lunch","Saturday"):160,
    ("Dinner","Monday"):200,   ("Dinner","Friday"):230,    ("Dinner","Saturday"):130,
}

def get_base(meal, day):
    key = (meal, day)
    if key in base: return base[key]
    if day in ["Saturday","Sunday"]:
        return {"Breakfast":72,"Lunch":155,"Dinner":128}[meal]
    return {"Breakfast":128,"Lunch":275,"Dinner":195}[meal]

records = []
start = datetime.now() - timedelta(days=180)

for i in range(180):
    date = start + timedelta(days=i)
    day  = days[date.weekday()]
    for meal in meals:
        weather = random.choice(weathers)
        event   = random.choice(events)

        weather_eff = {"Sunny":5,"Cloudy":-5,"Rainy":20,"Cold":15,"Hot":-10}[weather]
        event_eff   = {"None":0,"Holiday":-80,"Sports Day":60,"Exam Week":-30,"Fest":120}[event]
        orders = max(15, int(get_base(meal, day) + weather_eff + event_eff + random.gauss(0, 18)))

        records.append({
            "date":    date.strftime("%Y-%m-%d"),
            "day":     day,
            "meal":    meal,
            "weather": weather,
            "event":   event,
            "orders":  orders,
            "created": datetime.utcnow()
        })

col.drop()
col.insert_many(records)
print(f"✅ Inserted {len(records)} historical records into MongoDB")
print(f"   Database: canteen_db | Collection: historical_data")
