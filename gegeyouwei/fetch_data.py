#!/usr/bin/env python3
"""格格有位資料抓取：政府開放資料 -> data.json（GitHub Actions 定時執行）。
前端同源讀 data.json，避開政府 API 無 CORS 標頭的問題。
任一來源失敗時保留舊 data.json 中該縣市資料，不讓整站掛掉。
"""
import csv, http.cookiejar, io, json, math, os, re, sys, time
import urllib.request
import xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone, timedelta

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "data-meta.json")
CHUNKS = 6
UA = {"User-Agent": "Mozilla/5.0 (compatible; GeGeYouWei/1.0; +https://lin122491.github.io/gegeyouwei/)"}
TZ = timezone(timedelta(hours=8))

def fetch(url, timeout=60, opener=None, headers=None):
    req = urllib.request.Request(url, headers={**UA, **(headers or {})})
    if opener is not None:
        with opener.open(req, timeout=timeout) as r:
            return r.read()
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read()

def strip_fare(s):
    # 各縣市分隔符不同：台北/新北用；或, 桃園用，(例:小型車-臨停:100/時，機車-臨停:50/時)
    # 只切；會讓整串因含機車被刪光，費率變空 -> 前端顯示依現場公告
    parts = [x.strip() for x in re.split(r"[；;，,]", str(s or "")) if x.strip()]
    kept = [x for x in parts if not re.search(r"機車|重機", x)]
    out = "；".join(kept)
    out = re.sub(r"(?<!元)(\d+)\s*/\s*時", r"\1元/小時", out)
    out = re.sub(r"(?<!元)(\d+)\s*/\s*月", r"\1元/月", out)
    return out

def moto_only(s):
    s = str(s or "")
    return "機車" in s and not re.search(r"小車|小型車|汽車", s)

# cell: [lat,lng,status(2空位可停/1已停車/0未知),hand,road,no,fare,hours,upd,city]
# lot:  [lat,lng,name,avail,total,fare,addr,city]

def taipei_cells():
    cj = http.cookiejar.CookieJar()
    op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(cj))
    html = fetch("https://itaipeiparking.pma.gov.taipei/", opener=op).decode("utf-8", "ignore")
    tok = re.search(r'__RequestVerificationToken[^>]*value="([^"]+)"', html).group(1)
    pts = []
    lat = 24.985
    while lat <= 25.165:
        lng = 121.455
        while lng <= 121.625:
            pts.append((round(lng, 4), round(lat, 4)))
            lng += 0.014
        lat += 0.0126
    def get(p):
        lng, lat = p
        try:
            raw = fetch(f"https://itaipeiparking.pma.gov.taipei/w1/GetParks/{lng}/{lat}/car/5",
                        opener=op, headers={"X-CSRF-TOKEN": tok, "Referer": "https://itaipeiparking.pma.gov.taipei/"})
            return json.loads(raw)
        except Exception as e:
            print("taipei grid fail", p, e, file=sys.stderr); return []
    seen, cells = set(), []
    with ThreadPoolExecutor(8) as ex:
        for rows in ex.map(get, pts):
            for p in rows:
                if not isinstance(p.get("lat"), (int, float)) or moto_only(p.get("payex")):
                    continue
                name = p.get("parkName") or ""
                if re.search(r"[（(]機車[）)]", name) and "小車一般" not in (p.get("payex") or ""):
                    continue
                key = (name, p.get("parkId"), round(p["lat"], 6), round(p["lon"], 6))
                if key in seen: continue
                seen.add(key)
                st = 2 if p.get("remark") == "目前空格" else 1 if p.get("remark") == "目前有車停放" else 0
                hand = 1 if ("小車身障" in (p.get("payex") or "") and "小車一般" not in (p.get("payex") or "")) else 0
                cells.append([round(p["lat"], 6), round(p["lon"], 6), st, hand,
                              re.sub(r"[（(]含機車[）)]|含機車", "", name), str(p.get("parkId") or ""),
                              strip_fare(p.get("payex")), p.get("servicetime") or "",
                              p.get("deviceUpdateTime") or "", "臺北市"])
    if not cells: raise RuntimeError("taipei cells empty")
    return cells

def twd97(x, y):
    if not x or not y: return None
    a, f, k0 = 6378137, 1/298.257222101, 0.9999
    e = math.sqrt(2*f - f*f); e2 = e*e; ep2 = e2/(1-e2)
    M = y/k0; mu = M/(a*(1 - e2/4 - 3*e2**2/64 - 5*e2**3/256))
    e1 = (1 - math.sqrt(1-e2))/(1 + math.sqrt(1-e2))
    fp = (mu + (3*e1/2 - 27*e1**3/32)*math.sin(2*mu) + (21*e1**2/16 - 55*e1**4/32)*math.sin(4*mu)
          + (151*e1**3/96)*math.sin(6*mu))
    s, c, t = math.sin(fp), math.cos(fp), math.tan(fp)
    C, T = ep2*c*c, t*t
    N = a/math.sqrt(1-e2*s*s); R = a*(1-e2)/(1-e2*s*s)**1.5; D = (x-250000)/(N*k0)
    lat = fp - (N*t/R)*(D*D/2 - (5+3*T+10*C-4*C*C-9*ep2)*D**4/24)
    lng = ((D - (1+2*T+C)*D**3/6)/c)*(180/math.pi) + 121
    return lat*180/math.pi, lng

