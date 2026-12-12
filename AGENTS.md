# Working on sHoHop

Read the [user guide](docs/demo.md), [shared contract](shared/contract.ts) and [test guide](docs/testing.md) before changing a purchase, transfer or ticket flow. Work only on tasks the repository owner has requested.

- Use strict TypeScript. Keep consent, ownership checks and state changes on the server. Coordinate API contract changes with client changes.
- Keep credentials local. Never log keys, commit environment files or share session data. Use fictional accounts and simulated payments. Track the cost of model calls.
- Keep the three negative controls isolated from normal sessions. Verify the database and payment mode before running them. Preserve the measured revision and the matching evidence.
- Check the working tree and the remote before editing. Preserve existing work. Run the relevant type checks and tests and inspect the staged diff with `git diff --cached --check`.
- Keep private documents, raw logs and personal information out of Git. Avoid force pushes and history rewrites. Obtain explicit owner permission for publication, repository visibility changes and external submissions.
