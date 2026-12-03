# Vitrina

## Code style

- Do not add comments to code. This covers every file type: Go, TypeScript/TSX, JavaScript, CSS, shell scripts, YAML, Dockerfiles, the Caddyfile and `.env.example`. No doc comments, inline comments, JSX `{/* */}` comments or commented-out code.
- When editing a file that has a comment, remove it.
- Make code explain itself through clear names and small functions. Put explanations for people in `README.md`, the commit message or the PR description.
- Only exceptions, for comments that tools need to work: shebang lines (`#!/bin/sh`), `# syntax=` in Dockerfiles, compiler directives (`//go:build`, `//go:embed`) and generated files such as `web/src/routeTree.gen.ts`.
