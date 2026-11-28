# Verification

The user story is: change a virtual input or send a start edge → advance the deterministic model → evaluate conditions and command outputs → simulate optional sensor feedback → render the cell, waiting condition and event trace → grade the exercise from model evidence.

This app has no API, database or hardware connection. Hosting only serves static files.

## Passed

- 14 deterministic model tests: healthy cycle; held-high edge behavior; clamp, gripper, exit and downstream timeouts; handshake recovery; permissive-loss latch/acknowledgment; blocked starts; manual command/feedback separation; contradictory sensors; manual permissive loss; absent-part timeout; invalid tick intervals.
- Main app JavaScript syntax and all four scripted mini type-along checkpoints.
- Python preview server and hosting JSON syntax.
- Unique HTML IDs; all literal application element targets exist; all local application links resolve.
- All six mini type-along lesson edits reproduce their checkpoint files exactly.
- Browser: onboarding, complete healthy cycle, Run/Pause/Step, speed selection and missing-feedback fault with the 3000 ms elapsed time retained for diagnosis.
- Browser: all five guided exercises passed; premature/unloaded result checks returned an explanation instead of awarding completion.
- Browser: blocked acknowledgment before permissive restoration, successful acknowledgment after restoration, and manual input/command operation.
- Browser: all five completion marks survived reload. Reset marks and Undo reset worked. Test marks were cleared afterward.
- Browser: signal reference search DI 03 returned the clamp feedback definition.
- Browser: a STEP-filtered CSV download contained only STEP rows and retained the downstream handshake event.
- Browser: light and dark appearances inspected at the available 831 px viewport; no horizontal page overflow there.
- Browser: final mini type-along bench reached a watchdog fault after three waiting steps, then completed with sensor feedback.

## Verification limits

The preview browser blocked file:// navigation. Direct-file operation is designed to use local classic scripts and relative assets, with no application fetch calls, but double-click launch was not browser-tested here. The included localhost server was used for browser checks.

Viewport override requests did not change the available 831 px viewport, so an actual phone-width rendering was not verified. Responsive CSS is included. Windows execution, external hosting and real devices were not tested. The initial package was not deployed at that stage; hosted verification is recorded below.

Only fictional simulation state was used. No field data, credentials or runtime database is included in the package.


## Hosted verification

The simulator was deployed to https://virtual-io-lab.vercel.app/ on November 20, 2026. The production deployment reached READY. Browser checks loaded the live app, completed a simulated cycle, and opened the hosted code guide. These hosted checks do not extend the original phone-width, Windows or real-device verification coverage.

## GitHub source connection

The private repository RichHendershot/virtual-io-lab was created with the complete simulator, code guide, checkpoints, model tests and README. Its main branch is connected to the existing virtual-io-lab Vercel project. The Vercel GitHub installation is limited to this repository. Changes to the application code were not required for the connection.

This documentation commit also exercises the Git push deployment trigger. Deployment status remains available in the Vercel dashboard and GitHub commit checks.


Theme consistency update (November 28, 2026): only the presentation stylesheet changed. Full 360° rotation and 600 ms slide now match Explorer/Compare. Existing reduced-motion rules and orange background lights are preserved. Virtual I/O model regressions: 14 passed.


# Study backup / timing release verification

- 8 KUKA backup/coverage tests and 7 Virtual I/O scenario/timing tests passed; all 14 existing model regressions also passed (29 checks total).
- KUKA browser: six manuals / 2,425 pages still loaded. Created a fictional note, favorites, visited page, saved question and checked exam answer; downloaded a complete backup. Restored into a separate browser origin, verified KSS preference, undid to an empty prior state, restored again and resumed the checked question.
- KSS 8.7 preference flagged Programming 2 as 8.5 in source results and reader. Manuals were not filtered by default.
- I/O browser: healthy cycle produced a six-lane diagram and 67 snapshots over 6.5 simulated seconds. Downloaded CSV has all 18 signal columns plus time/state. Saved and loaded a fictional blocked-clamp scenario; the original TIMEOUT_CLAMP latched with commands cleared. Exported/imported the definition into a separate browser origin.
- Loaded the healthy guided exercise after a custom fault and passed its result check. Both chart themes had readable labels. No app console errors observed.
- Downloaded JSON/CSV files inspected on disk. Source PDFs and Commissioning Notebook were not edited.
