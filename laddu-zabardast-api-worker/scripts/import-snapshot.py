"""Prepare a private, offline D1/R2 import from relaxed mongoexport JSON files."""
import argparse
import base64
import hashlib
import json
import os
import shutil
import sqlite3
import tempfile
from datetime import datetime
from decimal import Decimal
from pathlib import Path
from urllib.parse import unquote, urlparse

COLLECTIONS = ("users", "products", "banners", "storefrontSettings", "reviews", "carts",
               "wishlists", "orders", "issuedInvoices")
ROOT = Path(__file__).resolve().parents[1]


def rows(directory, collection):
    source = directory / (collection + ".json")
    if not source.is_file():
        raise ValueError(f"Missing {source.name}. Supply an empty file for an empty collection.")
    with source.open(encoding="utf-8") as stream:
        first = stream.read(1)
        while first and first.isspace():
            first = stream.read(1)
        stream.seek(0)
        if first == "[":
            yield from json.load(stream)
        else:
            for line in stream:
                if line.strip():
                    yield json.loads(line)


def date(value):
    if isinstance(value, dict):
        value = value["$date"]
    return value


def pack(value):
    return json.dumps(value, ensure_ascii=False, separators=(",", ":"), allow_nan=False)


def cents(value):
    amount = Decimal(str(value)) * 100
    if amount != amount.to_integral_value():
        raise ValueError("Fractional paise in order data")
    return int(amount)


def product(raw):
    result = {k: raw[k] for k in ("key", "name", "category", "weight", "description", "imageUrl", "available",
                                    "price", "foodDetails", "variantDetails", "bestSeller", "newArrival") if k in raw}
    result.update(id=raw["_id"], _id=raw["_id"], productType=raw["category"])
    if raw["category"] == "laddu":
        result["sweetenerPrices"] = {**raw.get("sweetenerPrices", {}), "jaggery": raw["price"]}
    return result


