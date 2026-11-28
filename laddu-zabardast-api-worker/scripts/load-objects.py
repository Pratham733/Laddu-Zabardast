"""Copy only manifest-verified catalog images and archived invoices to local or remote R2."""
import argparse
import hashlib
import json
import subprocess
from pathlib import Path

root = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("snapshot", type=Path)
parser.add_argument("--remote", action="store_true")
parser.add_argument("--images", default="laddu-zabardast-images")
parser.add_argument("--invoices", default="laddu-zabardast-invoices")
args = parser.parse_args()
base = args.snapshot.resolve()
objects = json.loads((base / "manifest.json").read_text())["objects"]
targets = {"IMAGES": args.images, "INVOICES": args.invoices}
for item in objects:
    source = (base / item["file"]).resolve()
    if not source.is_relative_to(base / "objects") or hashlib.sha256(source.read_bytes()).hexdigest() != item["sha256"]:
        raise ValueError("Invalid object or checksum")
    binding = item["binding"]
    if binding not in targets or not item["key"].startswith({"IMAGES": "products/", "INVOICES": "invoices/"}[binding]):
        raise ValueError("Unexpected manifest key")
for item in objects:
    source = base / item["file"]
    suffix = Path(item["key"]).suffix.lower()
    media = {".pdf": "application/pdf", ".jpeg": "image/jpeg", ".jpg": "image/jpeg",
             ".png": "image/png", ".webp": "image/webp"}.get(suffix, "application/octet-stream")
    subprocess.run([str(root / "node_modules/.bin/wrangler"), "r2", "object", "put",
                    targets[item["binding"]] + "/" + item["key"], "--file", str(source),
                    "--content-type", media, "--remote" if args.remote else "--local"], cwd=root, check=True)
print(f"Copied {len(objects)} verified objects")
