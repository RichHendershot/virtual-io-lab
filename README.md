# Virtual I/O Lab

**[Open the live simulator](https://virtual-io-lab.vercel.app/)** · [Code guide and mini type-along](https://virtual-io-lab.vercel.app/learning/index.html) · [Verification results](VERIFICATION.md)

A standalone, offline robotics training app for digital inputs, digital outputs, sequence logic, command/feedback relationships and fault diagnosis. Orange #FF5800 and gray #676C71, with light and dark appearances.

## Open the app

Extract the ZIP first. Double-click **index.html** inside the extracted Virtual-IO-Lab folder. Keep the other files beside it. No installation, login, internet connection, Node.js or Python is needed for this method.

For a stable browser address, use the optional local server:

1. Open Terminal on macOS or PowerShell on Windows.
2. Type `cd ` (include the space), drag the extracted folder into the terminal, and press Enter. If your terminal does not support folder dragging, use `cd "full path to Virtual-IO-Lab"`.
3. On macOS run `python3 serve.py`. On Windows run `py serve.py`. This optional method requires Python 3.
4. Open http://127.0.0.1:8794/ . Keep the terminal window open. Control+C stops the server.

A folder path by itself is not a command: `cd` is what changes directories. Do not type the code-block labels bash, sh or powershell.

## Your first cycle

1. Dismiss Quick start. Leave **Automatic sequence**, **Healthy cell** and **Automatic sensor feedback** selected.
2. Click **Run simulation**, then **Pulse cycle start**.
3. Follow the virtual robot and sequence chips. Green input bits show conditions; orange output bits show commands.
4. Pause and read **Why is the cell waiting?** and **Expected condition**. The trace records the changes with simulated timestamps.
5. After completion, click **Load a new part**, then **Pulse cycle start** for another cycle.

## Exact controls

- **Run / Pause** controls the virtual clock. Opening another workspace tab or hiding the browser tab pauses it.
- **Step +100 ms** evaluates one model step while paused. Changing an input while paused takes effect in the logic on the next step.
- **0.5× / 1× / 2× speed** changes wall-clock playback, not the simulated delays.
- **Pulse cycle start** sets DI 01 for 300 simulated milliseconds. A start requires a new rising edge; holding the input ON cannot repeatedly start cycles.
- **Input switches** change field conditions. Sensor feedback inputs are read-only while automatic feedback is ON. Turn it OFF to supply those feedback values yourself.
- **Automatic sensor feedback** generates clamp feedback after 400 ms, gripper feedback after 350 ms, and exit confirmation after 900 ms of conveyor command. These are fictional training delays.
- **Fault scenario** loads a fresh cell with a clamp, gripper, downstream or exit problem. Scenario changes reset the model and trace.
- **Manual I/O bench** allows DO 01–05 to be commanded individually. Status outputs remain read-only. The bench does not run the automatic sequence.
- **Acknowledge fault** requires both cycle permissives and a noncontradictory sensor state. It returns the model to Idle. It does not remove the selected scenario or automatically restart a cycle.
- **Reset cell** resets the current scenario, virtual clock, cycle count and event trace. Exercise completion marks are preserved.
- **Event trace** keeps the last 250 events, newest first. Its filter also applies to the CSV download. Export before resetting if you want to retain a trace.
- **Guided exercises** provide five experiments with actual state checks, correct/incorrect feedback and an explanation. Click Load exercise before starting. Check the result before resetting the cell or acknowledging a fault required by the exercise.
- **Reset exercise marks** clears only the completion marks, with Undo available until reload or another marks reset.
- **Signal reference** searches all 18 fictional signal definitions by address, name or description.

## The sequence

Idle → Find part → Clamp → Approach → Grip → Unclamp → Transfer → Handshake → Release → Convey → Complete → Idle.

The model requests actions with outputs and advances on separate feedback inputs. Motion stages use simplified 800 ms timers. Completion pulses for 600 ms. Part, downstream and exit waits have 4000 ms watchdogs; actuator-confirmation waits have 3000 ms watchdogs.

**Cell enabled** and **Air pressure OK** are ordinary virtual cycle permissives, not safety-rated signals. Contradictory open/closed feedback produces a latched sensor fault. A missing permissive during the cycle clears all command outputs and latches a fault.

## What is saved?

Appearance, onboarding completion, completed exercises and saved custom scenario definitions are stored in browser localStorage. If browser storage is unavailable, the app still runs and progress lasts for the visit. Signal states, faults, cycle counts and traces start fresh on reload. Browser/device/origin changes do not synchronize progress. Direct file access can have browser-dependent storage behavior; the optional local server gives a consistent origin.

## Learning the code

Open **learning/index.html** for the architecture guide and a six-step mini type-along. Each step creates visible behavior immediately; it includes the precise replacement, explanation and working checkpoint. It builds a smaller command/feedback bench to explain the core concepts. It is not a type-along reconstruction of the full simulator.

The main application code is multiline and split by responsibility:

- **index.html**: page structure and inline SVG workcell.
- **styles.css**: responsive theme and component styles.
- **engine.js**: deterministic model, signal definitions, transitions, feedback delays and fault logic. No DOM or network access.
- **app.js**: controls, rendering, clock playback, exercises and preferences.
- **tests/test-engine.js**: model regression tests. If Node.js is installed: `node tests/test-engine.js`. Node is needed only to run these optional tests.
- **serve.py**: optional Python preview server.
- **vercel.json**: minimal static-host configuration.

## GitHub and deployment

Source repository: **RichHendershot/virtual-io-lab** (private). The live simulator is published separately on Vercel at https://virtual-io-lab.vercel.app/ . A private source repository does not restrict access to the published app; JavaScript and other assets served to visitors can be viewed in their browsers.

The existing Vercel project is **virtual-io-lab**, with **main** as its production branch. Its static configuration uses the repository root, the Other/no-framework preset, no install or build command, and `.` as the output directory. It requires no backend, API keys, database, environment variables or dependency installation.

To work locally after cloning:

```sh
git clone https://github.com/RichHendershot/virtual-io-lab.git
cd virtual-io-lab
```

Access to this private repository requires your GitHub account or an authorized collaborator account. Open the cloned folder in your IDE.

The development workflow is:

1. Edit and **save** the code in your IDE. This changes only your local files.
2. Open the local app, run the affected exercises, and run `node tests/test-engine.js` if Node.js is available.
3. Review your diff, **commit** the intended files, and **push** to GitHub.
4. A push to **main** triggers a production deployment through the Vercel Git integration. Check the deployment finishes successfully before sharing a changed feature. A failed deployment does not replace the last successful production version.

GitHub Desktop can handle the commit/push steps if you prefer its interface. A separate branch lets you keep unfinished work off the production branch. No GitHub Actions deployment workflow or saved Vercel token is needed for the native Git integration.

Keep relative paths and folder structure intact. The root index.html loads styles.css, engine.js and app.js from the same folder. The same app also works from another static host.

## Model boundaries

This is an independent educational logic model, not a PLC scan emulator, KUKA controller emulator, safety design, physical robot model or hardware commissioning tool. It makes no network requests or controller connections. DI/DO addresses and actuator delays are illustrative. The robot graphic visualizes sequence state, not measured positions or real kinematics.

## Verification

See VERIFICATION.md for completed checks and verification limits. All 14 model tests and all five browser exercise flows passed. The live Vercel deployment is linked above. VERIFICATION.md distinguishes the original local checks from hosted checks.


## Signal map

| Address | Direction | Signal |
| --- | --- | --- |
| DI 01 | Input | Cycle start (rising-edge request) |
| DI 02 | Input | Part at nest |
| DI 03 | Input | Clamp closed feedback |
| DI 04 | Input | Gripper closed feedback |
| DI 05 | Input | Part at exit |
| DI 06 | Input | Downstream ready |
| DI 07 | Input | Cell enabled (ordinary virtual permissive) |
| DI 08 | Input | Air pressure OK (ordinary virtual permissive) |
| DI 09 | Input | Clamp open feedback |
| DI 10 | Input | Gripper open feedback |
| DO 01 | Output | Close clamp |
| DO 02 | Output | Close gripper |
| DO 03 | Output | Virtual move to pick |
| DO 04 | Output | Virtual move to place |
| DO 05 | Output | Run conveyor |
| DO 06 | Output | Cycle complete |
| DO 07 | Output | Fault active |
| DO 08 | Output | Ready for start |

## Guided exercises

| Exercise | What you practice |
| --- | --- |
| Follow one complete cycle | Trace inputs, sequence states and outputs through a successful delivery. |
| Find the missing confirmation | Diagnose an energized clamp command without closed feedback. |
| Interrupt a running cycle | Observe permissive loss, cleared commands and latched acknowledgment. |
| Recover a waiting handshake | Restore downstream ready before the watchdog expires. |
| Prove a command is not motion | Drive a manual output and provide consistent feedback separately. |

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| An input changes but the sequence does not react | The clock may be paused. Click Run or Step +100 ms. |
| A feedback input cannot be clicked | Turn Automatic sensor feedback OFF to operate that sensor manually. |
| An output cannot be clicked | Select Manual I/O bench; only DO 01–05 are directly controllable. |
| The cell does not start again | Return to Idle, load a new part and send a fresh start edge. |
| Acknowledge is blocked | Restore both permissives and resolve contradictory open/closed sensors. |
| The same fault returns | Acknowledgment does not remove the chosen fault scenario. Select Healthy cell to remove it. |
| My marks are missing on another device | Progress is local to the browser and origin; it is not a cloud account. |
| Terminal says permission denied for the folder | Use `cd` before the folder path; a folder by itself is not an executable command. |

This project is an independent personal learning tool. It is not affiliated with or endorsed by KUKA and does not include KUKA manuals or vendor runtime software.


Theme update: the sun/moon thumb slides right with a 360° clockwise rotation for dark mode, then reverses by 360° while sliding left for light mode. The transition lasts 600 ms. Reduced-motion preferences disable it; the orange circuit-light background remains unchanged.


## Timing diagram

Open **Timing diagram** to compare command outputs (orange) with input/feedback signals (green). Select lanes, choose a 5/10/30/60-second window, or scrub **Inspect simulated time** to read the state and bit values at a point. **Follow latest** returns the cursor to live playback. The view has its own Run/Pause, Step and Start controls; unlike the reference/exercise tabs, opening it keeps an already-running simulation running. Hidden browser tabs still pause it.

Snapshots record simulated time after each model step and UI signal change; several changes can share a timestamp. The trace keeps up to 60 seconds and 1,200 snapshots, not unlimited history or hardware measurements. Reset/scenario load clears it. **Export timing CSV** includes all 18 signal lanes and sequence state for every retained snapshot, regardless of visible lanes. Existing event CSV remains separate.

## Save custom fault scenarios

Under **My fault scenarios**, expand **Create a custom scenario**. Set a name, training notes, base fault profile, mode, automatic feedback, response delays, blocked confirmations and initial input states. Start always begins OFF. **Capture current setup** copies settings/input bits into the form; it does not save the current sequence state, outputs or elapsed time. **Save new scenario** creates a separate local record; select it and click **Load selected** to apply/reset it.

Feedback delays accept 100–10,000 ms in 50 ms increments. Existing watchdogs remain 3 seconds for actuator confirmation and 4 seconds for part/handshake/exit waits, so long delays intentionally create timeouts. Blocked feedback can be combined. Open/closed contradictions and permissive-loss faults still latch normally. Loading a guided exercise clears custom scenario settings before starting its original model.

Libraries hold up to 50 definitions. **Export scenario library** downloads JSON; **Import scenarios** validates a library up to 1 MB and merges new IDs while keeping existing IDs unchanged. Definitions persist locally; signal state, timing history and running simulations do not persist or sync. If storage fails, export the library to keep session-only work. **Delete selected** has Undo until reload or another deletion; deleting a saved definition does not reset the current cell.

`lab-tools.js` adds bounded snapshots and scenario-library validation. The engine exports `normalizeScenario` and preserves the same defaults when no custom scenario is supplied. Checks: `node tests/test-engine.js` (14 existing regressions), and `node --test tests/test-tools.cjs` (7 new scenario/timing tests).
