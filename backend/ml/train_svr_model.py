"""Train the live acetone -> glucose SVR model from backend/dataset.csv.

The live API (glucose_inference.py) loads backend/models/glucose_svr.pkl, which
must be an sklearn Pipeline ending in SVR with the single feature "Acetone".

Run with the backend venv so the pickle matches the deployed scikit-learn:
    cd backend
    .\\venv\\Scripts\\python ml\\train_svr_model.py
"""

from pathlib import Path

import joblib
import pandas as pd
from sklearn.metrics import mean_absolute_error, r2_score
from sklearn.model_selection import LeaveOneOut, cross_val_predict
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.svm import SVR

BACKEND = Path(__file__).resolve().parents[1]
DATASET = BACKEND / "dataset.csv"
OUTPUT = BACKEND / "models" / "glucose_svr.pkl"


def build_model():
    # Linear kernel: the dataset is almost perfectly linear (r ~ 0.997), and unlike
    # RBF it keeps responding to readings slightly outside the training range
    # instead of collapsing to a constant. Matches the web glucose demo.
    return make_pipeline(StandardScaler(), SVR(kernel="linear", C=100, epsilon=1.0))


def main():
    data = pd.read_csv(DATASET)
    features = data[["acetone_ppm"]].rename(columns={"acetone_ppm": "Acetone"})
    target = data["blood_glucose"]

    cv_pred = cross_val_predict(build_model(), features, target, cv=LeaveOneOut())
    print(f"Samples: {len(data)}  acetone range: {features['Acetone'].min()}-{features['Acetone'].max()} ppm")
    print(f"Leave-one-out MAE: {mean_absolute_error(target, cv_pred):.2f} mg/dL  R2: {r2_score(target, cv_pred):.3f}")

    model = build_model().fit(features, target)
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    joblib.dump(model, OUTPUT)
    print(f"Saved {OUTPUT}")

    for ppm in (0.5, 1.0, 2.0, 3.0, 4.0, 5.5):
        glucose = model.predict(pd.DataFrame({"Acetone": [ppm]}))[0]
        print(f"  {ppm:>4} ppm -> {glucose:6.1f} mg/dL")


if __name__ == "__main__":
    main()
