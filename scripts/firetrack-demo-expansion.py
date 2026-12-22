#!/usr/bin/env python3
"""FireTrack – dopuna demo podataka za nove module. Zadano samo provjera, --apply za upis.
Ne pravi prijavne račune, ne mijenja pravila, ne briše dokumente.
Pokreće se u Google Cloud Shellu s odabranim projektom firetrack-d9b65.
"""
import argparse
import base64
import collections
import gzip
import hashlib
import json
import subprocess
import sys
import urllib.request
import urllib.parse
import urllib.error

PROJECT = "firetrack-d9b65"
ORG_ID = "7OzCQhnGVE0cyIIQ7Uqg"
ORG_NAME = "DVD Demo Test"
BASE = "https://firestore.googleapis.com/v1/"
SEED_ID = "firetrack-demo-expansion-2026-v1"
PACKED = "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"
DIGEST = "6a11ef282fd036a506900fa624c3ee987c1a6ffa79aaecc170fe62a6ddfb4052"
# Dozvoljeni su samo dokumenti evidencija unutar ovog jedinog DVD-a.
COLLECTIONS = frozenset("""dogadaji kalendar najamDoma kalendarOdazivi kalendarStanje pregledPredlosci
preglediVozila gorivo osobnaOprema osobnaOpremaZapisi hidranti hidrantPregledi""".split())
SOURCE_COLLECTIONS = frozenset(("clanovi","vozila","inventar","zaduzenja"))

def root_path():
    return "projects/" + PROJECT + "/databases/(default)/documents"

def org_path():
    return root_path() + "/orgs/" + ORG_ID

def decode_seed():
    raw = gzip.decompress(base64.b64decode(PACKED))
    if hashlib.sha256(raw).hexdigest() != DIGEST:
        raise RuntimeError("Datoteka je oštećena; prekid.")
    pack = json.loads(raw)
    seen = set()
    for row in pack["rows"]:
        parts = row["path"].split("/")
        if (len(parts) != 2 or parts[0] not in COLLECTIONS or
                not all(x and x not in (".", "..") for x in parts) or
                row["path"] in seen or not isinstance(row["fields"], dict)):
            raise RuntimeError("Nedopušten ili ponovljen put.")
        if parts[0] == "dogadaji" and parts[1] not in ("plan-demo2-termin-01", "demo2-co2"):
            raise RuntimeError("Nedopušten događaj.")
        seen.add(row["path"])
    if len(pack["rows"]) != 164 or len(pack["sources"]) != 79:
        raise RuntimeError("Neočekivan broj dokumenata.")
    for row in pack["sources"]:
        parts = row["path"].split("/")
        if len(parts) != 2 or parts[0] not in SOURCE_COLLECTIONS or not parts[1] or parts[1] in (".", ".."):
            raise RuntimeError("Nedopušten izvor.")
    return pack

class Firestore:
    def __init__(self, token):
        self.token = token

    def request(self, path, body=None, params=None):
        url = BASE + urllib.parse.quote(path, safe="/():")
        if params:
            url += "?" + urllib.parse.urlencode(params)
        req = urllib.request.Request(
            url,
            data=json.dumps(body, ensure_ascii=False, separators=(",", ":")).encode("utf-8") if body is not None else None,
            headers={"Authorization": "Bearer " + self.token, "Content-Type": "application/json"},
            method="POST" if body is not None else "GET",
        )
        with urllib.request.urlopen(req, timeout=90) as r:
            return json.load(r)

    def collections(self, parent):
        page = ""
        while True:
            body = {"pageSize": 100}
            if page:
                body["pageToken"] = page
            r = self.request(parent + ":listCollectionIds", body)
            yield from r.get("collectionIds", [])
            page = r.get("nextPageToken", "")
            if not page:
                break

    def first_document(self, collection):
        return self.request(org_path() + "/" + collection, params={"pageSize": 1, "showMissing": "true"}).get("documents", [])

def list_docs(fs, col):
    page = ""
    while True:
        params = {"pageSize": 100, "showMissing": "true"}
        if page:
            params["pageToken"] = page
        result = fs.request(org_path() + "/" + col, params=params)
        yield from result.get("documents", [])
        page = result.get("nextPageToken", "")
        if not page:
            break

