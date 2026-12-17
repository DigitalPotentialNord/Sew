#!/usr/bin/env bash
#
# Wendet das Ruleset "Protect main" auf DigitalPotentialNord/Sew an und prüft
# danach den Live-Zustand gegen den Soll-Zustand.
#
#   ./.github/rulesets/apply-protect-main.sh            # anwenden (idempotent)
#   ./.github/rulesets/apply-protect-main.sh --verify    # nur prüfen, nichts ändern
#   STUB_DIR=/tmp/x ./.github/rulesets/apply-protect-main.sh --verify   # gegen Stub
#
# Voraussetzung zum Anwenden: gh ist angemeldet, das Token hat
# "Administration: write". Ein GitHub-App-Installationstoken ohne diese
# Berechtigung scheitert mit HTTP 403 "Resource not accessible by integration".
# In dem Fall als Repository-Owner im Browser anwenden, siehe
# docs/engineering/branch-protection.md §3.2.
#
# Testbarkeit: Alle GitHub-Aufrufe laufen über gh_ro/gh_rw. Ist STUB_DIR
# gesetzt, werden Dateien daraus gelesen bzw. dorthin geschrieben. So lässt
# sich die Prüflogik ohne Administration-Rechte vollständig testen
# (siehe .github/rulesets/selftest.sh).
#
# Drei Nachweisebenen:
#   1. Payload  — schema-check.py gegen das offizielle GitHub-OpenAPI-Schema
#   2. Gespeichert — GET /rulesets/{id}
#   3. Wirksam  — GET /rules/branches/main (effektive Regeln, ohne Schreibrechte)
#
# Wichtig: PUT /rulesets/{id} ersetzt das komplette Objekt. Die Soll-Datei ist
# daher die einzige Wahrheit. Der vorhandene Payload wird vor dem Schreiben
# gelesen und kanonisch verglichen; ein PUT erfolgt nur bei tatsächlichem Drift.
# Nach jedem Schreibaufruf werden gespeicherter und wirksamer Zustand frisch
# gelesen. Ein API-Fehler wird nie als erfolgreiche Änderung gewertet.

set -uo pipefail

REPO="${REPO:-DigitalPotentialNord/Sew}"
RULESET_NAME="Protect main"
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$HERE/../.." && pwd)"
DESIRED_FILE="${DESIRED_FILE:-$HERE/protect-main.json}"
STUB_DIR="${STUB_DIR:-}"
MODE="${1:-apply}"

FAILED=0

die() { printf 'FEHLER: %s\n' "$*" >&2; exit 2; }
ok()  { printf 'OK         %s\n' "$*"; }
bad() { printf 'ABWEICHUNG %s\n' "$*" >&2; FAILED=1; }

case "$MODE" in
  apply|--verify) ;;
  *) die "Aufruf: $0 [apply|--verify]" ;;
esac

command -v jq >/dev/null || die "jq nicht gefunden"
if [[ -z "$STUB_DIR" ]]; then
  command -v gh >/dev/null || die "gh (GitHub CLI) nicht gefunden"
fi

# --- GitHub-Zugriff (mit Stub-Umschaltung) -----------------------------------
_gh() { # $1=ro|rw, Rest=Argumente
  local dir="$STUB_DIR" _ro="$1"; shift
  if [[ -z "$dir" ]]; then gh api "$@"; return $?; fi
  _stub_gh "$_ro" "$@"
}

