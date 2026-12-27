# <HackUTD 2026>

The Sleeping Bags present: Orbit! We want fluid predictions to keep your finances in orbit. 

## Getting Started

This app is a [Next.js](https://nextjs.org) project. Run the development server:

```bash
npm run dev
```

Set `NVIDIA_API_KEY` in `.env.local` to turn on Nemotron. Without it, the built-in rules pick the forecasts and Pluto is offline.

## New for the SI Challenge (December 2026)

- **Track record:** hides the last six months, forecasts them, and shows the guess next to what happened.
- **Crash test:** stops the paycheck or adds a surprise bill, and shows how many months the cash lasts next to the three-month mark in the Federal Reserve's yearly survey.
- **One-line insight:** says which planet to watch and rings it.
- **Safety:** no reply from the SI is shown unless the safety model could check it. The app says that its data is made up and that chat messages go to NVIDIA.
- **No 3D?** The same planets show up flat.

All the data is made up. Orbit is not financial advice.

Check the math (no key needed):

```bash
npx tsx scripts/check-features.ts
npx tsx scripts/calibration.ts
```
