#!/bin/sh
set -eu

cd "$(dirname "$0")"

REGISTRY="${REGISTRY:-docker.io/techatfelexei}"
PLATFORM="${PLATFORM:-linux/amd64}"
NODE_IMAGE="${NODE_IMAGE:-node:22-alpine}"
VERSION_FILE="version.txt"

read_previous_version() {
  if [ -f "${VERSION_FILE}" ]; then
    tr -d ' \t\n\r' < "${VERSION_FILE}"
  else
    echo "1.0.0"
  fi
}

increment_version() {
  previous="$1"
  case "${previous}" in
    *.*)
      prefix="${previous%.*}"
      last="${previous##*.}"
      ;;
    *)
      prefix=""
      last="${previous}"
      ;;
  esac
  case "${last}" in
    ''|*[!0-9]*)
      echo "version.txt must end with a number (got '${previous}')" >&2
      exit 1
      ;;
  esac
  next="$((last + 1))"
  if [ -n "${prefix}" ]; then
    echo "${prefix}.${next}"
  else
    echo "${next}"
  fi
}

if [ -n "${VERSION:-}" ]; then
  echo "Using VERSION override: ${VERSION}"
else
  PREVIOUS="$(read_previous_version)"
  if [ -z "${PREVIOUS}" ]; then
    PREVIOUS="1.0.0"
  fi
  VERSION="$(increment_version "${PREVIOUS}")"
  echo "version.txt ${PREVIOUS} -> ${VERSION}"
fi

printf '%s\n' "${VERSION}" > "${VERSION_FILE}"

echo "Pushing felexei-payment-hub images"
echo "  registry: ${REGISTRY}"
echo "  version:  ${VERSION}  (saved in ${VERSION_FILE})"
echo "  platform: ${PLATFORM}"
echo "  also tag: latest"

build_push() {
  target="$1"
  image="$2"

  echo ""
  echo "=== ${REGISTRY}/${image}:${VERSION} (target=${target}) ==="
  docker buildx build \
    --platform "${PLATFORM}" \
    --build-arg "NODE_IMAGE=${NODE_IMAGE}" \
    --target "${target}" \
    -t "${REGISTRY}/${image}:${VERSION}" \
    -t "${REGISTRY}/${image}:latest" \
    --push \
    .
}

build_push felexei-merchant-onboarding felexei_merchant_onboarding
build_push auth-service felexei_auth_service
build_push callback-service felexei_callback_service
build_push router-service felexei_router_service
build_push jio-payment-service felexei_jio_payment_service
build_push felexei-payment-hub felexei_payment_hub

echo ""
echo "Pushed ${REGISTRY}/*:${VERSION} and :latest"
echo "Last build version is in version.txt: ${VERSION}"
echo "On the server:"
echo "  export VERSION=${VERSION}"
echo "  docker compose pull && docker compose up -d"