_stub_gh() {
  local rw="$1"; shift
  local method=GET path="" jqf="." input=""
  while [[ $# -gt 0 ]]; do
    case "$1" in
      --jq) jqf="$2"; shift 2 ;;
      --input) input="$2"; shift 2 ;;
      --method) method="$2"; shift 2 ;;
      -X) method="$2"; shift 2 ;;
      --paginate) shift ;;
      *) path="$1"; shift ;;
    esac
  done
  local file
  case "$method" in
    POST|PUT|PATCH)
      [[ -n "$input" ]] || { printf 'STUB: %s ohne --input\n' "$method" >&2; return 1; }
      if [[ -f "$STUB_DIR/fail-write" ]]; then
        printf 'HTTP 403: Resource not accessible by integration\n' >&2
        return 1
      fi
      mkdir -p "$STUB_DIR"
      local id
      if [[ "$method" == "POST" ]]; then
        id=4242
      else
        id="${path##*/}"
      fi
      [[ "$id" =~ ^[0-9]+$ ]] || { printf 'STUB: ungueltige Ruleset-ID %s\n' "$id" >&2; return 1; }
      echo "$method $path" >> "$STUB_DIR/writes.log"
      cp "$input" "$STUB_DIR/posted.json"
      jq --argjson id "$id" '. + {id:$id}' "$input" > "$STUB_DIR/ruleset.json"
      jq -n --argjson id "$id" --slurpfile p "$input" '[{id:$id,name:$p[0].name}]' > "$STUB_DIR/rulesets.json"
      jq --arg source "DigitalPotentialNord/Sew" --argjson id "$id" \
        '[.rules[] | . + {ruleset_source_type:"Repository", ruleset_source:$source, ruleset_id:$id}]' \
        "$input" > "$STUB_DIR/branch-rules.json"
      jq "$jqf" "$STUB_DIR/ruleset.json" ;;
    *)
      case "$path" in
        repos/*/rules/branches/*) file="$STUB_DIR/branch-rules.json" ;;
        repos/*/commits/*/check-runs) file="$STUB_DIR/check-runs.json" ;;
        repos/*/commits/*) file="$STUB_DIR/commit.json" ;;
        repos/*/rulesets) file="$STUB_DIR/rulesets.json" ;;
        repos/*/rulesets/*) file="$STUB_DIR/ruleset.json" ;;
        repos/*) file="$STUB_DIR/repo.json" ;;
        *) printf 'STUB: unbekannter Pfad %s\n' "$path" >&2; return 1 ;;
      esac
      [[ -f "$file" ]] || { printf 'STUB: %s fehlt\n' "$file" >&2; return 1; }
      jq "$jqf" "$file" ;;
  esac
}

# --- Vorbedingungen ----------------------------------------------------------
[[ -f "$DESIRED_FILE" ]] || die "Soll-Datei nicht gefunden: $DESIRED_FILE"
jq -e . "$DESIRED_FILE" >/dev/null 2>&1 || die "Soll-Datei ist kein gültiges JSON: $DESIRED_FILE"

WANT="$(jq -S . "$DESIRED_FILE")"

# Strukturelle Plausibilität der Soll-Datei, bevor irgendetwas geschrieben wird.
[[ "$(jq -r .target <<<"$WANT")" == "branch" ]] || die "Soll-Datei: target muss 'branch' sein"
[[ "$(jq -r .enforcement <<<"$WANT")" == "active" ]] || die "Soll-Datei: enforcement muss 'active' sein"
[[ "$(jq -c '.conditions.ref_name.include' <<<"$WANT")" == '["refs/heads/main"]' ]] || die "Soll-Datei: include muss exakt [\"refs/heads/main\"] sein"
[[ "$(jq -c '.conditions.ref_name.exclude // []' <<<"$WANT")" == '[]' ]] || die "Soll-Datei: exclude muss leer sein"
RULE_TYPES="$(jq -c '[.rules[].type] | sort' <<<"$WANT")"
[[ "$RULE_TYPES" == '["deletion","non_fast_forward","pull_request","required_status_checks"]' ]] || die "Soll-Datei: Regeln muessen exakt einmal pull_request, required_status_checks, non_fast_forward und deletion enthalten"
PR_COUNT="$(jq '[.rules[] | select(.type=="pull_request")] | length' <<<"$WANT")"
[[ "$PR_COUNT" == "1" ]] || die "Soll-Datei: genau eine pull_request-Regel ist erforderlich"
DESIRED_METHODS="$(jq -c '[.rules[] | select(.type=="pull_request") | .parameters.allowed_merge_methods] | .[0] // "FEHLT"' <<<"$WANT")"
[[ "$DESIRED_METHODS" == '["squash"]' ]] || die "Soll-Datei: allowed_merge_methods muss exakt [\"squash\"] sein"
[[ "$(jq '[.rules[] | select(.type=="required_status_checks") | .parameters.required_status_checks | length] | .[0] // 0' <<<"$WANT")" -gt 0 ]] || die "Soll-Datei: mindestens ein Pflicht-Check muss enthalten sein"
[[ "$(jq -c '[.bypass_actors[] | "\(.actor_type):\(.actor_id)"]' <<<"$WANT")" == '["RepositoryRole:5"]' ]] || die "Soll-Datei: Bypass muss ausschließlich RepositoryRole 5 (Admin) sein"

# --- Ist-Zustand lesen -------------------------------------------------------
# API-Fehler nicht als "Ruleset fehlt" fehlinterpretieren; sonst könnte ein
# fehlender Lesezugriff ein dupliziertes Ruleset erzeugen.
if ! RULESET_IDS_TEXT="$(_gh ro "repos/$REPO/rulesets" --paginate --jq '.[] | select(.name == "Protect main") | .id')"; then
  die "Ruleset-Liste konnte nicht gelesen werden; kein Schreibzugriff versucht"
fi
mapfile -t RULESET_IDS < <(printf '%s\n' "$RULESET_IDS_TEXT" | sed '/^[[:space:]]*$/d')
if [[ "${#RULESET_IDS[@]}" -gt 1 ]]; then
  die "Mehrere Rulesets mit dem Namen '$RULESET_NAME' gefunden; sicherheitshalber nicht aktualisiert"
fi
EXISTING_ID="${RULESET_IDS[0]:-}"

if [[ "$MODE" == "--verify" && -z "$EXISTING_ID" ]]; then
  die "Ruleset '$RULESET_NAME' existiert nicht (Modus $MODE)"
fi

canonical_ruleset() {
  jq -S '
    .rules |= map(
      if .type == "pull_request" then
        .parameters.allowed_merge_methods |= sort
      elif .type == "required_status_checks" then
        .parameters.required_status_checks |= sort_by(.context, .integration_id)
      else . end
    ) | .rules |= sort_by(.type) |
    {name, target, enforcement, conditions, bypass_actors, rules}
  ' <<<"$1"
}

check_required_checks_on_main() {
  local main_sha seen ctx
  if ! main_sha="$(_gh ro "repos/$REPO/commits/main" --jq .sha)" || [[ -z "$main_sha" ]]; then
    die "main-Commit nicht lesbar; sichere Apply-Vorbedingung fuer Pflicht-Checks nicht pruefbar"
  fi
  if ! seen="$(_gh ro "repos/$REPO/commits/$main_sha/check-runs" --jq '[.check_runs[].name]')"; then
    die "Check-Run-Historie von main nicht lesbar; kein Ruleset-Schreibzugriff versucht"
  fi
  jq -e 'type == "array"' <<<"$seen" >/dev/null || die "Check-Run-Antwort von main ist ungueltig"

  while IFS= read -r ctx; do
    [[ -n "$ctx" ]] || continue
    if ! jq -e --arg ctx "$ctx" 'index($ctx) != null' <<<"$seen" >/dev/null; then
      die "Pflicht-Check '$ctx' ist auf main nicht nachgewiesen; Apply abgebrochen, bevor GitHub geschrieben wurde"
    fi
  done < <(jq -r '.rules[] | select(.type=="required_status_checks") | .parameters.required_status_checks[].context' <<<"$WANT")
}

if [[ "$MODE" == "apply" ]]; then
  if [[ -z "$EXISTING_ID" ]]; then
    check_required_checks_on_main
    printf 'Lege Ruleset "%s" an ...\n' "$RULESET_NAME"
    if ! CREATE_ID="$(_gh rw --method POST "repos/$REPO/rulesets" --input "$DESIRED_FILE" --jq '.id')"; then
      die "Anlegen nicht bestaetigt; kein Erfolg behauptet. Administration: write ist erforderlich; apply andernfalls als Repository-Admin und danach --verify ausfuehren."
    fi
    [[ "$CREATE_ID" =~ ^[0-9]+$ ]] || die "POST lieferte keine gueltige Ruleset-ID; Zustand bitte mit --verify pruefen"
    EXISTING_ID="$CREATE_ID"
    printf 'Angelegt: id=%s\n' "$EXISTING_ID"
  else
    printf 'Ruleset "%s" existiert (id=%s) — prüfe auf Drift ...\n' "$RULESET_NAME" "$EXISTING_ID"
    if ! CURRENT="$(_gh ro "repos/$REPO/rulesets/$EXISTING_ID")"; then
      die "Ruleset $EXISTING_ID nicht lesbar; kein Update versucht"
    fi
    if [[ "$(canonical_ruleset "$CURRENT")" == "$(canonical_ruleset "$WANT")" ]]; then
      ok "Gespeicherte Ruleset-Konfiguration ist bereits identisch; kein PUT nötig"
    else
      check_required_checks_on_main
      printf 'Gespeicherte Konfiguration weicht ab — ersetze Ruleset mit Soll-Payload ...\n'
      if ! _gh rw --method PUT "repos/$REPO/rulesets/$EXISTING_ID" --input "$DESIRED_FILE" --jq '.id' >/dev/null; then
        die "Aktualisieren nicht bestaetigt; kein Erfolg behauptet. Administration: write ist erforderlich; lasse andernfalls den Repository-Admin den Payload anwenden und fuehre danach --verify aus."
      fi
      printf 'Update-Request von GitHub akzeptiert; lese gespeicherten und wirksamen Zustand frisch ein ...\n'
    fi
  fi
fi

if [[ -z "$EXISTING_ID" ]]; then
  die "Ruleset '$RULESET_NAME' existiert nicht (Modus $MODE)"
fi
if ! LIVE="$(_gh ro "repos/$REPO/rulesets/$EXISTING_ID")"; then
  die "Ruleset $EXISTING_ID nicht lesbar"
fi

echo
echo "--- Ruleset \"$RULESET_NAME\" (id=$EXISTING_ID) ---"

# 1. Name, Ziel, Enforcement
[[ "$(jq -r .name <<<"$LIVE")" == "$RULESET_NAME" ]] \
  && ok "Name = $RULESET_NAME" || bad "Name = '$(jq -r .name <<<"$LIVE")'"
[[ "$(jq -r .target <<<"$LIVE")" == "branch" ]] \
  && ok "Target = branch" || bad "Target = '$(jq -r .target <<<"$LIVE")'"
[[ "$(jq -r .enforcement <<<"$LIVE")" == "active" ]] \
  && ok "Enforcement = active" || bad "Enforcement = '$(jq -r .enforcement <<<"$LIVE")' (muss active sein)"

# 2. Gilt ausschließlich für main
[[ "$(jq -c '.conditions.ref_name.include' <<<"$LIVE")" == '["refs/heads/main"]' ]] \
  && ok "Gilt für refs/heads/main" || bad "Include = $(jq -c '.conditions.ref_name.include' <<<"$LIVE")"
[[ "$(jq -c '.conditions.ref_name.exclude // []' <<<"$LIVE")" == '[]' ]] \
  && ok "Keine Ausnahmen (exclude leer)" || bad "Exclude = $(jq -c '.conditions.ref_name.exclude // []' <<<"$LIVE")"

# 3. Pull-Request-Pflicht und gespeicherte Merge-Methoden.
PR_RULE_COUNT="$(jq '[.rules[] | select(.type=="pull_request")] | length' <<<"$LIVE")"
if [[ "$PR_RULE_COUNT" != "1" ]]; then
  bad "pull_request-Regeln = $PR_RULE_COUNT (soll exakt 1 sein)"
else
  ok "Pull Request für jede Aenderung an main erforderlich"
  PR="$(jq -c '.rules[] | select(.type=="pull_request") | .parameters' <<<"$LIVE")"

  [[ "$(jq -r '.required_approving_review_count // "FEHLT"' <<<"$PR")" == "0" ]] \
    && ok "Required approvals = 0" \
    || bad "Required approvals = $(jq -r '.required_approving_review_count // "FEHLT"' <<<"$PR") (soll 0)"

  for f in dismiss_stale_reviews_on_push require_code_owner_review require_last_push_approval; do
    [[ "$(jq -r ".$f" <<<"$PR")" == "false" ]] \
      || bad "$f = $(jq -r ".$f" <<<"$PR") — nicht aufgefordert, bremst ohne Nutzen"
  done

  [[ "$(jq -r '.required_review_thread_resolution' <<<"$PR")" == "true" ]] \
    && ok "Conversation resolution erforderlich" \
    || bad "Conversation resolution = $(jq -r '.required_review_thread_resolution' <<<"$PR") (soll true)"
  [[ "$(jq -r '.require_extra_approval_for_unattributed_changes // "FEHLT"' <<<"$PR")" == "true" ]] \
    && ok "Unattributed-change setting bleibt unveraendert (true)" \
    || bad "require_extra_approval_for_unattributed_changes = $(jq -r '.require_extra_approval_for_unattributed_changes // "FEHLT"' <<<"$PR") (soll true)"
  [[ "$(jq -c '.required_reviewers // "FEHLT"' <<<"$PR")" == '[]' ]] \
    && ok "Keine zusaetzlichen Required Reviewers" \
    || bad "required_reviewers = $(jq -c '.required_reviewers // "FEHLT"' <<<"$PR") (soll [])"

  [[ "$(jq -c '.allowed_merge_methods // "FEHLT"' <<<"$PR")" == '["squash"]' ]] \
    && ok "Gespeichert erlaubte Merge-Verfahren = [squash]" \
    || bad "GESPEICHERT allowed_merge_methods = $(jq -c '.allowed_merge_methods // "FEHLT"' <<<"$PR") (soll [\"squash\"])"
fi

# 5. Pflicht-Prüfungen — exakt die echten Check-Namen aus ci.yml
CHECKS="$(jq -c '[.rules[] | select(.type=="required_status_checks")
                  | .parameters.required_status_checks[] | "\(.context)@\(.integration_id)"] | sort' <<<"$LIVE")"
WANT_CHECKS="$(jq -c '[.rules[] | select(.type=="required_status_checks")
                       | .parameters.required_status_checks[] | "\(.context)@\(.integration_id)"] | sort' <<<"$WANT")"
if [[ "$WANT_CHECKS" == "[]" ]]; then
  bad "Soll-Datei enthält keine Pflicht-Checks"
elif [[ "$CHECKS" == "$WANT_CHECKS" ]]; then
  ok "Pflicht-Checks = $(jq -r '[.rules[]|select(.type=="required_status_checks")|.parameters.required_status_checks[].context]|join(" | ")' <<<"$LIVE")"
else
  bad "Pflicht-Checks = $CHECKS (erwartet $WANT_CHECKS)"
fi

# 6. Force-Push und Löschen blockiert
jq -e '[.rules[].type] | index("non_fast_forward")' <<<"$LIVE" >/dev/null \
  && ok "Force-Push blockiert (non_fast_forward)" || bad "non_fast_forward fehlt — Force-Push erlaubt"
jq -e '[.rules[].type] | index("deletion")' <<<"$LIVE" >/dev/null \
  && ok "Loeschen von main blockiert (deletion)" || bad "deletion fehlt — main loeschbar"

# 6b. Wirkungsprüfung ohne Schreibrechte.
#     GET /rules/branches/{branch} liefert die von GitHub tatsächlich
#     angewendeten Regeln ("effective rules") und braucht nur Metadata:read —
#     es funktioniert also auch mit GITHUB_TOKEN im CI und sogar anonym.
#     Das ist der stärkere Nachweis als das Lesen der gespeicherten Soll-Datei:
#     er zeigt, was GitHub wirklich durchsetzt.
EFFECTIVE="$(_gh ro "repos/$REPO/rules/branches/main" 2>/dev/null || echo "__FEHLER__")"
if [[ "$EFFECTIVE" == "__FEHLER__" ]]; then
  bad "effektive Regeln fuer main nicht lesbar (GET /rules/branches/main)"
else
  eff_has() { jq -e --arg t "$1" '[.[].type] | index($t)' <<<"$EFFECTIVE" >/dev/null 2>&1; }
  echo "--- Effektiv angewendet auf main (GitHub-Sicht) ---"
  if ! eff_has pull_request; then
    bad "main ist NICHT geschuetzt: keine pull_request-Regel wirksam"
  elif ! eff_has required_status_checks; then
    bad "Pflicht-Checks sind auf main NICHT wirksam"
  else
    ok "main ist geschuetzt: pull_request + required_status_checks wirksam"
    # Genau die geforderten Check-Namen müssen wirksam sein.
    eff_checks="$(jq -c '[.[] | select(.type=="required_status_checks")
                          | .parameters.required_status_checks[].context] | sort' <<<"$EFFECTIVE")"
    want_checks="$(jq -c '[.rules[] | select(.type=="required_status_checks")
                           | .parameters.required_status_checks[].context] | sort' <<<"$WANT")"
    [[ "$eff_checks" == "$want_checks" ]] \
      && ok "wirksame Pflicht-Checks = $(jq -r 'join(" | ")' <<<"$eff_checks")" \
      || bad "wirksame Pflicht-Checks = $eff_checks (erwartet $want_checks)"

    # Genau eine wirksame pull_request-Regel erwarten; nicht nur den ersten
    # Eintrag prüfen, damit eine abweichende zusätzliche Regel nicht durchrutscht.
    eff_pr_count="$(jq '[.[] | select(.type=="pull_request")] | length' <<<"$EFFECTIVE")"
    if [[ "$eff_pr_count" != "1" ]]; then
      bad "wirksame pull_request-Regeln = $eff_pr_count (soll exakt 1 sein)"
    else
      eff_merge="$(jq -c '[.[] | select(.type=="pull_request") | .parameters.allowed_merge_methods // ["alle"]] | .[0]' <<<"$EFFECTIVE")"
      [[ "$eff_merge" == '["squash"]' ]] \
        && ok "wirksam erlaubte Merge-Verfahren = [squash]" \
        || bad "WIRKSAM allowed_merge_methods = $eff_merge (erwartet [\"squash\"])"
    fi

    # 0 Freigaben wirksam?
    eff_appr="$(jq -r '[.[] | select(.type=="pull_request") | .parameters.required_approving_review_count] | .[0] // "FEHLT"' <<<"$EFFECTIVE")"
    [[ "$eff_appr" == "0" ]] \
      && ok "wirksam erforderliche Freigaben = 0" \
      || bad "wirksam erforderliche Freigaben = $eff_appr (erwartet 0)"

    # Bootstrapping: Jeder Pflicht-Check muss auf main schon einmal gelaufen
    # sein, sonst blockiert er den ersten PR dauerhaft. Geprueft ueber die
    # Check-Historie des aktuellen main-Commits.
    MAIN_SHA="$(_gh ro "repos/$REPO/commits/main" --jq .sha 2>/dev/null || echo "")"
    if [[ -n "$MAIN_SHA" ]]; then
      echo "--- Pflicht-Checks auf main belegt (Bootstrapping) ---"
      SEEN="$(_gh ro "repos/$REPO/commits/$MAIN_SHA/check-runs" --jq '[.check_runs[].name]' 2>/dev/null || echo '[]')"
      while IFS= read -r c; do
        [[ -n "$c" ]] || continue
        if jq -e --arg c "$c" 'index($c)' <<<"$SEEN" >/dev/null 2>&1; then
          ok "Check '$c' ist auf main bereits gelaufen"
        else
          bad "Check '$c' ist auf main noch NIE gelaufen — als Pflicht blockiert er jeden PR (erst Workflow mergen, dann als Pflicht eintragen)"
        fi
      done < <(jq -r '.rules[] | select(.type=="required_status_checks")
                      | .parameters.required_status_checks[].context' <<<"$WANT")
    fi
  fi
  eff_has non_fast_forward \
    && ok "wirksam: Force-Push blockiert" || bad "wirksam: Force-Push NICHT blockiert (non_fast_forward fehlt)"
  eff_has deletion \
    && ok "wirksam: Loeschen blockiert" || bad "wirksam: Loeschen NICHT blockiert (deletion fehlt)"
  # Herkunft der Regeln: muss das Repository-Ruleset sein, keine Altregel.
  eff_src="$(jq -c '[.[] | select(.ruleset_source_type != null) | .ruleset_source_type] | unique' <<<"$EFFECTIVE")"
  [[ "$eff_src" == '["Repository"]' ]] \
    && ok "Regeln stammen aus einem Repository-Ruleset" \
    || printf 'HINWEIS    Regelquellen: %s (erwartet ["Repository"])\n' "$eff_src"
fi

# 7. Bypass — ausschließlich die Admin-Rolle, als Notfallausnahme.
#    GitHub-Antworten können bypass_actors je nach Sichtbarkeit des Aufrufers
#    auslassen. Ein fehlender Schlüssel ist deshalb ein Hinweis, kein Beweis
#    dafür, dass die Liste leer ist. Vorhanden, aber leer ([]), ist dagegen ein
#    echter Mangel: Es gäbe keinen Notausgang.
if ! jq -e 'has("bypass_actors")' <<<"$LIVE" >/dev/null; then
  printf 'HINWEIS    bypass_actors nicht sichtbar — Bypass-Pruefung uebersprungen\n'
else
  # Vergleich über normalisierte Strings ("Rolle:ID", sortiert): weder die
  # Feldreihenfolge der API-Antwort noch die Reihenfolge der Einträge darf
  # einen falschen Alarm auslösen.
  LIVE_BYPASS="$(jq -c '[.bypass_actors // [] | .[] | "\(.actor_type):\(.actor_id // 0)"] | sort' <<<"$LIVE")"
  EXPECTED_BYPASS='["RepositoryRole:5"]'
  if [[ "$LIVE_BYPASS" == "$EXPECTED_BYPASS" ]]; then
    ok "Bypass = ausschließlich Admin-Rolle (RepositoryRole 5, Notfallausnahme)"
  elif [[ "$LIVE_BYPASS" == "[]" ]]; then
    bad "Bypass ist leer — kein Notausgang, wenn ein Pflicht-Check nicht mehr anlaeuft"
  else
    bad "Bypass enthaelt fremde Akteure: $LIVE_BYPASS (nur RepositoryRole 5 erlaubt)"
  fi
fi

# 8. Repository-weite Merge-Verfahren (zweite Ebene neben dem Ruleset)
echo
echo "--- Repository-Einstellungen ---"
SETTINGS="$(_gh ro "repos/$REPO" --jq '{squash:.allow_squash_merge, merge:.allow_merge_commit, rebase:.allow_rebase_merge}')" \
  || die "Repository-Einstellungen nicht lesbar"
[[ "$(jq -r .squash <<<"$SETTINGS")" == "true"  ]] && ok "Squash Merge erlaubt" \
  || bad "Squash Merge deaktiviert — Mergen waere unmoeglich"
[[ "$(jq -r .merge  <<<"$SETTINGS")" == "false" ]] && ok "Merge Commit deaktiviert" \
  || bad "Merge Commit noch erlaubt (Repository-Einstellung)"
[[ "$(jq -r .rebase <<<"$SETTINGS")" == "false" ]] && ok "Rebase Merge deaktiviert" \
  || bad "Rebase Merge noch erlaubt (Repository-Einstellung)"

# 9. Drift-Wächter: Pflicht-Check-Jobnamen können aus jedem Workflow stammen
#    (der Integritäts-Check selbst steht in guard-branch-protection.yml).
if [[ -z "$STUB_DIR" ]]; then
  echo
  echo "--- Abgleich mit allen GitHub-Workflows ---"
  workflow_files=()
  shopt -s nullglob
  workflow_files=("$REPO_ROOT"/.github/workflows/*.yml "$REPO_ROOT"/.github/workflows/*.yaml)
  shopt -u nullglob
  if [[ "${#workflow_files[@]}" -eq 0 ]]; then
    bad "keine Workflow-Dateien unter .github/workflows gefunden"
  else
    while IFS= read -r ctx; do
      [[ -n "$ctx" ]] || continue
      found_in=()
      for workflow_file in "${workflow_files[@]}"; do
        if grep -qF -- "name: $ctx" "$workflow_file"; then
          found_in+=("$(basename "$workflow_file")")
        fi
      done
      if [[ "${#found_in[@]}" -gt 0 ]]; then
        ok "Job '$ctx' existiert in ${found_in[*]}"
      else
        bad "Job '$ctx' fehlt in allen Workflows — Pflicht-Check wuerde nie erfuellt"
      fi
    done < <(jq -r '.rules[] | select(.type=="required_status_checks")
                    | .parameters.required_status_checks[].context' <<<"$WANT")
  fi
fi

echo
if [[ "$FAILED" -eq 0 ]]; then
  echo "Ergebnis: Soll-Zustand vollstaendig erreicht."
  exit 0
fi
echo "Ergebnis: Abweichungen vorhanden (siehe ABWEICHUNG-Zeilen)." >&2
exit 1
