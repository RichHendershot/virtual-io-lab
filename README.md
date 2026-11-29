# Virtual I/O Lab

A browser-based robotics training simulator for digital I/O, sequence logic, and fault diagnosis.

**[Open live app](https://virtual-io-lab.vercel.app/)** · [User guide](docs/USER_GUIDE.md) · [Code lessons](learning/index.html) · [Verification](VERIFICATION.md)

## Features

- Automatic sequence and manual I/O bench with separate command and feedback signals.
- Guided exercises, fault scenarios, and saved custom scenarios.
- Timing diagrams and CSV exports.
- Light/dark themes, keyboard controls, and local progress storage.

## Get started

Open the live app, dismiss Quick start if shown, then use **Run simulation → Pulse cycle start**. Try the fault scenarios after completing a healthy cycle.

To run offline, download and extract this repository, then open `index.html`. Keep its supporting files together. For a consistent local browser address, run `python3 serve.py` on macOS or `py serve.py` on Windows, then visit **http://127.0.0.1:8794/**.

## Development

Plain HTML, CSS, and JavaScript; no build or dependencies required.

```sh
node tests/test-engine.js
node --test tests/test-tools.cjs
```

Preferences and saved scenarios stay in the current browser; they do not sync between devices. This is a fictional educational model with no controller connection, not a safety or commissioning system.
