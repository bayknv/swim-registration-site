# ГЛУБИНА | Swim registration site

A static swim-group registration page with a coach dashboard.

**Stack:** HTML, CSS, vanilla JavaScript, and Three.js.

## Run locally

Open `index.html` in a browser, or run `python -m http.server 8000` from this folder and visit `http://localhost:8000`.

Registration data stays in that browser's `localStorage`; it is not shared between devices and there is no server. The coach-dashboard password is intentionally unset in this public source. The deployed instance, if used, has its own configuration; this repository does not include or change it. The static client-side gate is not real security, so do not use this version for real participant data.
