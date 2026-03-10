"""
Smart Canteen Demand Predictor - ML Model Training
Run: python train_model.py
This will generate canteen_model.pkl and label_encoders.pkl
"""

import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestRegressor
from sklearn.model_selection import train_test_split
from sklearn.metrics import mean_absolute_error, r2_score
from sklearn.preprocessing import LabelEncoder
import joblib
import random
from datetime import datetime, timedelta

# ── Synthetic Dataset Generation ─────────────────────────────────────────────
def generate_dataset(n=2000):
    days     = ["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"]
    meals    = ["Breakfast","Lunch","Dinner"]
    weathers = ["Sunny","Cloudy","Rainy","Cold","Hot"]
    events   = ["None","Holiday","Sports Day","Exam Week","Fest"]

    # Base demand map
    base_demand = {
        ("Breakfast","Weekday"): 130, ("Breakfast","Weekend"): 75,
        ("Lunch","Weekday"):     290, ("Lunch","Weekend"):     160,
        ("Dinner","Weekday"):    200, ("Dinner","Weekend"):    130,
    }

    weather_effect = {"Sunny": 5, "Cloudy": -5, "Rainy": 20, "Cold": 15, "Hot": -10}
    event_effect   = {"None": 0, "Holiday": -80, "Sports Day": 60, "Exam Week": -30, "Fest": 120}
    day_effect     = {"Monday": 10,"Tuesday": 0,"Wednesday": 5,"Thursday": -5,
                      "Friday": 25,"Saturday": -60,"Sunday": -70}

    rows = []
    start_date = datetime(2023, 1, 1)
    for i in range(n):
        date    = start_date + timedelta(days=random.randint(0, 730))
        day     = days[date.weekday()]
        meal    = random.choice(meals)
        weather = random.choice(weathers)
        event   = random.choices(events, weights=[70, 5, 8, 10, 7])[0]

        day_type = "Weekend" if day in ["Saturday","Sunday"] else "Weekday"
        base = base_demand[(meal, day_type)]
        orders = (
            base
            + day_effect[day]
            + weather_effect[weather]
            + event_effect[event]
            + random.gauss(0, 20)  # noise
        )
        orders = max(20, int(orders))

        rows.append({
            "date":          date.strftime("%Y-%m-%d"),
            "day_of_week":   day,
            "meal_time":     meal,
            "weather":       weather,
            "special_event": event,
            "orders":        orders
        })

    return pd.DataFrame(rows)

# ── Encode Features ───────────────────────────────────────────────────────────
def encode_dataframe(df):
    DAY_MAP     = {"Monday":0,"Tuesday":1,"Wednesday":2,"Thursday":3,"Friday":4,"Saturday":5,"Sunday":6}
    MEAL_MAP    = {"Breakfast":0,"Lunch":1,"Dinner":2}
    WEATHER_MAP = {"Sunny":0,"Cloudy":1,"Rainy":2,"Cold":3,"Hot":4}
    EVENT_MAP   = {"None":0,"Holiday":1,"Sports Day":2,"Exam Week":3,"Fest":4}

    df["day_enc"]     = df["day_of_week"].map(DAY_MAP)
    df["meal_enc"]    = df["meal_time"].map(MEAL_MAP)
    df["weather_enc"] = df["weather"].map(WEATHER_MAP)
    df["event_enc"]   = df["special_event"].map(EVENT_MAP)
    return df

# ── Train & Evaluate ──────────────────────────────────────────────────────────
def train():
    print("🍽️  Smart Canteen Demand Predictor — Model Training")
    print("=" * 55)

    print("📊 Generating synthetic training dataset (2000 records)...")
    df = generate_dataset(2000)
    df = encode_dataframe(df)

    # Save dataset for reference
    df.to_csv("training_data.csv", index=False)
    print(f"✅ Dataset saved to training_data.csv ({len(df)} rows)")

    X = df[["day_enc","meal_enc","weather_enc","event_enc"]]
    y = df["orders"]

    X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42)
    print(f"\n📐 Train: {len(X_train)} | Test: {len(X_test)}")

    print("\n🤖 Training Random Forest Regressor...")
    rf = RandomForestRegressor(
        n_estimators=200,
        max_depth=12,
        min_samples_split=5,
        min_samples_leaf=2,
        random_state=42,
        n_jobs=-1
    )
    rf.fit(X_train, y_train)

    y_pred = rf.predict(X_test)
    mae  = mean_absolute_error(y_test, y_pred)
    r2   = r2_score(y_test, y_pred)

    print(f"\n📈 Model Performance:")
    print(f"   MAE  : {mae:.2f} meals")
    print(f"   R²   : {r2:.4f}")

    # Feature importance
    features = ["Day of Week","Meal Time","Weather","Special Event"]
    importances = rf.feature_importances_
    print(f"\n🔍 Feature Importances:")
    for f, imp in zip(features, importances):
        bar = "█" * int(imp * 50)
        print(f"   {f:<20} {bar} {imp:.3f}")

    # Save model
    joblib.dump(rf, "canteen_model.pkl")
    print("\n✅ Model saved to canteen_model.pkl")

    # Save encoders (maps for reference)
    encoders = {
        "DAY_MAP":     {"Monday":0,"Tuesday":1,"Wednesday":2,"Thursday":3,"Friday":4,"Saturday":5,"Sunday":6},
        "MEAL_MAP":    {"Breakfast":0,"Lunch":1,"Dinner":2},
        "WEATHER_MAP": {"Sunny":0,"Cloudy":1,"Rainy":2,"Cold":3,"Hot":4},
        "EVENT_MAP":   {"None":0,"Holiday":1,"Sports Day":2,"Exam Week":3,"Fest":4}
    }
    joblib.dump(encoders, "label_encoders.pkl")
    print("✅ Encoders saved to label_encoders.pkl")

    # Sample predictions
    print("\n🧪 Sample Predictions:")
    samples = [
        ("Friday", "Lunch", "Sunny",  "None",       "Expected ~320"),
        ("Sunday", "Dinner","Rainy",  "None",        "Expected ~150"),
        ("Monday", "Lunch", "Rainy",  "Sports Day",  "Expected ~360"),
        ("Saturday","Breakfast","Cold","Holiday",    "Expected ~50"),
    ]
    for day, meal, weather, event, note in samples:
        from app import DAY_MAP, MEAL_MAP, WEATHER_MAP, EVENT_MAP
        feats = [[DAY_MAP[day], MEAL_MAP[meal], WEATHER_MAP[weather], EVENT_MAP[event]]]
        pred = int(rf.predict(feats)[0])
        print(f"   {day:10} {meal:10} {weather:8} {event:12} → {pred:>4} meals  {note}")

    print("\n🎉 Training complete! Start the API with: python app.py")

if __name__ == "__main__":
    train()
