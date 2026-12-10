FROM swift:6.4.3-trixie@sha256:c19ad401b9d3c02fa92251dde56db48af06be2fcb91336eb3a5547f18d8130f1
SHELL ["/bin/bash", "-o", "pipefail", "-c"]
ENV AGENT_TOOLSDIRECTORY=/opt/hostedtoolcache \
    RUNNER_TOOL_CACHE=/opt/hostedtoolcache \
    PNPM_HOME=/home/runner/.local/share/pnpm \
    GOMODCACHE=/home/runner/.cache/ci/go-mod \
    GOCACHE=/home/runner/.cache/ci/go-build
ENV PATH="/opt/hostedtoolcache/node/26.14.0/x64/bin:/opt/hostedtoolcache/go/1.27.5/x64/bin:${PNPM_HOME}:${PATH}"
RUN apt-get update && DEBIAN_FRONTEND=noninteractive apt-get -y --no-remove dist-upgrade \
    && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends \
    ca-certificates curl dirmngr git git-lfs gpg jq libicu76 libkrb5-3 libssl3t64 openssh-client procps python3 tar unzip xz-utils \
    && rm -rf /var/lib/apt/lists/* \
    && useradd --create-home --shell /bin/bash runner \
    && install -d -o runner -g runner /home/runner/actions-runner /home/runner/.cache/ci /home/runner/.local/share/pnpm /opt/hostedtoolcache
RUN set -euo pipefail; cd /tmp; \
    for version in 26.14.0 24.23.0; do \
      file="node-v${version}-linux-x64.tar.xz"; curl --fail --silent --show-error --location --retry 3 -O "https://nodejs.org/dist/v${version}/${file}"; \
      curl --fail --silent --show-error --location --retry 3 "https://nodejs.org/dist/v${version}/SHASUMS256.txt" | awk -v file="$file" '$2 == file' | sha256sum -c -; \
      path="/opt/hostedtoolcache/node/$version/x64"; mkdir -p "$path"; tar -xJf "$file" --strip-components=1 -C "$path"; touch "$path.complete"; rm "$file"; \
    done; \
    curl --fail --silent --show-error --location --retry 3 -O https://go.dev/dl/go1.27.5.linux-amd64.tar.gz; \
    printf '%s\n' '174b28eaedab04ef98bf14ee72d24122d14f66fcde618c76028b61d9f88fff91  go1.27.5.linux-amd64.tar.gz' | sha256sum -c -; \
    path=/opt/hostedtoolcache/go/1.27.5/x64; mkdir -p "$path"; tar -xzf go1.27.5.linux-amd64.tar.gz --strip-components=1 -C "$path"; touch "$path.complete"; rm go1.27.5.linux-amd64.tar.gz; \
    curl --fail --silent --show-error --location --retry 3 -O https://github.com/pnpm/pnpm/releases/download/v12.28.0/pnpm-linux-x64.tar.gz; \
    printf '%s\n' '1ff4db79e0b3d029189e7c1ae8e23e7de1ea0136f180e7e87fcbb283af1e0ee4  pnpm-linux-x64.tar.gz' | sha256sum -c -; \
    tar -xzf pnpm-linux-x64.tar.gz -C /usr/local/bin pnpm; rm pnpm-linux-x64.tar.gz; \
    chown -R runner:runner /opt/hostedtoolcache
WORKDIR /home/runner/actions-runner
RUN set -euo pipefail; \
    curl --fail --silent --show-error --location --retry 3 -o runner.tar.gz https://github.com/actions/runner/releases/download/v2.338.2/actions-runner-linux-x64-2.338.2.tar.gz; \
    printf '%s\n' 'baebf204307bac6193480852732f0aba2ae97b6c5597c244f4d5558390147c40  runner.tar.gz' | sha256sum -c -; \
    tar -xzf runner.tar.gz; rm runner.tar.gz; chown -R runner:runner /home/runner
USER runner
CMD ["bash", "-c", "until test -s .runner; do sleep 1; done; exec ./run.sh"]
