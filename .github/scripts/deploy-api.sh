#!/usr/bin/env bash
set -euo pipefail
flags=(--project="$PROJECT" --region=asia-south1 --quiet)
previous=$(gcloud run services describe legal-advisor "${flags[@]}" --format='value(status.traffic[0].revisionName)')
test -n "$previous"
gcloud run services update legal-advisor "${flags[@]}" --image="$IMAGE"
# Restore latest routing after a prior rollback pinned traffic to a revision.
gcloud run services update-traffic legal-advisor "${flags[@]}" --to-latest
api=https://legal.shenmareparas.tech/api/v1
for delay in 2 5 10; do
  sleep "$delay"
  if curl -fsS --max-time 20 "$api/health" | grep -qx UP &&
    curl -fsS --max-time 20 -H 'Content-Type: application/json' -d '{}' "$api/questions" |
      jq -e '.status == "needs_clarification"' >/dev/null; then
    exit 0
  fi
done
echo "::error::API verification failed. Restoring $previous"
gcloud run services update-traffic legal-advisor "${flags[@]}" --to-revisions="$previous=100"
exit 1