def verify_empty(fs, pack, verbose=True):
    org = fs.request(org_path())
    f = org.get("fields", {})
    if org.get("name") != org_path() or f.get("name", {}).get("stringValue") != ORG_NAME:
        raise RuntimeError("Naziv ili ID društva ne odgovara. Ništa nije upisano.")
    if f.get("status", {}).get("stringValue") != "active":
        raise RuntimeError("Demo društvo nije aktivno. Ništa nije upisano.")
    if f.get("demoSeed", {}).get("mapValue", {}).get("fields", {}).get("id", {}).get("stringValue") != "firetrack-demo-2026-v1":
        raise RuntimeError("Izvorni demo uvoz nije potvrđen. Ništa nije upisano.")
    if "demoExpansionSeed" in f:
        raise RuntimeError("Dodatni demo uvoz je već izvršen. Ništa nije upisano.")
    if not org.get("updateTime"):
        raise RuntimeError("Nije moguće potvrditi stanje dokumenta društva.")
    for col in sorted(COLLECTIONS - {"dogadaji"}):
        if fs.first_document(col):
            raise RuntimeError("Nova kolekcija nije prazna: " + col + ". Ništa nije upisano.")
    for col in sorted(SOURCE_COLLECTIONS):
        actual = {d["name"].rsplit("/",1)[-1]:d.get("fields", {}) for d in list_docs(fs,col)}
        for src in pack["sources"]:
            src_col, key = src["path"].split("/")
            if src_col != col:
                continue
            fields = actual.get(key)
            if fields is None or any(fields.get(k) != v for k,v in src["fields"].items()):
                raise RuntimeError("Izvorni demo zapis nedostaje ili je promijenjen: " + src["path"] + ". Ništa nije upisano.")
    event_names = {d["name"] for d in list_docs(fs,"dogadaji")}
    for row in pack["rows"]:
        if row["path"].startswith("dogadaji/") and org_path()+"/"+row["path"] in event_names:
            raise RuntimeError("Demo događaj već postoji. Ništa nije upisano.")
    if verbose:
        print("PROVJERA: točan projekt, ID, naziv, aktivan DVD i izvorni demo uvoz.")
        print("PROVJERA: 79 povezanih izvora i nove kolekcije.")
        print("Postojeći članovi, vozila, inventura, događaji i članstva ostaju nepromijenjeni.")
    return org["updateTime"]

def make_writes(rows, update_time):
    writes = [{
        "update": {"name": org_path(), "fields": {"demoExpansionSeed": {"mapValue": {"fields": {
            "id": {"stringValue": SEED_ID}, "documentCount": {"integerValue": str(len(rows))}
        }}}}},
        "updateMask": {"fieldPaths": ["demoExpansionSeed"]},
        "currentDocument": {"updateTime": update_time},
        "updateTransforms": [{"fieldPath": "demoExpansionSeed.importedAt", "setToServerValue": "REQUEST_TIME"}]
    }]
    for row in rows:
        writes.append({"update": {"name": org_path() + "/" + row["path"], "fields": row["fields"]},
                       "currentDocument": {"exists": False}})
    if len(writes) > 500 or len(json.dumps({"writes": writes}).encode("utf-8")) >= 9_000_000:
        raise RuntimeError("Paket je prevelik za jednokratan siguran upis.")
    return writes

def run(fs, pack, apply=False, confirm=input):
    rows = pack["rows"]
    update_time = verify_empty(fs, pack)
    counts = collections.Counter(row["path"].split("/")[-2] for row in rows)
    print("\nPLAN UNOSA: " + ORG_NAME + " (" + ORG_ID + ")")
    for col, n in sorted(counts.items()):
        print(f"  {col}: {n}")
    print(f"UKUPNO NOVIH DOKUMENATA: {len(rows)}")
    if not apply:
        print("\nPROVJERA USPJEŠNA – nijedan dokument nije upisan.")
        print("Za stvarni upis upotrijebi --apply tek nakon pregleda.")
        return
    print("\nUPOZORENJE: ovo je stvarni upis u online demo društvo.")
    print("Ne unositi podatke u demo društvo dok uvoz traje.")
    if confirm("Za potvrdu upiši DOPUNI DVD DEMO TEST: ").strip() != "DOPUNI DVD DEMO TEST":
        print("Otkazano. Ništa nije upisano.")
        return
    if verify_empty(fs, pack, verbose=False) != update_time:
        raise RuntimeError("Društvo je promijenjeno nakon provjere. Ništa nije upisano.")
    writes = make_writes(rows, update_time)
    # Jedan atomski commit: preduvjeti štite korijenski dokument i svaki novi zapis.
    # Nikada se automatski ne ponavlja nejasan ili prekinut zahtjev za upis.
    try:
        result = fs.request(root_path() + ":commit", {"writes": writes})
    except Exception as e:
        print("UPIS nije potvrđen. NE PONAVLJAJ naredbu. Provjeri stanje u aplikaciji.", file=sys.stderr)
        raise
    if len(result.get("writeResults", [])) != len(writes):
        raise RuntimeError("Upis nije potvrđen; zaustavljeno bez ponavljanja.")
    print("\nUSPJEŠNO: uneseno", len(rows), "demo dokumenata.")
    print("Osvježi FireTrack i otvori DVD Demo Test.")

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--apply", action="store_true", help="Stvarni upis, uz dodatnu ručnu potvrdu")
    args = parser.parse_args()
    project = subprocess.check_output(["gcloud", "config", "get-value", "project"], text=True).strip()
    if project != PROJECT:
        raise RuntimeError("Aktivni gcloud projekt nije " + PROJECT + ". Prekid bez upisa.")
    token = subprocess.check_output(["gcloud", "auth", "print-access-token"], text=True).strip()
    if not token:
        raise RuntimeError("Nema autoriziranog Cloud Shell pristupa.")
    run(Firestore(token), decode_seed(), args.apply)

if __name__ == "__main__":
    try:
        main()
    except urllib.error.HTTPError as e:
        print("Zaustavljeno: Firestore HTTP", e.code, e.reason, file=sys.stderr)
        sys.exit(1)
    except Exception as e:
        print("Zaustavljeno:", str(e), file=sys.stderr)
        sys.exit(1)
