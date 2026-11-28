"""Rehearse an offline snapshot import twice, using only synthetic records."""
import base64
import hashlib
import json
import sqlite3
import subprocess
import sys
import tempfile
from pathlib import Path

root = Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory() as tmp:
    tmp = Path(tmp)
    source = tmp/"source"
    source.mkdir()
    pdf = b"%PDF-1.4\narchived synthetic fixture"
    order = dict(_id="order-one", userId="user-one", email="test@example.com", totalAmount=90.5,
                 orderStatus="pending", createdAt="2026-11-02T12:00:00Z", shippingDetails={"name":"Buyer"},
                 items=[], confirmationEmails=[{"kind":"customer","to":"test@example.com","sentAt":{"$date":"2026-11-02T12:00:01Z"}}])
    collections = dict(
        products=[{"_id":"laddu","category":"laddu","name":"Shop's laddu","price":45.25,"available":True}],
        users=[{"_id":"user-one","email":"test@example.com","password":"synthetic-hash","addresses":[]}],
        orders=[order],issuedInvoices=[dict(_id=order["_id"],day="20261102",serial=43,issuedAt={"$date":order["createdAt"]},
                     pdf={"$binary":{"base64":base64.b64encode(pdf).decode(),"subType":"00"}})],
        banners=[],reviews=[],carts=[],wishlists=[],storefrontSettings=[])
    for collection, records in collections.items():
        (source/(collection+".json")).write_text(json.dumps(records))
    dest=tmp/"output"
    subprocess.run([sys.executable,str(root/"scripts/import-snapshot.py"),str(source),str(dest)],check=True)
    db=sqlite3.connect(":memory:")
    db.execute("PRAGMA foreign_keys=ON")
    for migration in sorted((root/"migrations").glob("*.sql")):
        db.executescript(migration.read_text())
    for _ in range(2):
        db.executescript((dest/"data.sql").read_text())
    assert db.execute("SELECT count(*),sum(total_paise),max(serial) FROM invoices").fetchone()==(1,9050,43)
    assert db.execute("SELECT sent_at FROM order_mail").fetchone()[0]
    assert db.execute("SELECT password FROM users").fetchone()==("synthetic-hash",)
    manifest=json.loads((dest/"manifest.json").read_text())
    assert manifest["orderTotalsPaise"]=={"2026-11/pending":9050}
    item=manifest["objects"][0]
    assert item["sha256"]==hashlib.sha256(pdf).hexdigest() and (dest/item["file"]).read_bytes()==pdf
    print("Snapshot import replay, archived bytes, preserved serial, accounts, totals and delivery state passed")
