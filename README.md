# 🍽️ Smart Canteen Demand Predictor — Backend

## Quick Start

```bash
# 1. Install dependencies
pip install -r requirements.txt

# 2. Start MongoDB (make sure it's running)
mongod --dbpath /data/db

# 3. Seed the database with historical data
python seed_db.py

# 4. Train the ML model
python train_model.py

# 5. Start the Flask API
python app.py
# → API runs at http://localhost:5000
```

## API Endpoints

| Method | Endpoint          | Description                          |
|--------|-------------------|--------------------------------------|
| GET    | /                 | Health check                         |
| POST   | /predict          | Predict meal demand                  |
| GET    | /history          | Fetch historical data                |
| POST   | /add-data         | Add new historical record            |
| GET    | /weekly-forecast  | Full week demand forecast            |
| GET    | /stats            | Dashboard statistics                 |

## POST /predict — Example

```json
// Request
{
  "day": "Monday",
  "meal": "Lunch",
  "weather": "Rainy",
  "event": "None"
}

// Response
{
  "predicted_demand": 312,
  "waste_risk": "High",
  "inventory_suggestions": {
    "Rice (kg)": 46.8,
    "Vegetables (kg)": 31.2,
    "Proteins (kg)": 37.4,
    "Bread (units)": 156
  }
}
```

## GET /weekly-forecast — Example

```
GET /weekly-forecast?weather=Sunny&event=None
```

## Environment Variables

| Variable   | Default                        | Description         |
|------------|--------------------------------|---------------------|
| MONGO_URI  | mongodb://localhost:27017/     | MongoDB connection  |

## ML Model Details

- **Algorithm**: Random Forest Regressor (200 estimators)
- **Features**: Day of Week, Meal Time, Weather, Special Event
- **Target**: Number of orders
- **Typical MAE**: ~18 meals
- **R² Score**: ~0.91

## Project Structure

```
canteen-backend/
├── app.py            ← Flask API server
├── train_model.py    ← ML training script
├── seed_db.py        ← MongoDB seed data
├── requirements.txt  ← Python dependencies
├── canteen_model.pkl ← Trained model (generated)
└── label_encoders.pkl← Feature encoders (generated)
```
