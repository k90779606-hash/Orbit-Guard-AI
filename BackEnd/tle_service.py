import requests


class CelesTrakService:
    def __init__(self, base_url):
        self.base_url = base_url.rstrip("/")

    def build_group_url(self, group="active"):
        if self.base_url.endswith("gp.php"):
            return f"{self.base_url}?GROUP={group}&FORMAT=tle"
        return f"{self.base_url}.php?GROUP={group}&FORMAT=tle"

    def fetch_group(self, group="active"):
        safe_group = (group or "active").strip().lower()
        url = self.build_group_url(safe_group)
        response = requests.get(
            url,
            timeout=25,
            headers={"User-Agent": "OrbitGuard-AI/1.0 (+https://celestrak.org)"},
        )
        response.raise_for_status()
        text = response.text or ""
        if "No GP data found" in text or not text.strip():
            raise ValueError(f"CelesTrak returned no GP data for group '{safe_group}'.")
        records = self.parse_three_line_elements(text, force_debris=("debris" in safe_group))
        if not records:
            raise ValueError(f"Failed to parse any valid TLE records from CelesTrak group '{safe_group}'.")
        return records

    def parse_three_line_elements(self, text, force_debris=False):
        lines = [line.strip() for line in text.splitlines() if line.strip()]
        records = []
        i = 0
        while i < len(lines) - 2:
            name = lines[i]
            line1 = lines[i + 1]
            line2 = lines[i + 2]
            if not line1.startswith("1 ") or not line2.startswith("2 "):
                i += 1
                continue
            try:
                norad = line1[2:7].strip()
                inclination = float(line2[8:16].strip())
                raan = float(line2[17:25].strip())
                eccentricity = int(line2[26:33].strip()) / 1e7
                arg_perigee = float(line2[34:42].strip())
                mean_anomaly = float(line2[43:51].strip())
                mean_motion = float(line2[52:63].strip())
                revolution = int(line1[63:68].strip())
                period = 1440.0 / mean_motion if mean_motion > 0 else 0.0
                upper_name = name.upper()
                debris_keywords = (" DEB", "R/B", "DEBRIS", "FRAG", "SHROUD", "FAIRING", "STAGE", "ADAPTER", "OBJECT ")
                is_debris = force_debris or any(k in upper_name for k in debris_keywords) or upper_name.endswith("DEB")
                object_type = "DEBRIS" if is_debris else "SATELLITE"
                records.append({
                    "name": name,
                    "norad_id": norad,
                    "object_type": object_type,
                    "line1": line1,
                    "line2": line2,
                    "inclination": inclination,
                    "raan": raan,
                    "eccentricity": eccentricity,
                    "arg_perigee": arg_perigee,
                    "mean_anomaly": mean_anomaly,
                    "mean_motion": mean_motion,
                    "period": period,
                    "revolution": revolution,
                })
            except (ValueError, IndexError):
                pass
            i += 3
        return records
