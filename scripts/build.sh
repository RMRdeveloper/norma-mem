#!/usr/bin/env bash
set -euo pipefail

NODE_VERSION="26.15.1"
NODE_DIR_NAME="node-v${NODE_VERSION}-linux-x64"
NODE_ARCHIVE="${NODE_DIR_NAME}.tar.xz"
NODE_DIST_URL="https://nodejs.org/dist/v${NODE_VERSION}"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
CACHE_DIR="${REPO_ROOT}/.cache"
NODE_DIR="${CACHE_DIR}/${NODE_DIR_NAME}"
NODE_BIN="${NODE_DIR}/bin/node"

if [[ "$(uname -s)" != "Linux" || "$(uname -m)" != "x86_64" ]]; then
  printf 'build.sh supports Linux x64 only (detected %s %s).\n' "$(uname -s)" "$(uname -m)" >&2
  exit 1
fi

cd "${REPO_ROOT}"

download() {
  if command -v curl >/dev/null 2>&1; then
    curl -fsSL "$1" -o "$2"
  elif command -v wget >/dev/null 2>&1; then
    wget -q "$1" -O "$2"
  else
    printf 'curl or wget is required to download Node %s.\n' "${NODE_VERSION}" >&2
    exit 1
  fi
}

if [[ ! -x "${NODE_BIN}" ]]; then
  mkdir -p "${CACHE_DIR}"
  printf 'Downloading Node %s for Linux x64 into .cache/...\n' "${NODE_VERSION}"
  download "${NODE_DIST_URL}/SHASUMS256.txt" "${CACHE_DIR}/SHASUMS256-${NODE_VERSION}.txt"
  download "${NODE_DIST_URL}/${NODE_ARCHIVE}" "${CACHE_DIR}/${NODE_ARCHIVE}"
  EXPECTED_SHA="$(awk -v archive="${NODE_ARCHIVE}" '$2 == archive { print $1 }' "${CACHE_DIR}/SHASUMS256-${NODE_VERSION}.txt")"
  if [[ -z "${EXPECTED_SHA}" ]]; then
    printf 'Checksum for %s was not found in SHASUMS256.txt.\n' "${NODE_ARCHIVE}" >&2
    exit 1
  fi
  ACTUAL_SHA="$(sha256sum "${CACHE_DIR}/${NODE_ARCHIVE}" | awk '{ print $1 }')"
  if [[ "${ACTUAL_SHA}" != "${EXPECTED_SHA}" ]]; then
    printf 'Checksum mismatch for %s (expected %s, got %s).\n' "${NODE_ARCHIVE}" "${EXPECTED_SHA}" "${ACTUAL_SHA}" >&2
    exit 1
  fi
  rm -rf "${NODE_DIR}"
  tar -xJf "${CACHE_DIR}/${NODE_ARCHIVE}" -C "${CACHE_DIR}"
  rm -f "${CACHE_DIR}/${NODE_ARCHIVE}"
fi

if [[ ! -x "${NODE_BIN}" ]]; then
  printf 'Node %s was not installed at %s.\n' "${NODE_VERSION}" "${NODE_BIN}" >&2
  exit 1
fi

export PATH="${NODE_DIR}/bin:${PATH}"

if [[ ! -d "${REPO_ROOT}/node_modules" ]]; then
  printf 'Installing npm dependencies with npm ci...\n'
  npm ci
fi

"${NODE_BIN}" "${REPO_ROOT}/scripts/build-sea.mjs"
