# Solar Buddy

Physics-integrated solar power forecasting for India.

**Open the dashboard: https://arsh-a-shaikh.github.io/mini-project/**

It opens directly in any browser, on a computer or a phone. Sign in with a demo account:

| Login | Username | Password | Opens |
|---|---|---|---|
| Admin | `admin` | `solar-admin` | Every tab |
| User | `user` | `solar-user` | Plant energy and Forecast results, view only |

The same dashboard is also on claude.ai, for viewers signed in to claude.ai: https://claude.ai/artifact/R1QkKqe3VPEHiFGgx5ZRsU

### Install it as an app

The dashboard is an installable web app. Installed, it opens in its own window with its own icon, and it works with
no internet connection.

| Device | How to install |
|---|---|
| Android phone (Chrome) | Open the link and tap **Install app** on the page, or open the ⋮ menu and choose **Install app** or **Add to Home screen**. |
| iPhone or iPad (Safari) | Open the link, tap the **Share** button, then **Add to Home Screen**. |
| Windows, Mac or Linux (Chrome or Edge) | Open the link and click **Install app** on the page, or the install icon at the right of the address bar. |

The first visit saves the whole dashboard on the device (about 12 MB), so later it opens offline. When the
dashboard is updated, the installed app picks up the new version the next time it is opened online. If someone has it
open when an update is published, a notice at the bottom of the screen offers **Reload** (or **Later**); it appears
when they come back to the app, when their connection returns, or within 15 minutes.

---

### Share the admin's settings with every device

The settings are kept in `data/shared-settings.json` in this repository. Every device reads that file when the app
opens, when it comes back on screen and every minute while it is open, so users always see the admin's settings.
To let an admin device write the file, set up sharing once on that device:

1. On GitHub, open **Settings → Developer settings → Personal access tokens → Fine-grained tokens** and choose
   **Generate new token**.
2. Under **Repository access**, choose **Only select repositories** and pick **mini-project**.
3. Under **Permissions → Repository permissions**, set **Contents** to **Read and write**, then generate the token.
4. In the app, sign in as admin, choose **Share settings**, paste the token and choose **Save and share now**.

The token stays in that browser only. From then on, a few seconds after the admin changes a setting, the app saves it
to this repository, GitHub Pages republishes the site, and other devices show the change within about two minutes.
On an admin device without a token, changes stay on that device. Every change is a commit to this repository, so
the history shows what was changed and when.

---

## Problem statement

A solar plant's output can rise or fall by megawatts within minutes as clouds pass. Grid operators and plant owners
need short-term forecasts, here 15 minutes ahead, to schedule reserves, batteries and power trading. Data-driven
forecasting models can be accurate, but they can also predict things that cannot happen: power at night, negative
power, or more power than the plant or a clear sky allows.

This project asks two questions about Indian solar plants:

1. Can a forecasting model with the laws of physics built in, as fixed output layers, guarantee that it never
   predicts physically impossible power?
2. Can it do that while also being more accurate than strong data-driven models given exactly the same data?

## Summary

**Data: IndiaPV-15.** A known-location dataset at 15-minute resolution for three hypothetical 50 MWp / 40 MW-AC
fixed-tilt solar plants at Bhadla (Rajasthan), Pavagada (Karnataka) and Rewa (Madhya Pradesh), January 2025 to
November 2026.
- **Irradiance is real:** satellite data (EUMETSAT, Meteosat) via Open-Meteo.
- **Weather is reanalysis:** hourly ERA5 data.
- **Plant power is simulated:** pvlib turns the irradiance into plant power, including dust on the panels, dew and
  mist, heat and inverter clipping. It is not metered.

**Model: a physics hybrid.** A neural network (55 inputs, hidden layers of 64 and 32 units, an ensemble of 10) and a
LightGBM tree model each predict the 15-minute change in the clear-sky index. Their average then passes through fixed
physics layers: zero at night, never below zero, never above 40 MW or 1.2 times the clear-sky power.
- **Inputs:** the plant's recent power, the sun's position, and 16 satellite pixels up to 30 km around each plant,
  used 15 minutes late as real satellite images arrive.
- **Training:** both learners are trained on all three plants together.

**Evaluation.**
- **Test design:** 11 monthly rolling-origin tests (January to November 2026, 977 test site-days). Each month is
  forecast by models trained only on earlier days.
- **Baselines:** 17 other models, from smart persistence to random forest, LightGBM, LSTM and TCN, all given the same
  inputs. The strongest are also trained on all three plants.
- **Significance:** day-block bootstrap intervals and Diebold-Mariano tests with Holm correction.
- **Design choice:** the design was chosen on 2025 data only.

**Results (January to November 2026, daytime, all three plants)**

