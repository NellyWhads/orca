#!/usr/bin/env bash
# FORK-ONLY (NellyWhads/orca fork-main), never upstream: builds out/orcad-template, the server F-Orca
# installs on SSH hosts, for Linux x64 and arm64 (glibc) from the committed HEAD. Run it before build:mac.
# Needs Docker for arm64 and amd64; on Apple silicon use Rosetta (colima start --vz-rosetta), as QEMU
# crashes Node. Mirrors linux_glibc_floor in .github/workflows/node-server-tests.yml.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"

if [[ -n "$(git status --porcelain)" ]]; then
  echo "Commit or remove local changes first: the server is built from HEAD." >&2
  exit 1
fi

workflow=.github/workflows/node-server-tests.yml
pinned_node() {
  node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON -p \
    "require('./src/shared/node-runtime/node-runtime-pin.ts').pinnedNodeRuntimeAsset('$1').$2"
}

build_slot() {
  local docker_arch="$1" image_arch="$2" node_arch="$3" image container
  image="$(grep -Eo "quay.io/pypa/manylinux_2_28_${image_arch}@sha256:[a-f0-9]{64}" "${workflow}" | head -1)"
  echo "== linux-${node_arch}-glibc in ${image}"
  container="$(docker create --platform "linux/${docker_arch}" \
    -e CC=gcc -e CXX=g++ -e PYTHON=/opt/python/cp312-cp312/bin/python3 -e CI=1 \
    -e NODE_ARCHIVE="$(pinned_node "linux-${node_arch}-glibc" archive)" \
    -e NODE_SHA256="$(pinned_node "linux-${node_arch}-glibc" archiveSha256)" \
    -w /src "${image}" bash -euo pipefail -c '
      version="${NODE_ARCHIVE#node-}"
      curl -fsSL -o /tmp/node.tar.gz "https://nodejs.org/dist/${version%%-*}/${NODE_ARCHIVE}"
      echo "${NODE_SHA256}  /tmp/node.tar.gz" | sha256sum -c -
      tar -xzf /tmp/node.tar.gz -C /usr/local --strip-components=1
      curl --proto "=https" --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y --profile minimal --default-toolchain stable
      export PATH="${HOME}/.cargo/bin:${PATH}" COREPACK_ENABLE_DOWNLOAD_PROMPT=0
      corepack enable
      cd /src
      pnpm install --frozen-lockfile --ignore-scripts
      pnpm build:orcad-prebuilds
      pnpm build:orcad-prebuilds --smoke
    ')"
  # shellcheck disable=SC2064
  trap "docker rm -f '${container}' >/dev/null" EXIT
  git archive --format=tar --prefix=src/ HEAD | docker cp - "${container}:/"
  docker start -a "${container}"
  mkdir -p "out/orcad-prebuild-parts"
  docker cp "${container}:/src/out/orcad-prebuilds" "out/orcad-prebuild-parts/linux-${node_arch}-glibc"
  docker rm -f "${container}" >/dev/null
  trap - EXIT
}

rm -rf out/orcad-prebuild-parts out/orcad-prebuilds out/orcad-template
build_slot arm64 aarch64 arm64
build_slot amd64 x86_64 x64
node config/scripts/orcad-distribution/prebuilds/merge-orcad-prebuilds.mjs out/orcad-prebuild-parts/*
pnpm build:mobile-web
pnpm build:orcad-template --targets linux-x64-glibc,linux-arm64-glibc
