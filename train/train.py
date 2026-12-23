"""Train the IV-fluid contamination detector by swarm learning, on real CDC NHANES chemistry results.

Four simulated labs each see only one kind of IV fluid. They swap model weights, never results.
Contaminated samples are made by mixing real results with a fluid's known contents, the usual
method in published work because labelled real cases are scarce.

Usage: python train/train.py FOLDER   (downloads two NHANES files into FOLDER if missing)
"""
import json
import pathlib
import sys
import urllib.request

import numpy as np
import pandas as pd

URL = "https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/{}/DataFiles/{}.xpt"
FILES = {"P_BIOPRO": "2017", "BIOPRO_L": "2021"}  # 2017-2020 for training, 2021-2023 for testing
COLS = {"na": "LBXSNASI", "k": "LBXSKSI", "cl": "LBXSCLSI", "hco3": "LBXSC3SI",
        "bun": "LBXSBU", "creat": "LBXSCR", "glu": "LBXSGL", "ca": "LBXSCA"}
FLUIDS = {  # contents in the same units and order as COLS; lactate is not measured as bicarbonate
    "saline": [154, 0, 154, 0, 0, 0, 0, 0],
    "dextrose": [0, 0, 0, 0, 0, 0, 5000, 0],
    "ringer": [130, 4, 109, 0, 0, 0, 0, 5.4],
    "dextrose_saline": [77, 0, 77, 0, 0, 0, 5000, 0],
}
CLASSES = ["clean", *FLUIDS]
DECIMALS = [0, 1, 0, 0, 0, 2, 0, 1]  # as printed on reports
LOG = np.array([0, 0, 0, 0, 1, 1, 1, 0], bool)
HIDDEN = 16


def load(folder, name):
    path = pathlib.Path(folder) / f"{name}.xpt"
    if not path.exists():
        urllib.request.urlretrieve(URL.format(FILES[name], name), path)
    return pd.read_sas(path)[list(COLS.values())].dropna().to_numpy()


def mix(x, fluid, fraction):
    y = x * (1 - fraction) + np.array(FLUIDS[fluid], float) * fraction
    return np.column_stack([np.round(y[:, i], d) for i, d in enumerate(DECIMALS)])


def scale(x, mean, std):
    return (np.where(LOG, np.log(np.maximum(x, 0.05)), x) - mean) / std


def make_set(x, fluids, rng):
    """Half clean, half contaminated with 5-60% fluid."""
    parts, labels = [x], [np.zeros(len(x), int)]
    for f, part in zip(fluids, np.array_split(rng.permutation(len(x)), len(fluids))):
        parts.append(mix(x[part], f, rng.uniform(0.05, 0.6, (len(part), 1))))
        labels.append(np.full(len(part), CLASSES.index(f)))
    return np.concatenate(parts), np.concatenate(labels)


def init(rng):
    return [rng.normal(0, 0.3, (8, HIDDEN)), np.zeros(HIDDEN), rng.normal(0, 0.3, (HIDDEN, len(CLASSES))), np.zeros(len(CLASSES))]


def forward(w, x):
    h = np.tanh(x @ w[0] + w[1])
    z = h @ w[2] + w[3]
    p = np.exp(z - z.max(1, keepdims=True))
    return h, p / p.sum(1, keepdims=True)


