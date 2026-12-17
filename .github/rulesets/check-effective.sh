#!/usr/bin/env bash
# Prueft eine erfolgreiche GET /rules/branches/main-Antwort gegen den Soll-Zustand.
# Ein API-Fehler darf den Aufruf nicht erreichen; fehlende Regeln sind ein Fehler.
set -euo pipefail
[[ $# == 2 ]] || { echo 'Aufruf: check-effective.sh <effective.json> <protect-main.json>' >&2; exit 2; }
effective="$1"
desired="$2"
jq -e 'type == "array"' "$effective" >/dev/null
jq -e '.rules | type == "array"' "$desired" >/dev/null
fail=0
for rule in pull_request required_status_checks non_fast_forward deletion; do
  if jq -e --arg t "$rule" 'any(.[]; .type == $t)' "$effective" >/dev/null; then
    echo "ok      wirksam: $rule"
  else
    echo "::error::Regel '$rule' ist auf main NICHT wirksam."
    fail=1
  fi
done
want="$(jq -c '[.rules[] | select(.type=="required_status_checks") | .parameters.required_status_checks[] | {context,integration_id}] | sort_by(.context,.integration_id)' "$desired")"
have="$(jq -c '[.[] | select(.type=="required_status_checks") | .parameters.required_status_checks[] | {context,integration_id}] | sort_by(.context,.integration_id)' "$effective")"
if [[ "$want" == "$have" && "$want" != '[]' ]]; then
  echo "ok      wirksame Pflicht-Checks und Integrationen: $have"
else
  echo "::error::wirksame Pflicht-Checks $have, erwartet $want"
  fail=1
fi
if jq -e '[.[] | select(.type=="pull_request") | .parameters] | length > 0 and all(.[]; .allowed_merge_methods == ["squash"])' "$effective" >/dev/null; then
  echo 'ok      wirksam nur Squash-Merge'
else
  echo '::error::wirksame Merge-Verfahren entsprechen nicht ["squash"]'
  fail=1
fi
if jq -e '[.[] | select(.type=="pull_request") | .parameters] | length > 0 and all(.[]; .required_approving_review_count == 0)' "$effective" >/dev/null; then
  echo 'ok      wirksam 0 erforderliche Freigaben'
else
  echo '::error::wirksame erforderliche Freigaben entsprechen nicht 0'
  fail=1
fi
if jq -e '[.[] | select(.type=="pull_request") | .parameters] | length > 0 and all(.[]; .required_review_thread_resolution == true)' "$effective" >/dev/null; then
  echo 'ok      Conversation Resolution wirksam'
else
  echo '::error::Conversation Resolution ist nicht nachweislich wirksam'
  fail=1
fi
exit "$fail"
