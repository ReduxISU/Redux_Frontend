#!/usr/bin/env bash
# Part of the image, so that the stored one (.github/workflows/dev-container.yml) has these packages
# and a CI run doesn't download them from Ubuntu's servers, which has taken up to 12 minutes.
# It fails the build when they don't install: a stored image must never lack them.
set -euo pipefail
npx --yes "playwright@${PLAYWRIGHT:-latest}" install-deps chromium
# Without the lists, the dry run in post-create.sh reports missing packages, not outdated ones too.
rm -rf /var/lib/apt/lists/* "${HOME}/.npm/_npx"
