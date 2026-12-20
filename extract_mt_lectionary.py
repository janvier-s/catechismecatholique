import json
from pathlib import Path
import re

readings_dir = Path("static/data/calendrier/readings")

matthew_refs = set()

for path in readings_dir.glob("*.json"):
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        for lecture in data.get("lectures", []):
            ref = lecture.get("ref", "")
            intro = lecture.get("intro_lue", "") or ""
            if "Matthieu" in intro or ref.startswith("Mt "):
                # Clean up non-breaking spaces
                ref = ref.replace("\xa0", " ").strip()
                matthew_refs.add(ref)
    except Exception as e:
        print(f"Error parsing {path}: {e}")

# Parse the refs to sort them properly
parsed_refs = []
for r in matthew_refs:
    # Example: Mt 5, 17-37
    # Try to extract chapter and starting verse
    m = re.search(r"Mt\s+(\d+),\s*(\d+)", r)
    if m:
        ch = int(m.group(1))
        vs = int(m.group(2))
        parsed_refs.append((ch, vs, r))
    else:
        m2 = re.search(r"Mt\s+(\d+)", r)
        if m2:
            parsed_refs.append((int(m2.group(1)), 0, r))
        else:
            parsed_refs.append((999, 999, r))

parsed_refs.sort()

print("Matthew Lectionary Pericopes:")
for ch, vs, r in parsed_refs:
    print(r)
