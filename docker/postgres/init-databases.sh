#!/bin/bash
set -euo pipefail

create_db_if_missing() {
  local db_name="$1"
  if [ -z "${db_name}" ]; then
    return 0
  fi
  if [ "${db_name}" = "${POSTGRES_DB}" ]; then
    return 0
  fi
  local exists
  exists="$(psql -v ON_ERROR_STOP=1 --username "${POSTGRES_USER}" --dbname "${POSTGRES_DB}" -tAc \
    "SELECT 1 FROM pg_database WHERE datname='${db_name}'")"
  if [ "${exists}" != "1" ]; then
    psql -v ON_ERROR_STOP=1 --username "${POSTGRES_USER}" --dbname "${POSTGRES_DB}" \
      -c "CREATE DATABASE \"${db_name}\""
  fi
}

create_db_if_missing "${AUTH_DB_NAME:-felexei_auth}"
create_db_if_missing "${JIOPAY_DB_NAME:-felexei_jiopay}"
create_db_if_missing "${CALLBACK_DB_NAME:-felexei_callbacks}"
