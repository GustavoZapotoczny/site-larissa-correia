#!/usr/bin/env bash
set -euo pipefail
umask 077

usage() {
  printf '%s\n' 'Uso: recovery.sh backup|restore|activate diretório-da-clínica diretório-do-backup arquivo-de-chave-fora-do-backup' >&2
  exit 2
}
[[ $# == 4 ]] || usage
action=$1
[[ $action == backup || $action == restore || $action == activate ]] || usage
clinic_dir=$(realpath "$2")
bundle=$(realpath "$3")
key=$(realpath "$4")
[[ $clinic_dir == /tmp/icon-clinic-* && $bundle == /tmp/* && $key == /tmp/* ]] || usage
[[ $key != "$bundle/"* && -s $key && $(stat -c '%a' "$key") == 600 && $(stat -c '%a' "$bundle") == 700 ]] || usage

container=$(jq -er '.container' "$clinic_dir/clinic.json")
clinic=$(jq -er '.clinic' "$clinic_dir/clinic.json")
[[ $clinic =~ ^[a-f0-9-]{36}$ ]] || usage
[[ $container =~ ^supabase_db_icon-(v25[589])[123]-homologacao$ ]] || usage
round=${BASH_REMATCH[1]}
restore_db="icon_${round}_restore"
initial_db="icon_${round}_c_initial"
target_project="icon-${round}3-homologacao"
sql() {
  docker exec -i "$container" psql -U supabase_admin -d "$1" -XqAt -v ON_ERROR_STOP=1
}
identity_query="select id from booking.clinic_settings where test_environment"
[[ $(sql postgres <<<"$identity_query") == "$clinic" ]] || usage
[[ $(docker port "$container" 5432/tcp) =~ ^127\.0\.0\.1:[0-9]+$ ]] || usage

gpg_private=$(mktemp -d /tmp/icon-recovery-gpg.XXXXXX)
trap 'rm -rf -- "$gpg_private"' EXIT
gpg_command=(gpg --homedir "$gpg_private" --batch --pinentry-mode loopback --passphrase-file "$key")
cipher='clinic.pgdump.gpg'
if [[ $action == backup ]]; then
  [[ ! -e "$bundle/$cipher" && ! -e "$bundle/manifest.json" ]] || usage
  temporary=$(mktemp "$bundle/.encrypted.XXXXXX")
  if ! docker exec "$container" pg_dump -U supabase_admin -d postgres -Fc |
    "${gpg_command[@]}" --yes --symmetric --cipher-algo AES256 --compress-algo none -o "$temporary"; then
    rm -f -- "$temporary"
    exit 1
  fi
  mv -- "$temporary" "$bundle/$cipher"
  digest=$(sha256sum "$bundle/$cipher" | cut -d' ' -f1)
  jq -n --arg source "$clinic" --arg digest "$digest" --arg created "$(date -u +%FT%TZ)" \
    '{source:$source,sha256:$digest,created:$created}' >"$bundle/manifest.json"
elif [[ $action == restore ]]; then
  [[ $container == "supabase_db_$target_project" ]] || usage
  source=$(jq -er '.source' "$bundle/manifest.json")
  [[ $source =~ ^[a-f0-9-]{36}$ && $source != "$clinic" ]] || usage
  digest=$(jq -er '.sha256' "$bundle/manifest.json")
  printf '%s  %s\n' "$digest" "$bundle/$cipher" | sha256sum --check --status
  # Authenticate the encrypted stream before making any database changes.
  "${gpg_command[@]}" --decrypt "$bundle/$cipher" >/dev/null
  [[ $(sql postgres <<<"select count(*) from pg_database where datname='$restore_db'") == 0 ]] || usage
  docker exec "$container" createdb -U supabase_admin -T template0 "$restore_db"
  if ! "${gpg_command[@]}" --decrypt "$bundle/$cipher" |
    docker exec -i "$container" pg_restore -U supabase_admin -d "$restore_db" --exit-on-error --single-transaction; then
    docker exec "$container" dropdb -U supabase_admin "$restore_db"
    exit 1
  fi
  [[ $(sql "$restore_db" <<<"$identity_query") == "$source" ]]
else
  [[ $round != v259 && $container == "supabase_db_$target_project" ]] || usage
  source=$(jq -er '.source' "$bundle/manifest.json")
  [[ $(sql "$restore_db" <<<"$identity_query") == "$source" && $source != "$clinic" ]] || usage
  [[ $(sql postgres <<<"select count(*) from pg_database where datname='$initial_db'") == 0 ]] || usage
  # Revocation is intentional and follows the pre-activation fingerprint comparison.
  sql "$restore_db" <<'SQL'
begin;
delete from auth.refresh_tokens;
delete from auth.sessions;
delete from auth.mfa_factors;
commit;
SQL
  project=$(jq -er '.project' "$clinic_dir/clinic.json")
  [[ $project == "$target_project" ]] || usage
  docker stop --time 5 "supabase_auth_$project" "supabase_rest_$project" >/dev/null
  sql template1 <<SQL
alter database postgres allow_connections false;
select pg_terminate_backend(pid) from pg_stat_activity where datname='postgres';
alter database postgres rename to $initial_db;
alter database $restore_db rename to postgres;
SQL
  docker start "supabase_auth_$project" "supabase_rest_$project" >/dev/null
  [[ $(sql postgres <<<"$identity_query") == "$source" ]]

fi