| Model | Error (RMSE) | Skill vs smart persistence | Impossible forecasts |
|---|---|---|---|
| **Physics hybrid (ours)** | **2,216 kW** | **+12.2%** | **0** |
| LightGBM-k + physics, all plants | 2,236 kW | +11.4% | 0 |
| LightGBM, all plants | 2,245 kW | +11.0% | 1,116 |
| Random forest, all plants | 2,266 kW | +10.2% | 1 |
| Original physics network (version 1) | 2,372 kW | +6.0% | 0 |
| Smart persistence | 2,523 kW | 0.0% | 0 |

- **Accuracy:** the physics hybrid is the most accurate of 18 models. Across the three plants its lead is
  statistically significant against every other model.
- **Physics guarantee:** it made no physically impossible forecasts.
- **Margin:** the lead over the best baseline is small, about 1%, and at a single plant it is not always significant.
  Most of the gain over the original design comes from the satellite pixels. The rest comes from combining a neural
  network and a tree model inside the physics layers.
- **Published models:** among 15 published intra-hour results that use no sky camera, ours ranks second by forecast
  skill. Sky-camera models score higher, as they see clouds minutes before they arrive.
- **Energy:** over the whole period the three plants produced 475,929 MWh, 65.5% of their clean-sky potential. Clouds
  took 13.6%, heat 7.0%, and dust and dew on the panels 0.9%.

## Dashboard features

**Sign-in**
- Admin and user logins. The admin sees every tab and sets the period, base load, auxiliaries, local load and the
  day shown. The user view is view only: Plant energy and Forecast results, where the user can switch between the
  plants and sees the settings the admin chose on that device.
- "Keep me signed in on this device" (on by default) remembers the login for 30 days, until sign-out, or until that
  login's username or password is changed.
- **Share settings** (admin): the admin's period, consumption settings and day are shared with every phone and
  computer using the app (see below). The plant each person views stays their own choice.
- "Change username or password", saved in the browser with the password hashed.
- A Show/Hide button on every password box, at sign-in and when changing the password.
- A reset to the default accounts on the sign-in screen.
- This is a demo sign-in: it chooses which tabs show, and does not protect the data, which is public in this
  repository.

**Tabs**
- **Plant energy:**
  - Electricity produced, consumed and remaining.
  - Output at night.
  - A waterfall of every loss: clouds, haze, dust and dew on the panels, heat, wiring, inverter and clipping.
  - Production and consumption by month or day, with the consumption settings you choose.
  - A day explorer showing forecasts before and after the physics laws, how often each law acts, and dust building
    up between rain and washing.
- **Model accuracy:**
  - Our model against any other on 11 measures (RMSE, MAE, skill, R², bias, share within ±5% or ±10% of capacity,
    cloud-drop F1).
  - A ranked chart of every model.
  - Month by month, and plant by plant.
- **Published models:**
  - Our forecast skill next to 29 results from 6 published papers.
  - Filters by baseline, model inputs and horizon, with sources.
- **Forecast results:**
  - Skill of every model and a full scoreboard.
  - The new-plant test: each plant forecast by the model trained on the other two plants only.
  - How often each physics law acts.
- **Significance:**
  - 95% intervals and tests for every comparison.
  - How many test days are needed to tell close models apart.
- **Data and seasons:**
  - Accuracy by training length and by month.
  - Forecasts on sample clear, variable and monsoon days.
- **Dataset:**
  - How IndiaPV-15 was built.
  - Daily energy at each plant, and site and quality-control details.
- **Kaggle results:** the project's original results on the Kaggle Solar Power Generation Data.
- **Research notes:** related work, stronger baselines, evaluation for small datasets, and Indian solar data
  sources.

**Throughout**
- A plant selector and hover tooltips on every chart.
- A clean black-and-white design with a landing page and a split-screen sign-in.
- Light and dark themes, phone-friendly layout.
- A print layout that puts each tab on its own pages.
- Installable as an app on phones and computers, and usable offline.
- A "new version available" notice with a Reload button when an update is published while the app is open.

## This repository

The dashboard is a static website: `index.html`, the `assets/` folder (code, styles and app icons) and the `data/`
folder (the results it shows). `manifest.webmanifest` makes it installable, and `sw.js` keeps a copy of every file
for offline use. GitHub Pages serves it from the `main` branch. To run it on your own computer, download the
repository and open `index.html`; no internet connection or server is needed.

## Credits

- **Charts:** drawn with d3 (ISC licence, see `assets/d3-LICENSE.txt`).
- **Font:** Sofia Sans (SIL Open Font License, see `assets/site/fonts/OFL.txt`).
- **Irradiance and weather data:** from Open-Meteo (CC BY 4.0), with satellite data from EUMETSAT and reanalysis from
  Copernicus ERA5.
- **Plant power:** simulated with pvlib.
