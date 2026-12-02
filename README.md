# MarineElect — ship electrical systems

Electrical load analysis, generator planning, cable checks, fault level and a single-line diagram for a fleet of ships, with alarms, maintenance / surveys and a daily log — in the browser.

Live: https://marineelect.sujikumar.com

## Pages

| Page | What it does |
|---|---|
| Fleet overview (`/`) | Vessel cards (type silhouette, installed sets, peak demand, findings); active vessel: demand vs generating capacity per condition, findings with links, next maintenance, latest alarms |
| Vessel & switchboards (`/particulars/`) | Particulars (IMO check digit verified), frequency, earthing, condition names; board tree: main / emergency / section boards, MCCs, DBs, lighting panels; cable feeders, bus-ties, transformers |
| Single-line diagram (`/sld/`) | Drawn from the data: sets, busbars, breakers, transformers, drives and consumers; running state per condition; cable-check colouring; details panel |
| Load analysis (`/loads/`) | Consumers with units running × load factor per condition; continuous / intermittent with diversity; kW, kVAr, kVA, pf; demand per board; CSV |
| Generators (`/generators/`) | Sets on line per condition (target loading, minimum sets), reserve, N−1 (SOLAS II-1/41), motor-start voltage dip, emergency generator |
| Cables (`/cables/`) | IEC 60092-352 rating with derating, design current, voltage drop (cable and from MSB, 6 % limit), short-circuit withstand, insulation records; size suggestion; CSV |
| Fault level (`/fault-level/`) | I″k and ip per board (sets + motors, through cables and transformers) against Icu / Icm |
| Alarms & faults (`/faults/`) | Log with acknowledge / resolve, mean time to resolve, repeat equipment |
| Maintenance & surveys (`/maintenance/`) | Statutory, class, survey, PMS, maker items; 12-month due chart; done-today |
| Daily log & trends (`/log/`) | Daily load, sets, loading, pf, Hz, V; trends; logged vs calculated demand per condition |
| Calculators (`/tools/`) | Motor current, cable size and voltage drop, start dip, transformer, generator, IR to 40 °C |
| Data & backup (`/data/`) | Workflow diagram, add vessel (empty or copy of a demo ship), JSON export / import, v1 import, demo reset |
| Guide & method (`/guide/`) | How to use it, every formula, references |

## Method (summary)

- Load: P_in = P/η; per condition n × k × P_in; total = continuous + diversity × intermittent; Q from pf; transformer losses 1.5 %.
- Generators: largest available sets first until kW and kVA ≤ target (default 85 %) and the condition's minimum sets; N−1 = available main capacity − largest set (binding from 500 GT).
- Start dip: ΔU ≈ x′d·S_start / (S_sets + x′d·S_start), limit 15 %.
- Cables (copper, 0.6/1 kV): I0 at 90 °C / 45 °C (IEC 60092-352) × class × cores (0.85 / 0.70) × ambient (IEC table) × 0.85 bunched × runs; ΔU = √3·I·L·(R cos φ + X sin φ); I·√t ≤ 143·S; HV cables need the maker's rating.
- Fault level: In/x″d per set, 4 × In for running motors, through cable R + jX or transformer uk; ip = κ√2·I″k.

## Data

One JSON document in `localStorage` (`marineelect-v2`). The demo fleet — bulk carrier, MR tanker, container feeder, diesel-electric PSV (690 V), RoPax (6.6 kV), harbour tug (400 V 50 Hz), plus the two v1 demo vessels as v1 stored them — is generated relative to today and refreshed weekly until edited. Vessels and IMO numbers are fictitious.

Data from MarineElect v1 (`marineelect-v1`) is converted on first visit (boards, loads, generators, cables, faults, maintenance, trends) and left in place; a v1 vessel replaces the demo vessel with the same IMO number. Old `/fleet` and `/vessel/<imo>/…` URLs redirect.

## Development

```
npm install
npm run dev        # local server
npm test           # engine tests
npm run build      # astro check + build + CSP headers and sitemap
```

Static Astro site on Cloudflare Pages: build command `npm run build`, output directory `dist`, environment variable `NODE_VERSION=22`.

Built by [Suji Kumar C](https://sujikumar.com).
