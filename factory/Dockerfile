# syntax=docker/dockerfile:1

# Images für die Pipeline der Software-Factory (https://factory.dev4fun.cloud),
# die Issues dieses Repos umsetzt. Aus dem Repo-Wurzelordner bauen:
#
#   docker build -f factory/Dockerfile --target=checks -t owl-checks:dev .
#   docker build -f factory/Dockerfile --target=build-runtime -t owl-build-claude-code:dev .
#
# - checks: das Checks-Image der Pipeline. factory-step klont den Run-Branch
#   nach /workspace/repo und führt dort `bash factory/checks.sh` aus.
# - build-runtime: die Claude-Code-Runtime der Factory (Claude Code CLI,
#   bubblewrap, socat, Node 24) plus Python 3 für tools/karte, für den
#   Build-Agenten, dessen Bash-Werkzeug npm test, npm run build und das
#   Karten-Script ausführt.
#
# Die Doku-Stufen (intake, spec, review, approve) führen keine Befehle aus und
# nutzen das unveränderte Runtime-Image (RUNTIME_IMAGE).
#
# Step-Pods haben ein schreibgeschütztes Root-Dateisystem; nur /tmp und
# /workspace sind beschreibbar. HOME und alle Caches zeigen deshalb nach /tmp.

ARG NODE_IMAGE=node:24-bookworm-slim
# Die Claude-Code-Runtime aus open-software-factory (runtimes/claude-code),
# so wie sie die Factory selbst veröffentlicht.
ARG RUNTIME_IMAGE=ghcr.io/iweinzierl/factory-claude-code-runtime:b8b7739

FROM ${NODE_IMAGE} AS checks
RUN apt-get update \
	&& apt-get install -y --no-install-recommends bash ca-certificates git python3 \
	&& rm -rf /var/lib/apt/lists/* \
	&& groupadd -g 65532 factory \
	&& useradd -u 65532 -g 65532 -d /tmp -M -s /usr/sbin/nologin factory
ENV HOME=/tmp \
	npm_config_cache=/tmp/npm-cache \
	npm_config_update_notifier=false \
	npm_config_fund=false \
	npm_config_audit=false \
	XDG_CACHE_HOME=/tmp/.cache
USER 65532:65532
WORKDIR /workspace

FROM ${RUNTIME_IMAGE} AS build-runtime
USER root
RUN apt-get update \
	&& apt-get install -y --no-install-recommends python3 \
	&& rm -rf /var/lib/apt/lists/*
# Die Runtime gibt Claude Code nur PATH, ein neues HOME unter /tmp,
# CLAUDE_CONFIG_DIR und das Token; ENV-Zeilen erreichen die Bash-Befehle des
# Agenten also nicht. npm liest seine globale npmrc unabhängig davon.
RUN set -eu; \
	npmrc="$(npm prefix -g)/etc/npmrc"; \
	mkdir -p "$(dirname "$npmrc")"; \
	printf 'update-notifier=false\nfund=false\naudit=false\n' >> "$npmrc"
USER 65532:65532
