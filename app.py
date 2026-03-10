"""
Smart Canteen Demand Predictor - Flask Backend API
Run: python app.py
API runs on http://localhost:5000
"""

from flask import Flask, request, jsonify
from flask_cors import CORS
from pymongo import MongoClient
from datetime import datetime, timedelta
import joblib
import numpy as np
import pandas as pd
import os
import logging

app = Flask(__name__)
CORS(app)

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# ── MongoDB Connection ──────────────────────────────────────────────────────
MONGO_URI = os.getenv("MONGO_URI", "mongodb://localhost:27017/")
client = MongoClient(MONGO_URI)
db = client["canteen_db"]
historical_col = db["historical_data"]
predictions_col = db["predictions"]

# ── Load ML Model ───────────────────────────────────────────────────────────
MODEL_PATH = "canteen_model.pkl"
ENCODER_PATH = "label_encoders.pkl"

model = None
encoders = None

def load_model():
    global model, encoders
    if os.path.exists(MODEL_PATH) and os.path.exists(ENCODER_PATH):
        model = joblib.load(MODEL_PATH)
        encoders = joblib.load(ENCODER_PATH)
        logger.info("✅ ML model loaded successfully")
    else:
        logger.warning("⚠️  Model not found. Run train_model.py first.")

load_model()

# ── Feature Encoding ─────────────────────────────────────────────────────────
DAY_MAP = {
    "Monday": 0, "Tuesday": 1, "Wednesday": 2, "Thursday": 3,
    "Friday": 4, "Saturday": 5, "Sunday": 6
}
MEAL_MAP = {"Breakfast": 0, "Lunch": 1, "Dinner": 2}
WEATHER_MAP = {"Sunny": 0, "Cloudy": 1, "Rainy": 2, "Cold": 3, "Hot": 4}
EVENT_MAP = {"None": 0, "Holiday": 1, "Sports Day": 2, "Exam Week": 3, "Fest": 4}

def encode_features(day, meal, weather, event):
    return [
        DAY_MAP.get(day, 0),
        MEAL_MAP.get(meal, 1),
        WEATHER_MAP.get(weather, 0),
        EVENT_MAP.get(event, 0)
    ]

# ── Helper: Fallback heuristic if model not loaded ───────────────────────────
def heuristic_predict(day, meal, weather, event):
    base = {"Breakfast": 120, "Lunch": 280, "Dinner": 180}.get(meal, 200)
    day_mult = {
        "Monday": 1.1, "Tuesday": 1.0, "Wednesday": 1.05,
        "Thursday": 0.95, "Friday": 1.2, "Saturday": 0.7, "Sunday": 0.65
    }.get(day, 1.0)
    weather_mult = {"Rainy": 1.15, "Cold": 1.1, "Hot": 0.9}.get(weather, 1.0)
    event_mult = {"Holiday": 0.5, "Sports Day": 1.3, "Exam Week": 0.8, "Fest": 1.5}.get(event, 1.0)
    noise = np.random.randint(-15, 15)
    return int(base * day_mult * weather_mult * event_mult + noise)

# ════════════════════════════════════════════════════════════════════════════
# ROUTES
# ════════════════════════════════════════════════════════════════════════════

@app.route("/", methods=["GET"])
def index():
    return jsonify({"status": "Smart Canteen API running", "version": "1.0.0"})


# ── POST /predict ─────────────────────────────────────────────────────────────
@app.route("/predict", methods=["POST"])
def predict():
    try:
        data = request.get_json()
        day     = data.get("day", "Monday")
        meal    = data.get("meal", "Lunch")
        weather = data.get("weather", "Sunny")
        event   = data.get("event", "None")

        if model:
            features = np.array([encode_features(day, meal, weather, event)])
            predicted = int(model.predict(features)[0])
        else:
            predicted = heuristic_predict(day, meal, weather, event)

        # Waste risk: if predicted > 300 flag high waste
        waste_risk = "High" if predicted > 300 else "Medium" if predicted > 200 else "Low"

        # Inventory suggestion (simple multiplier)
        inventory = {
            "Rice (kg)":      round(predicted * 0.15, 1),
            "Vegetables (kg)": round(predicted * 0.10, 1),
            "Proteins (kg)":  round(predicted * 0.12, 1),
            "Bread (units)":  predicted // 2,
        }

        record = {
            "input": {"day": day, "meal": meal, "weather": weather, "event": event},
            "predicted_demand": predicted,
            "waste_risk": waste_risk,
            "inventory": inventory,
            "timestamp": datetime.utcnow()
        }
        predictions_col.insert_one(record)

        return jsonify({
            "predicted_demand": predicted,
            "waste_risk": waste_risk,
            "inventory_suggestions": inventory
        })

    except Exception as e:
        logger.error(f"Prediction error: {e}")
        return jsonify({"error": str(e)}), 500


# ── GET /history ──────────────────────────────────────────────────────────────
@app.route("/history", methods=["GET"])
def get_history():
    try:
        records = list(historical_col.find({}, {"_id": 0}).sort("date", -1).limit(100))
        return jsonify({"data": records, "count": len(records)})
    except Exception as e:
        return jsonify({"error": str(e)}), 500


# ── POST /add-data ────────────────────────────────────────────────────────────
@app.route("/add-data", methods=["POST"])
def add_data():
    try:
        data = request.get_json()
        required = ["date", "day", "meal", "weather", "event", "orders"]
        for field in required:
            if field not in data:
                return jsonify({"error": f"Missing field: {field}"}), 400

        data["created_at"] = datetime.utcnow()
        historical_col.insert_one({k: v for k, v in data.items() if k != "_id"})
        return jsonify({"message": "Data added successfully"})
    except Exception as e:
        return jsonify({"error": str(e)}), 500


# ── GET /weekly-forecast ──────────────────────────────────────────────────────
@app.route("/weekly-forecast", methods=["GET"])
def weekly_forecast():
    try:
        weather = request.args.get("weather", "Sunny")
        event   = request.args.get("event", "None")
        days    = ["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"]
        meals   = ["Breakfast","Lunch","Dinner"]
        forecast = []

        for day in days:
            day_data = {"day": day, "meals": {}}
            total = 0
            for meal in meals:
                if model:
                    features = np.array([encode_features(day, meal, weather, event)])
                    pred = int(model.predict(features)[0])
                else:
                    pred = heuristic_predict(day, meal, weather, event)
                day_data["meals"][meal] = pred
                total += pred
            day_data["total"] = total
            forecast.append(day_data)

        return jsonify({"forecast": forecast, "weather": weather, "event": event})
    except Exception as e:
        return jsonify({"error": str(e)}), 500


# ── GET /stats ────────────────────────────────────────────────────────────────
@app.route("/stats", methods=["GET"])
def stats():
    try:
        total_records = historical_col.count_documents({})
        total_preds   = predictions_col.count_documents({})

        pipeline = [{"$group": {"_id": None, "avg": {"$avg": "$orders"}, "max": {"$max": "$orders"}}}]
        result = list(historical_col.aggregate(pipeline))
        avg_orders = round(result[0]["avg"], 1) if result else 0
        max_orders = result[0]["max"] if result else 0

        return jsonify({
            "total_historical_records": total_records,
            "total_predictions_made": total_preds,
            "average_daily_orders": avg_orders,
            "peak_orders": max_orders
        })
    except Exception as e:
        return jsonify({"error": str(e)}), 500


if __name__ == "__main__":
    app.run(debug=True, host="0.0.0.0", port=5001)