def taipei_lots():
    desc = json.loads(fetch("https://tcgbusfs.blob.core.windows.net/blobtcmsv/TCMSV_alldesc.json"))["data"]["park"]
    avail = {p["id"]: p.get("availablecar") for p in
             json.loads(fetch("https://tcgbusfs.blob.core.windows.net/blobtcmsv/TCMSV_allavailable.json"))["data"]["park"]}
    lots = []
    for p in desc:
        total = p.get("totalcar") or 0
        if not total or moto_only(p.get("payex")): continue
        try: pos = twd97(float(p["tw97x"]), float(p["tw97y"]))
        except Exception: continue
        if not pos: continue
        av = avail.get(p["id"])
        lots.append([round(pos[0], 6), round(pos[1], 6), p.get("name") or "",
                     av if isinstance(av, int) and av >= 0 else None, total,
                     strip_fare(p.get("payex")), p.get("address") or "", "臺北市"])
    if not lots: raise RuntimeError("taipei lots empty")
    return lots

def ntpc_csv(ds):
    raw = fetch(f"https://data.ntpc.gov.tw/api/datasets/{ds}/csv/file")
    text = raw.decode("utf-8-sig", "ignore")
    if text.lstrip().startswith("<"): raise RuntimeError("ntpc rejected: " + ds)
    return list(csv.DictReader(io.StringIO(text)))

def ntpc_cells():
    cells = []
    for r in ntpc_csv("54A507C4-C038-41B5-BF60-BBECB9D052C6"):
        if not (r.get("name") or "").startswith("汽車"): continue
        try: lat, lng = float(r["latitude"]), float(r["longitude"])
        except Exception: continue
        st = 2 if r.get("parkingstatus") == "2" else 1 if r.get("parkingstatus") == "1" else 0
        cells.append([round(lat, 6), round(lng, 6), st,
                      1 if "身心障礙" in (r.get("name") or "") else 0,
                      r.get("roadname") or "", r.get("cellid") or "",
                      " ".join(x for x in [r.get("pay"), r.get("paycash")] if x),
                      ((r.get("day") or "") + " " + (r.get("hour") or "")).strip(), "", "新北市"])
    if not cells: raise RuntimeError("ntpc cells empty")
    return cells

def ntpc_json(ds):
    # csv/file 對部分資料集被 WAF 擋，改用進階查詢 JSON
    return json.loads(fetch(f"https://data.ntpc.gov.tw/api/datasets/{ds}/json?page=0&size=3000"))

def ntpc_lots():
    info = ntpc_json("B1464EF0-9C7C-4A6F-ABF7-6BDF32847E68")
    av = {r["ID"]: r.get("AVAILABLECAR") for r in ntpc_json("E09B35A5-A738-48CC-B0F5-570B67AD9C78")}
    lots = []
    for r in info:
        try: total = int(float(r.get("TOTALCAR") or 0))
        except Exception: continue
        if total <= 0 or "機車" in (r.get("NAME") or "") or moto_only(r.get("PAYEX")): continue
        try: pos = twd97(float(r["TW97X"]), float(r["TW97Y"]))
        except Exception: continue
        if not pos: continue
        a = av.get(r["ID"])
        lots.append([round(pos[0], 6), round(pos[1], 6), r.get("NAME") or "",
                     int(a) if a not in (None, "") and int(a) >= 0 else None, total,
                     strip_fare(r.get("PAYEX")), r.get("ADDRESS") or "", "新北市"])
    if not lots: raise RuntimeError("ntpc lots empty")
    return lots

