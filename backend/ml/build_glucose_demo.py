"""Build the sample predictions for the provider's offline glucose demo."""

import json
from pathlib import Path

import pandas as pd
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.svm import SVR


def main():
    backend = Path(__file__).resolve().parents[1]
    samples = pd.read_csv(backend / "dataset.csv").sort_values("acetone_ppm")
    inputs = samples[["acetone_ppm"]]
    model = make_pipeline(StandardScaler(), SVR(kernel="linear", C=100))
    model.fit(inputs, samples["blood_glucose"])
    predictions = [
        {"acetonePpm": ppm, "estimatedGlucose": round(float(prediction), 2)}
        for ppm, prediction in zip(inputs["acetone_ppm"], model.predict(inputs))
    ]
    output = backend.parent / "frontend-web" / "src" / "utils" / "glucoseDemoSamples.json"
    output.write_text(json.dumps(predictions, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
