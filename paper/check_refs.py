"""Checks every reference with a DOI against Crossref/DataCite: first authors, year, volume and title.

    python -X utf8 -m paper.check_refs
"""
import html
import json
import re
import time
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor

from paper.build import REFS


def plain(s):
    s = re.sub("[\u2010-\u2015]", "-", s)
    s = unicodedata.normalize("NFKD", html.unescape(re.sub(r"<[^>]+>", " ", s))).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", " ", s).strip()


def get(url):
    for k in range(4):   # Crossref answers 429 when asked too quickly: that is not a missing DOI
        try:
            return fetch(url)
        except urllib.error.HTTPError as e:
            if e.code == 404 or k == 3:
                raise
            time.sleep(2 * (k + 1))


def fetch(url):
    return json.load(urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "reference-check"}), timeout=40))


def check(ref):
    out, bad = [], 0
    print = lambda *a: out.append(" ".join(map(str, a)))
    for ref in [ref]:
        m = re.search(r"https://doi\.org/(\S+)", ref)
        if not m:
            print("SIN DOI ", html.unescape(ref)[:90])
            continue
        doi = html.unescape(m.group(1))
        try:
            w = get("https://api.crossref.org/works/" + urllib.parse.quote(doi, safe=""))["message"]
            authors = [(a.get("family", ""), a.get("given", "")) for a in w.get("author", [])]
            title, year, vol = w["title"][0], w["issued"]["date-parts"][0][0], w.get("volume")
        except Exception:
            try:
                w = get("https://api.datacite.org/dois/" + urllib.parse.quote(doi, safe=""))["data"]["attributes"]
                authors = [(a.get("familyName") or a["name"], a.get("givenName") or "") for a in w["creators"]]
                title, year, vol = w["titles"][0]["title"], w["publicationYear"], None
            except Exception as e:
                print("NO HALLADA", doi, e); bad += 1
                continue
        text, problems = plain(ref), []
        head = ref.split("(")[0]
        listed = [x.strip() for x in re.findall(r"([^,.…]+?), (?:[A-ZÁÉÍÓÚÑ]\.|[A-Z]\.-)", head)]
        for fam, giv in authors[:len(listed)] if "…" not in head else authors[:6]:
            if plain(fam) not in text:
                problems.append(f"falta autor {fam}")
            elif giv and not re.search(plain(fam).replace(" ", r"\s+") + r"\s+(?:de los m|" + plain(giv)[0] + r")\b", text):
                problems.append(f"inicial de {fam}: {giv}")
        if "…" not in head and authors and len(authors) != len(listed):
            problems.append(f"{len(authors)} autores en Crossref, {len(listed)} en la lista")
        words = [x for x in plain(title).split() if len(x) > 3]
        if words and sum(x in text for x in words) / len(words) < 0.85:
            problems.append(f"título: {title}")
        if not any(str(year + k) in ref for k in (-1, 0, 1)):   # online first or issue year
            problems.append(f"año Crossref {year}")
        if vol and f"{vol}" not in ref:
            problems.append(f"volumen {vol}")
        bad += bool(problems)
        print("REVISAR " if problems else "ok      ", doi, "|", "; ".join(problems))
        if problems:
            print("          Crossref:", "; ".join(f"{f}, {g}" for f, g in authors[:14]), "|", title)
    return out, bad


def main():
    with ThreadPoolExecutor(3) as ex:
        res = list(ex.map(check, REFS))
    for lines, _ in res:
        print("\n".join(lines))
    print("con observaciones:", sum(b for _, b in res))


if __name__ == "__main__":
    main()
