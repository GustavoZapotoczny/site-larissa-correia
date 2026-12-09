#!/bin/bash
set -uo pipefail
base=/tmp/icon-homol-v135
source "$base/browser.env"
export SUPABASE_STATUS_ENV="$base/isolada.private" ADMIN_TEST_URL=http://127.0.0.1:3566
export BOOKING_TEST_URL="$ADMIN_TEST_URL"
cd "$base/isolada"
until curl -fsS --max-time 12 http://127.0.0.1:3566/admin/login -o /dev/null 2>/dev/null &&
  curl -fsS --max-time 12 http://127.0.0.1:3566/api/agendamento/servicos -o /dev/null 2>/dev/null; do sleep 3; done
for n in 1 2 3; do
  for item in ADMIN:test:admin AGENDA:test:admin:agenda DND:test:admin:dnd PUBLICA:test:admin:integrated RECEPCAO:test:admin:reception SOLICITACOES:test:admin:requests LISTA:test:admin:waiting; do
    suite="ISO-R${n}-${item%%:*}"
    export ADMIN_SCREENSHOTS_DIR="$base/shots/$suite"
    if (( n == 1 )); then
      export ADMIN_SKIP_CAPTURES=0 AGENDA_CAPTURE=1 AGENDA_CAPTURE_UPDATE=1
    else
      export ADMIN_SKIP_CAPTURES=1 AGENDA_CAPTURE=0 AGENDA_CAPTURE_UPDATE=0
    fi
    "$base/run.sh" "$suite" npm run "${item#*:}"
  done
done
export ADMIN_SKIP_CAPTURES=0 AGENDA_CAPTURE_UPDATE=1 ADMIN_SCREENSHOTS_DIR="$base/shots/ISO-DND-ADICIONAL"
"$base/run.sh" ISO-DND-ADICIONAL npm run test:admin:dnd
"$base/run.sh" ISO-POSTGRES bash -c "docker exec -i supabase_db_icon-v135-homologacao psql -U postgres -X -v inicio='2026-12-08 08:39:20-03' < '$base/persistencia.sql'"
