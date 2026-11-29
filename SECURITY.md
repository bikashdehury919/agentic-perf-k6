# Security policy

## Reporting a vulnerability

Please report security problems **privately** through GitHub:
**Security → Report a vulnerability** on this repository.
Do not open a public issue. You can expect a first reply within 5 working days.

## Scope

- The GitHub Actions workflows in `.github/workflows/`
- The scripts in `scripts/` and the k6 tests in `perf/`
- The AI agent configuration: `CLAUDE.md` and `.claude/`

QuickPizza, the application under test, is maintained by Grafana Labs:
report issues in it at https://github.com/grafana/quickpizza.

## How this repository is protected

- `main` is protected: changes arrive through pull requests and must pass the **k6 smoke** check.
- All GitHub Actions are pinned to commit SHAs and updated by Dependabot.
- The `@claude` workflow only runs for the owner and collaborators.
- Secret scanning with push protection is enabled. Secrets live only in GitHub Actions secrets.
- The AI cannot change a verdict, a baseline or a target on its own; see `.claude/settings.json`.
