#!/usr/bin/env bash
set -euo pipefail
releases="https://firebasehosting.googleapis.com/v1beta1/sites/$PROJECT/releases"
hosting() {
  curl -fsS --max-time 30 -H "Authorization: Bearer $(gcloud auth print-access-token)" "$@"
}
previous=$(hosting "$releases?pageSize=1" | jq -er '.releases[0].version.name')
npx --yes firebase-tools@15 deploy --only hosting --project "$PROJECT" --non-interactive
verify() {
  for route in / /chat /login; do
    curl -fsS --max-time 20 "https://legal.shenmareparas.tech$route?check=$GITHUB_RUN_ID" | cmp - frontend/dist/index.html || return 1
  done
}
for delay in 3 10 20 30; do
  sleep "$delay"
  if verify; then exit 0; fi
done
echo "::error::Hosting verification failed. Restoring $previous"
hosting -X POST -H 'Content-Type: application/json' -d '{}' "$releases?versionName=$previous" >/dev/null
exit 1
