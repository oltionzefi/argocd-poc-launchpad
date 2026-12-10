#!/usr/bin/env bash
# One entry point for the local setup. Run ./run.sh with no arguments for help.
# Local mode = the real GitOps flow, with GitHub/GHCR swapped for an in-cluster git server + local images.
set -euo pipefail
cd "$(dirname "$0")"
export PATH="$HOME/.local/bin:$PATH" # minikube lives here

STAGES=(staging staging2 staging3)
APPS=(services/catalog services/orders services/users web)
stages() { if (($#)); then echo "$@"; else echo "${STAGES[@]}"; fi; }

cmd_up() { # minikube + Argo CD + git server, then build and sync
  minikube start
  kubectl create namespace argocd --dry-run=client -o yaml | kubectl apply -f -
  kubectl apply -n argocd --server-side -f https://raw.githubusercontent.com/argoproj/argo-cd/stable/manifests/install.yaml
  kubectl -n argocd rollout status deploy/argocd-server --timeout=300s
  kubectl apply -f deploy/local/git-server.yaml
  kubectl -n argocd rollout status deploy/git --timeout=120s
  cmd_build
  cmd_sync
}

cmd_build() { # build the 4 images inside minikube (:dev), restart whatever already runs them
  for dir in "${APPS[@]}"; do minikube image build -t "launchpad-$(basename "$dir"):dev" "$dir"; done
  for st in "${STAGES[@]}"; do kubectl -n "$st" rollout restart deploy 2>/dev/null || true; done
}

cmd_sync() { # push a snapshot of this folder to the in-cluster git server, point Argo CD at it
  tmp=$(mktemp -d)
  tar --exclude=.git --exclude=node_modules--exclude=dist --exclude=.astro -cf - . | tar -xf - -C "$tmp"
  git -C "$tmp" init -q -b main
  git -C "$tmp" add -A
  git -C "$tmp" -c user.name=local -c user.email=local@localhost commit -qm "local snapshot $(date +%T)"
  kubectl -n argocd port-forward svc/git 9418:9418 >/dev/null &
  pf=$!
  trap 'kill $pf 2>/dev/null; rm -rf "$tmp"' EXIT
  sleep 2
  git -C "$tmp" push -qf git://localhost:9418/launchpad.git main

  # Same ApplicationSet as GitHub mode; only the repo URL and the images differ.
  sed -e 's#https://github.com/[^"]*\.git#git://git.argocd.svc.cluster.local/launchpad.git#' \
      -e 's#value: "ghcr.io/[^/]*/launchpad-{{.app}}"#value: "launchpad-{{.app}}"\n            - name: image.tag\n              value: dev#' \
      deploy/argocd/launchpad.yaml | kubectl apply -f -
  kubectl -n argocd annotate applicationset launchpad argocd.argoproj.io/application-set-refresh=true --overwrite >/dev/null
  kubectl -n argocd annotate applications --all argocd.argoproj.io/refresh=hard --overwrite >/dev/null 2>&1 || true
  echo "synced; Argo CD picks it up in a few seconds (./run.sh apps)"
}

case "${1:-help}" in
  up)     cmd_up ;;
  build)  cmd_build ;;
  sync)   cmd_sync ;;
  apps)   kubectl -n argocd get applications ;;
  status) shift; for st in $(stages "$@"); do echo "== $st"; kubectl -n "$st" get pods 2>&1; done ;;
  open)   # web of each stage: staging=4321, staging2=4322, staging3=4323. Ctrl+C stops.
    shift
    trap 'kill $(jobs -p) 2>/dev/null' EXIT
    for st in $(stages "$@"); do
      case $st in staging) port=4321 ;; staging2) port=4322 ;; staging3) port=4323 ;; *) port=4320 ;; esac
      kubectl -n "$st" port-forward svc/web "$port:80" >/dev/null &
      echo "$st -> http://localhost:$port"
    done
    wait
    ;;
  argocd)
    echo "user: admin  password: $(kubectl -n argocd get secret argocd-initial-admin-secret -o jsonpath='{.data.password}' | base64 -d)"
    echo "https://localhost:8443  (Ctrl+C stops)"
    kubectl -n argocd port-forward svc/argocd-server 8443:443 >/dev/null
    ;;
  test)
    export ASTRO_TELEMETRY_DISABLED=1
    for d in "${APPS[@]}"; do echo "==> $d"; (cd "$d" && npm ci --silent && npm test --silent); done
    ;;
  stop)   minikube stop ;;
  delete) minikube delete ;;
  *)
    cat <<'EOF'
usage: ./run.sh <command>

  up        start minikube + Argo CD + local git server, build, sync (first run / after delete)
  build     rebuild the 4 images after a code change, restart running pods
  sync      push this folder to the local git server -> Argo CD deploys (after deploy/ changes)
  apps      list Argo CD applications
  status [stage...]   pods per stage
  open   [stage...]   browser: staging :4321, staging2 :4322, staging3 :4323
  argocd    Argo CD UI on https://localhost:8443
  test      run all tests
  stop      pause the cluster
  delete    remove the cluster
EOF
    ;;
esac