def prepare(args, destination):
    db = sqlite3.connect(":memory:")
    db.execute("PRAGMA foreign_keys=ON")
    for migration in sorted((ROOT / "migrations").glob("*.sql")):
        db.executescript(migration.read_text())
    manifest = []
    keys = {}
    counts = {}
    orders = {}
    totals = {}
    serials = {}

    def object_file(binding, key, data):
        checksum = hashlib.sha256(data).hexdigest()
        previous = keys.get((binding, key))
        if previous and previous != checksum:
            raise ValueError("Conflicting R2 object " + key)
        if previous:
            return
        keys[(binding, key)] = checksum
        relative = "objects/" + checksum
        (destination / relative).write_bytes(data)
        manifest.append(dict(binding=binding, key=key, file=relative, sha256=checksum))

    def move_images(value):
        if isinstance(value, list):
            for child in value:
                move_images(child)
        if isinstance(value, dict):
            for k, v in value.items():
                if k in ("imageUrl", "imageURL", "image_url") and isinstance(v,str) and "/uploads/" in urlparse(v).path:
                    name = unquote(urlparse(v).path.rsplit("/uploads/",1)[1])
                    if Path(name).name != name or not args.uploads or not args.image_base:
                        raise ValueError("Legacy uploads require --uploads and --image-base")
                    object_file("IMAGES", "products/"+name, (args.uploads / name).read_bytes())
                    value[k] = args.image_base.rstrip("/") + "/products/" + name
                else:
                    move_images(v)

    (destination / "objects").mkdir()
    for collection in COLLECTIONS:
        counts[collection] = 0
        for raw in rows(args.source, collection):
            counts[collection] += 1
            move_images(raw)
            rid = raw.get("_id")
            if collection == "users":
                addresses = [{**a,"id":a.get("_id",a.get("id"))} for a in raw.get("addresses") or []]
                db.execute("INSERT INTO users(id,email,password,googleSubject,role,firstName,lastName,phone,photoURL,picture,createdAt,addresses) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
                           (rid,raw["email"],raw.get("password") or None,raw.get("googleSubject") or None,raw.get("role") or "customer",
                            raw.get("firstName",""),raw.get("lastName",""),raw.get("phone"),raw.get("photoURL"),raw.get("picture"),
                            date(raw.get("createdAt","")),pack(addresses)))
            elif collection == "products":
                db.execute("INSERT INTO products(packet) VALUES (?)",(pack(product(raw)),))
            elif collection == "banners":
                banner = {k:raw.get(k,"") for k in ("id","name","key","description","order")}
                for old,new in (("image_url","imageURL"),("alt_url","altURL"),("button_link","buttonLink"),("button_text","buttonText"),("is_active","isActive")):
                    banner[new] = raw.get(old)
                db.execute("INSERT INTO banners VALUES (?,?)",(banner["id"],pack(banner)))
            elif collection == "storefrontSettings":
                db.execute("INSERT INTO storefront_settings VALUES (?,?)",(rid,pack(raw["hiddenShortcuts"])))
            elif collection == "reviews":
                db.execute("INSERT INTO reviews(id,packet) VALUES (?,?)",(rid,pack({**raw,"id":rid})))
            elif collection in ("carts","wishlists"):
                items = raw.get("items") or []
                if collection == "wishlists":
                    items = [product(item) for item in items]
                db.execute(f"INSERT INTO {collection} VALUES (?,?)",(rid,pack(items)))
                for receipt in raw.get("reorders",[]):
                    db.execute("INSERT INTO reorders VALUES (?,?,?,?)",(rid,receipt["requestId"],receipt["orderId"],
                               pack({"added":receipt["added"],"skipped":receipt.get("skipped") or []})))
            elif collection == "orders":
                jobs = raw.pop("confirmationEmails",[]) or []
                raw["id"] = rid
                raw["orderStatus"] = raw["status"] = raw.get("orderStatus") or raw.get("status") or "processing"
                raw["createdAt"] = raw["date"] = date(raw.get("createdAt") or raw.get("date") or "")
                orders[rid] = raw
                group = raw["createdAt"][:7] + "/" + raw["status"]
                totals[group] = totals.get(group,0) + cents(raw["totalAmount"])
                db.execute("INSERT INTO orders (id,user_id,request_id,request_hash,packet) VALUES (?,?,?,?,?)",(rid,raw["userId"],"legacy:"+rid,"legacy",pack(raw)))
                for job in jobs:
                    sent = date(job.get("sentAt"))
                    scheduled = date(job.get("nextAttemptAt"))
                    due = int(datetime.fromisoformat(scheduled.replace("Z","+00:00")).timestamp()) if scheduled else 0
                    db.execute("INSERT INTO order_mail VALUES (?,?,?,?,?,?,?)",(rid,job.get("event") or "confirmed",job["kind"],
                               job["to"],due,sent,job.get("attempts",0)))
            elif collection == "issuedInvoices":
                day,serial = raw["day"],raw["serial"]
                order = orders.get(rid,{})
                binary = raw.get("pdf")
                if not order and not binary:
                    raise ValueError("Unarchived invoice with missing order " + rid)
                if binary:
                    data=base64.b64decode(binary["$binary"]["base64"],validate=True)
                    if not data.startswith(b"%PDF-"):
                        raise ValueError("Invalid archived invoice " + rid)
                    object_file("INVOICES",f"invoices/{day}{serial:06d}.pdf",data)
                db.execute("INSERT INTO invoices VALUES (?,?,?,?,?,?,?,?)",(rid,order.get("userId",""),day,serial,date(raw["issuedAt"]),
                           raw.get("customerName") or order.get("shippingDetails",{}).get("name",""),
                           cents(raw.get("totalAmount",order.get("totalAmount",0))),pack(order)))
                serials[day] = max(serials.get(day,0),serial)
    # Export data only. Apply to an empty migrated destination. Identical reruns skip matching keys.
    with (destination/"data.sql").open("w",encoding="utf-8") as output:
        for table in ("users","products","banners","storefront_settings","reviews","carts","wishlists","orders","invoices","order_mail","reorders"):
            names=[r[1] for r in db.execute(f"PRAGMA table_info({table})")]
            quoted=",".join("quote("+name+")" for name in names)
            for values in db.execute(f"SELECT {quoted} FROM {table} ORDER BY rowid"):
                output.write(f"INSERT INTO {table} ({','.join(names)}) VALUES ({','.join(values)}) ON CONFLICT DO NOTHING;\n")
    (destination/"manifest.json").write_text(json.dumps(dict(collections=counts,orderTotalsPaise=totals,
                   highestSerialByDay=serials,objects=manifest),indent=2))
    db.close()


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source",type=Path)
    parser.add_argument("output",type=Path)
    parser.add_argument("--uploads",type=Path)
    parser.add_argument("--image-base")
    args=parser.parse_args()
    if args.output.exists():
        parser.error("Choose a new output directory")
    os.umask(0o077)
    tmp=Path(tempfile.mkdtemp(dir=args.output.parent))
    try:
        prepare(args,tmp)
        tmp.rename(args.output)
    except BaseException:
        shutil.rmtree(tmp)
        raise

if __name__=="__main__":
    main()
