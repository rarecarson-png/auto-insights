# StudyPilot 3.0
Carson Davis · Kean University · Project 2

[Live Vercel app](https://studypilot-carson.vercel.app/) · [GitHub submission source](https://github.com/rarecarson-png/auto-insights/tree/studypilot-3-submission)

## Run
Use Node 22 or later with npm. Extract the submitted ZIP and enter its StudyPilot directory, or restore the included Git bundle as shown below. When using the ZIP skip the clone step.

    git clone StudyPilot.bundle StudyPilot
    cd StudyPilot
    npm ci
    npm test
    npm start

Open http://localhost:3000. The backend uses built-in Node HTTP APIs and has no third-party runtime dependencies. The browser uses JavaScript modules. Vercel serves public and the dependency-free serverless handler in api/plan.js. Import the source directory as the project root with the Other preset, no build command. The live deployment was uploaded directly and does not automatically track Git pushes. No paid API, secrets or database required.

## Demonstrate
1. In a fresh browser open the example week. Load example replaces the current week, so use Backup first if needed.
2. Open Agent review. Expand Reviewer → Planner, then Planner → Deadline. Read the actual checkConstraints and selectSpecialist inputs and outputs. Compare First pass with R1 using What changed and View selected week.
3. The first plan leaves quiz review short by 50 minutes. The revision moves the lab and schedules the quiz. Names are replaced by task numbers before transmission. The sample dates start tomorrow.
4. Set revision limit 0 under Availability to disable the loop. Restore 3. Set a day cap to 0 for a day off. Block free time across several days. Try moving a session into the blocked time. A failed edit is rejected.
5. Simulate API outage runs the browser fallback after the page is loaded. Replan to reach the backend again. Export trace saves anonymous task IDs, times, outputs and decisions. Times can still be personal.
6. Approve a complete week to export calendar alarms or a static daily lock-screen image. Alerts require calendar import and permissions. No automatic sync or push service. Wallpaper shows the first ten entries and counts any remaining entries. Calendar uses local wall times. Reimport after changes and remove stale events. Progress and settings persist in browser storage. Backup files include personal labels. Replanning discards manual moves.

## Inspect
POST /api/plan with JSON containing input (see public/demo.json), plus optional manual session list. Day 0 is the start date. Due and now use minutes from the start of the week. Other times are minutes from midnight. GET /api/plan returns a small two-task example. Browser scheduling also runs a local precheck. The server returns the plan used for rendering when available.

public/engine.mjs implements the scheduling agents and audit. A logistic classifier chooses between deadline and recovery search when work remains. Deterministic search, validation and coaching use explicit rules. No LLM. Run node train.mjs then npm test in separate processes to reproduce the weights and benchmark. The original midterm planner is preserved byte-for-byte in midterm.mjs. The comparison uses 30 generated schedules, including ten deliberately fragmented stress cases. See evidence/results.json, evidence/browser.txt, evidence/vercel.json and evidence/training.txt. These are synthetic results, not student grades or field evidence.

The scientific paper follows the CHAINS model linked in its references. Compile from paper/ with tectonic StudyPilot.tex. ChatGPT/Codex assisted with design, code, evaluation, deployment and materials. See the paper for limitations and contributions.