def train(w, x, y, epochs, lr, rng):
    w = [a.copy() for a in w]
    for _ in range(epochs):
        for idx in np.array_split(rng.permutation(len(y)), max(1, len(y) // 64)):
            h, p = forward(w, x[idx])
            p[np.arange(len(idx)), y[idx]] -= 1
            p /= len(idx)
            back = (p @ w[2].T) * (1 - h ** 2)
            for a, g in zip(w, [x[idx].T @ back, back.sum(0), h.T @ p, p.sum(0)]):
                a -= lr * g
    return w


def swarm(sets, start, rounds, lr, rng):
    w = start
    for _ in range(rounds):
        local = [train(w, x, y, 1, lr, rng) for x, y in sets]
        w = [np.mean(layer, axis=0) for layer in zip(*local)]
    return w


def score(w, x, mean, std):
    return 1 - forward(w, scale(x, mean, std))[1][:, 0]


def simple_rule(x):
    """What a careful person might do by eye."""
    na, k, cl, hco3, _, _, glu, ca = x.T
    return ((cl > 108) & (ca < 8.4) & (k < 3.5)) | ((glu > 300) & (na < 136) & (ca < 8.4))


def main(folder, seed=0, rounds=150, lr=0.2):
    rng = np.random.default_rng(seed)
    old, new = load(folder, "P_BIOPRO"), load(folder, "BIOPRO_L")
    old = old[rng.permutation(len(old))]
    held, pool = old[:2500], old[2500:]  # held sets the alarm threshold; the test survey is never used for that
    t = np.where(LOG, np.log(pool), pool)
    mean, std = t.mean(0), t.std(0)
    labs = {}
    for f, part in zip(FLUIDS, np.array_split(pool, 4)):
        x, y = make_set(part, [f], rng)
        labs[f] = (scale(x, mean, std), y)
    start = init(rng)
    models = {f"alone ({f} lab)": train(start, *d, rounds, lr, rng) for f, d in labs.items()}
    models["swarm"] = swarm(list(labs.values()), start, rounds, lr, rng)
    models["pooled data"] = train(start, np.concatenate([d[0] for d in labs.values()]),
                                  np.concatenate([d[1] for d in labs.values()]), rounds, lr, rng)
    results = {}
    for name, w in models.items():
        cut = float(np.quantile(score(w, held, mean, std), 0.99))
        row = {"false_alarms": round(float((score(w, new, mean, std) > cut).mean()), 4)}
        for frac in (0.1, 0.2, 0.3, 0.5):
            hits = {f: float((score(w, mix(new, f, frac), mean, std) > cut).mean()) for f in FLUIDS}
            row[f"caught_at_{int(frac * 100)}%"] = {**{f: round(v, 3) for f, v in hits.items()}, "mean": round(float(np.mean(list(hits.values()))), 3)}
        results[name] = row
        if name == "swarm":
            model = {"classes": CLASSES, "order": list(COLS), "log": LOG.astype(int).tolist(), "mean": mean.round(5).tolist(),
                     "std": std.round(5).tolist(), "w": [a.round(4).tolist() for a in w], "threshold": round(cut, 4)}
            sample = np.concatenate([new[:3], mix(new[3:6], "saline", 0.3), mix(new[6:9], "dextrose", 0.2)]).mean(0, keepdims=True)
            model["check"] = {"input": sample[0].round(3).tolist(), "score": round(float(score(w, sample.round(3), mean, std)[0]), 4)}
    results["simple rule"] = {"false_alarms": round(float(simple_rule(new).mean()), 4),
                              **{f"caught_at_{int(f * 100)}%": {"mean": round(float(np.mean([simple_rule(mix(new, k, f)).mean() for k in FLUIDS])), 3)} for f in (0.1, 0.2, 0.3, 0.5)}}
    return model, {"train_people": len(pool), "test_people": len(new), "results": results}


if __name__ == "__main__":
    out = pathlib.Path(__file__).parent.parent
    runs = [main(sys.argv[1], seed) for seed in range(3)]
    (out / "model.js").write_text("// Made by train/train.py. Do not edit by hand.\n(typeof module === 'object' ? module : {}).exports = globalThis.LABPROOF_MODEL = "
                                  + json.dumps(runs[0][0]) + ";\n")
    (out / "train" / "results.json").write_text(json.dumps([r for _, r in runs], indent=1) + "\n")
    for _, r in runs:
        for name, row in r["results"].items():
            print(f"{name:32} false alarms {row['false_alarms']:.3f} | " + " | ".join(f"{k[10:]} {v['mean']:.2f}" for k, v in row.items() if k != "false_alarms"))
        print()