def taoyuan():
    xml = fetch("https://opendata.tycg.gov.tw/api/dataset/f4cc0b12-86ac-40f9-8745-885bddc18f79/resource/0daad6e6-0632-44f5-bd25-5e1de1e9146f/download")
    root = ET.fromstring(xml.decode("utf-8-sig", "ignore"))
    lots = []
    for n in root.iter("parkingLot"):
        g = lambda t: (n.findtext(t) or "").strip()
        name = g("parkName")
        if not name or "機車" in name or moto_only(g("payGuide")): continue
        try: lat, lng = float(g("wgsX")), float(g("wgsY"))
        except Exception: continue
        def num(t):
            try: return int(float(g(t)))
            except Exception: return None
        lots.append([round(lat, 6), round(lng, 6), name, num("surplusSpace"), num("totalSpace"),
                     strip_fare(g("payGuide")), g("address"), "桃園市"])
    xml2 = fetch("https://opendata.tycg.gov.tw/api/dataset/ffd3180e-75b0-419d-b680-2286bade7958/resource/99a8b764-8407-4c00-9e6c-57dc8452ecce/download")
    root2 = ET.fromstring(xml2.decode("utf-8-sig", "ignore"))
    segs = []
    for n in root2.iter("ParkingSegment"):
        d = (n.findtext("Description") or "").strip()
        f = (n.findtext("FareDescription") or "").strip()
        if "一般小型車格" in f and "機車" not in d:
            segs.append([d, strip_fare(f)])
    if not lots: raise RuntimeError("taoyuan lots empty")
    return lots, segs

def main():
    old = {}
    if os.path.exists(OUT):
        try:
            old = json.load(open(OUT, encoding="utf-8"))
            old["cells"] = []
            for i in range(old.get("chunks", 0)):
                old["cells"].extend(json.load(open(os.path.join(HERE, f"data-{i}.json"), encoding="utf-8")))
        except Exception: old = {}
    old_cells = old.get("cells", []); old_lots = old.get("lots", []); old_segs = old.get("segments", [])
    if "roads" in old:  # decode table format back to plain rows
        R, F, H, C = old["roads"], old["fares"], old["hours"], old["cities"]
        old_cells = [[c[0], c[1], c[2], c[3], R[c[4]], c[5], F[c[6]], H[c[7]], c[8], C[c[9]]] for c in old_cells]
        old_lots = [[l[0], l[1], l[2], l[3], l[4], F[l[5]], l[6], C[l[7]]] for l in old_lots]
    cells, lots, segs, status = [], [], old_segs, {}
    jobs = [("taipei_cells", taipei_cells, "cells", "臺北市"),
            ("ntpc_cells", ntpc_cells, "cells", "新北市"),
            ("taipei_lots", taipei_lots, "lots", "臺北市"),
            ("ntpc_lots", ntpc_lots, "lots", "新北市")]
    def run(job):
        name, fn, kind, city = job
        for attempt in range(2):
            try: return name, kind, city, fn(), None
            except Exception as e:
                print(name, "fail", e, file=sys.stderr)
                if attempt == 0: time.sleep(5)
        return name, kind, city, None, True
    all_jobs = jobs + [("taoyuan", taoyuan, "taoyuan", "桃園市")]
    with ThreadPoolExecutor(5) as ex:
        for name, kind, city, rows, failed in ex.map(run, all_jobs):
            if failed:
                keep = [r for r in (old_cells if kind == "cells" else old_lots) if r[-1] == city]
                status[name] = f"fallback {len(keep)}"; lots.extend(keep) if kind != "cells" else cells.extend(keep)
            elif kind == "taoyuan":
                tl, segs = rows; lots.extend(tl); status[name] = len(tl)
            else:
                status[name] = len(rows)
                (cells if kind == "cells" else lots).extend(rows)
    roads, fares, hours, cities = [], [], [], []
    caches = {}
    def idx(table, v):
        cache = caches.setdefault(id(table), {})
        if v not in cache:
            cache[v] = len(table); table.append(v)
        return cache[v]
    enc_cells = [[round(c[0], 5), round(c[1], 5), c[2], c[3], idx(roads, c[4]), c[5],
                  idx(fares, c[6]), idx(hours, c[7]), c[8], idx(cities, c[9])] for c in cells]
    enc_lots = [[round(l[0], 5), round(l[1], 5), l[2], l[3], l[4],
                 idx(fares, l[5]), l[6], idx(cities, l[7])] for l in lots]
    data = {"updated": datetime.now(TZ).strftime("%Y-%m-%d %H:%M"), "status": status,
            "roads": roads, "fares": fares, "hours": hours, "cities": cities,
            "cells": enc_cells, "lots": enc_lots, "segments": segs}
    # 分塊寫出：單檔太大無法經 API 推送，前端平行抓取後合併
    per = (len(enc_cells) + CHUNKS - 1) // CHUNKS
    for i in range(CHUNKS):
        part = enc_cells[i*per:(i+1)*per]
        with open(os.path.join(HERE, f"data-{i}.json"), "w", encoding="utf-8") as f:
            json.dump(part, f, ensure_ascii=False, separators=(",", ":"))
    meta = {k: data[k] for k in ("updated", "status", "roads", "fares", "hours", "cities", "lots", "segments")}
    meta["chunks"] = CHUNKS
    tmp = OUT + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(meta, f, ensure_ascii=False, separators=(",", ":"))
    os.replace(tmp, OUT)
    print("OK", status, "cells", len(cells), "lots", len(lots), "segs", len(segs))

if __name__ == "__main__":
    main()
