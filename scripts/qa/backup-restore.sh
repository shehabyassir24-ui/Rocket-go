#!/usr/bin/env bash
# Full dump -> encryption -> authenticated decryption -> restore into an EMPTY disposable database.
# This script deliberately cannot connect to production or accept a custom destination.
set -euo pipefail
umask 077
[[ "${ROCKET_QA:-}" == "1" && "${DATABASE_URL:-}" == "postgresql://qa:qa@127.0.0.1:5432/rocket_e2e_test" ]] || { echo "Refusing non-isolated backup rehearsal" >&2; exit 1; }
target="postgresql://qa:qa@127.0.0.1:5432/rocket_restore_e2e_test"
temp="$(mktemp -d)"
trap 'rm -rf -- "$temp"' EXIT
export GNUPGHOME="$temp/gnupg"
mkdir -m 700 "$GNUPGHOME"
pass="$(openssl rand -hex 32)"
pg_dump --format=custom --no-owner --no-privileges --dbname="$DATABASE_URL" |
  gpg --batch --yes --pinentry-mode loopback --symmetric --cipher-algo AES256 --s2k-mode 3 --s2k-digest-algo SHA512 --s2k-count 65011712 --passphrase-fd 3 -o "$temp/dump.gpg" 3<<<"$pass"
test -s "$temp/dump.gpg"
# Authentication must fail for a wrong recovery passphrase. Disable gpg-agent cache.
gpgconf --kill gpg-agent
if gpg --batch --pinentry-mode loopback --passphrase-fd 3 --decrypt "$temp/dump.gpg" 3<<<"wrong-$(openssl rand -hex 32)" >/dev/null 2>&1; then
  echo "Encrypted backup accepted an incorrect passphrase" >&2
  exit 1
fi
psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 -c 'CREATE DATABASE rocket_restore_e2e_test' >/dev/null
gpgconf --kill gpg-agent
gpg --batch --pinentry-mode loopback --passphrase-fd 3 --decrypt "$temp/dump.gpg" 3<<<"$pass" |
  pg_restore --exit-on-error --no-owner --no-privileges --dbname="$target"
# Compare every public table's row count and content fingerprint, including uploaded binary files,
# not just whether a database can be opened. Only aggregate counts/digests are generated.
snapshot() {
  psql "$1" -X -qAt -v ON_ERROR_STOP=1 <<'SQL' | LC_ALL=C sort
SELECT format('SELECT %L, count(*), md5(COALESCE(string_agg(md5(to_jsonb(t)::text), '''' ORDER BY md5(to_jsonb(t)::text)), '''')) FROM %I.%I t;', table_name, table_schema, table_name)
FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE' ORDER BY table_name
\gexec
SQL
}
snapshot "$DATABASE_URL" > "$temp/source"
snapshot "$target" > "$temp/restored"
cmp -s "$temp/source" "$temp/restored" || { echo "Restored table fingerprints differ" >&2; exit 1; }
tables="$(wc -l < "$temp/source" | tr -d ' ')"
users="$(psql "$target" -X -qAt -v ON_ERROR_STOP=1 -c 'SELECT count(*) FROM "User"')"
files="$(psql "$target" -X -qAt -v ON_ERROR_STOP=1 -c 'SELECT count(*) FROM "StoredFile"')"
orders="$(psql "$target" -X -qAt -v ON_ERROR_STOP=1 -c 'SELECT count(*) FROM "Order"')"
[[ "$tables" -gt 30 && "$users" -ge 7 && "$files" -gt 0 && "$orders" -gt 0 ]]
mkdir -p /tmp/rocket-qa-report
printf '{"tablesVerified":%s,"users":%s,"storedFiles":%s,"orders":%s,"wrongPassphraseRejected":true,"restoredFingerprintsMatch":true}\n' "$tables" "$users" "$files" "$orders" > /tmp/rocket-qa-report/backup-restore.json
echo "BACKUP RESTORE $(cat /tmp/rocket-qa-report/backup-restore.json)"
